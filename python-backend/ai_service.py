"""Send extracted PDF text to an AI model and get back quiz questions."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx

from config import Settings


class AIConfigurationError(RuntimeError):
    """Raised when no AI provider/API key is configured."""


class AIRequestError(RuntimeError):
    """Raised when the upstream AI request fails."""


# Supported question types and difficulty levels.
QUESTION_TYPES = {
    "multiple_choice",
    "true_or_false",
    "identification",
    "fill_in_the_blank",
    "matching_type",
    "scenario_based",
}
DIFFICULTIES = {"easy", "medium", "hard", "adaptive"}

QUESTION_TYPE_DESCRIPTIONS = {
    "multiple_choice": "pick one correct answer from 4 options",
    "true_or_false": "a statement to judge as true or false",
    "identification": "a short free-text answer (a term or name), no options",
    "fill_in_the_blank": "an incomplete statement with the learner providing the missing term, no options",
    "matching_type": "a prompt that pairs items; give 3-4 pairs as the choices",
    "scenario_based": "an applied situation answered with a short free-text response, no options",
}

TYPE_WITH_CHOICES = {"multiple_choice", "true_or_false", "matching_type", "scenario_based"}


def build_prompt(
    text: str,
    question_count: int,
    difficulty: str,
    question_types: list[str] | None = None,
    topic: str | None = None,
) -> str:
    types = [t for t in (question_types or ["multiple_choice"]) if t in QUESTION_TYPES]
    if not types:
        types = ["multiple_choice"]

    if difficulty == "adaptive":
        difficulty_rule = (
            "Spread questions across difficulty levels (some easy, some medium, some hard)."
        )
    else:
        difficulty_rule = f"Target {difficulty} difficulty."

    type_lines = "\n".join(
        f"    - {name}: {QUESTION_TYPE_DESCRIPTIONS[name]}" for name in types
    )

    choices_rule = (
        "For multiple_choice, provide exactly 4 options in 'choices'. "
        "Additionally, give the options in 'answer_options' as a list of "
        "{\"key\": <question_table key>, \"text\": <option>} entries for matching_type. "
        "For identification, fill_in_the_blank, and scenario_based, return an empty "
        "'choices' list and put the exact expected answer in 'correct_answer'."
    )

    topic_rule = ""
    if topic:
        topic_rule = (
            f"\nFocus ONLY on this section/topic of the material: \"{topic}\". "
            "If the material does not cover it, still answer strictly from the material.\n"
        )

    return (
        "You are a study assistant. Read the following study material and create "
        f"{question_count} quiz questions.\n"
        f"{difficulty_rule}\n"
        f"Allowed question types (use only these):\n{type_lines}\n\n"
        "Return ONLY valid JSON (no markdown, no prose) with this exact shape:\n"
        "{\n"
        '  "questions": [\n'
        "    {\n"
        '      "question_text": "string",\n'
        f'      "question_type": "{types[0]}",\n'
        '      "difficulty": "easy|medium|hard",\n'
        '      "correct_answer": "string",\n'
        '      "explanation": "string",\n'
        '      "source_topic": "string (short topic this question comes from)",\n'
        '      "source_page_start": 1,\n'
        '      "source_page_end": 1,\n'
        '      "choices": ["string", ...]\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        f"{choices_rule}\n"
        "Every question must be answerable using ONLY the material below. Do not invent facts. "
        "Each question must include an explanation, a difficulty, and a topic/page source.\n"
        f"{topic_rule}"
        "MATERIAL:\n"
        f"{text}"
    )


def _extract_json(content: str) -> dict[str, Any]:
    """Parse JSON from an AI reply, tolerating fences, prose and trailing commas."""
    content = content.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", content, re.DOTALL)
    if fenced:
        content = fenced.group(1).strip()

    candidates = [content]
    match = re.search(r"\{.*\}", content, re.DOTALL)
    if match:
        candidates.append(match.group(0))

    last_error: Exception | None = None
    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError as error:
            last_error = error
            # Retry after removing trailing commas before } or ].
            try:
                cleaned = re.sub(r",\s*([}\]])", r"\1", candidate)
                parsed = json.loads(cleaned)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                pass

    raise AIRequestError(
        f"The AI response was not valid JSON. ({last_error})"
    )


GROQ_BASE_URL = "https://api.groq.com/openai/v1"


async def _call_openai(prompt: str, settings: Settings) -> str:
    if settings.ai_base_url:
        base = settings.ai_base_url
    elif settings.ai_provider.lower() == "groq":
        base = GROQ_BASE_URL
    else:
        base = "https://api.openai.com/v1"
    model = settings.ai_model or (
        "openai/gpt-oss-20b" if settings.ai_provider.lower() == "groq" else "gpt-4o-mini"
    )
    # NOTE: We intentionally do NOT send response_format="json_object".
    # Groq validates that flag strictly and returns a 400 (json_validate_failed)
    # whenever the model emits anything it considers invalid JSON. We instead
    # parse the reply ourselves in _extract_json, which tolerates fences/prose.
    async with httpx.AsyncClient(timeout=180) as client:
        response = await client.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {settings.ai_api_key}"},
            json={
                "model": model,
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a study assistant. You respond with a single valid JSON object and nothing else.",
                    },
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.4,
                "max_tokens": 4096,
            },
        )
    if response.status_code >= 400:
        raise AIRequestError(f"AI provider error ({response.status_code}): {response.text[:200]}")
    data = response.json()
    return data["choices"][0]["message"]["content"]


async def _call_anthropic(prompt: str, settings: Settings) -> str:
    base = settings.ai_base_url or "https://api.anthropic.com/v1"
    model = settings.ai_model or "claude-3-5-sonnet-latest"
    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(
            f"{base}/messages",
            headers={
                "x-api-key": settings.ai_api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": 4096,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
    if response.status_code >= 400:
        raise AIRequestError(f"AI provider error ({response.status_code}): {response.text[:200]}")
    data = response.json()
    parts = data.get("content", [])
    return "".join(part.get("text", "") for part in parts if part.get("type") == "text")


async def _call_gemini(prompt: str, settings: Settings) -> str:
    base = settings.ai_base_url or "https://generativelanguage.googleapis.com/v1beta"
    model = settings.ai_model or "gemini-1.5-flash"
    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(
            f"{base}/models/{model}:generateContent",
            params={"key": settings.ai_api_key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
        )
    if response.status_code >= 400:
        raise AIRequestError(f"AI provider error ({response.status_code}): {response.text[:200]}")
    data = response.json()
    candidates = data.get("candidates", [])
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts", [])
    return "".join(part.get("text", "") for part in parts)


MIN_QUESTIONS = 10
MAX_QUESTIONS = 20


async def _ask_ai(prompt: str, settings: Settings) -> list[dict[str, Any]]:
    """Send a prompt to the configured provider and return normalized questions."""
    provider = settings.ai_provider.lower()
    if provider in {"openai", "groq"}:
        content = await _call_openai(prompt, settings)
    elif provider == "anthropic":
        content = await _call_anthropic(prompt, settings)
    elif provider == "gemini":
        content = await _call_gemini(prompt, settings)
    else:
        raise AIConfigurationError(f"Unsupported AI provider: {settings.ai_provider}")

    parsed = _extract_json(content)
    return _normalize_questions(parsed.get("questions", []))


async def generate_questions(
    text: str,
    settings: Settings,
    question_count: int = 10,
    difficulty: str = "medium",
    question_types: list[str] | None = None,
    topic: str | None = None,
) -> list[dict[str, Any]]:
    """Generate at least the requested quiz questions from study material text.

    The AI sometimes returns fewer questions than requested (or some get dropped
    during validation), so we ask again for the remainder until we reach the
    target or run out of retries.
    """
    if not settings.is_ai_configured:
        raise AIConfigurationError(
            "AI is not configured. Set AI_PROVIDER and AI_API_KEY in the environment."
        )

    target = max(MIN_QUESTIONS, min(question_count, MAX_QUESTIONS))
    questions: list[dict[str, Any]] = []

    for _attempt in range(3):
        remaining = target - len(questions)
        if remaining <= 0:
            break

        prompt = build_prompt(text, remaining, difficulty, question_types, topic)
        if questions:
            existing = "\n".join(f"- {q['question_text']}" for q in questions)
            prompt += f"\n\nDo NOT repeat any of these existing questions:\n{existing}"

        try:
            batch = await _ask_ai(prompt, settings)
        except AIRequestError:
            if questions:
                break
            # Retry with a stronger JSON reminder before giving up.
            retry_prompt = (
                prompt
                + "\n\nIMPORTANT: respond with a single valid JSON object only, "
                "no markdown, no commentary, and escape all quotes inside strings."
            )
            try:
                batch = await _ask_ai(retry_prompt, settings)
            except AIRequestError:
                break

        seen = {q["question_text"].lower() for q in questions}
        fresh = [q for q in batch if q["question_text"].lower() not in seen]
        questions.extend(fresh)

        if not fresh:
            break

    return questions


def _coerce_page(value: Any) -> int | None:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def _normalize_questions(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate/normalize AI output so every question has the expected fields."""
    normalized: list[dict[str, Any]] = []
    for item in questions:
        if not isinstance(item, dict):
            continue
        text = str(item.get("question_text", "")).strip()
        if not text:
            continue

        raw_type = str(item.get("question_type", "multiple_choice")).strip().lower()
        question_type = raw_type if raw_type in QUESTION_TYPES else "multiple_choice"

        difficulty = str(item.get("difficulty", "medium")).strip().lower()
        if difficulty not in DIFFICULTIES or difficulty == "adaptive":
            difficulty = "medium"

        correct = str(item.get("correct_answer", "")).strip()
        if not correct:
            continue

        choices: list[str] = []
        if question_type in TYPE_WITH_CHOICES or item.get("choices"):
            raw_choices = item.get("choices", [])
            if isinstance(raw_choices, list):
                choices = [str(c).strip() for c in raw_choices if str(c).strip()]

        # Multiple choice needs at least 2 options and the answer must be one of them.
        if question_type == "multiple_choice":
            if len(choices) < 2:
                continue
            if correct not in choices:
                correct = choices[0]

        normalized.append(
            {
                "question_text": text,
                "question_type": question_type,
                "difficulty": difficulty,
                "correct_answer": correct,
                "explanation": str(item.get("explanation", "")).strip(),
                "source_topic": str(item.get("source_topic", "")).strip() or None,
                "source_page_start": _coerce_page(item.get("source_page_start")),
                "source_page_end": _coerce_page(item.get("source_page_end")),
                "choices": choices,
            }
        )
    return normalized
