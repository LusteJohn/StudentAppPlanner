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


def build_prompt(text: str, question_count: int, difficulty: str) -> str:
    return (
        "You are a study assistant. Read the following study material and create "
        f"{question_count} multiple-choice quiz questions at {difficulty} difficulty.\n\n"
        "Return ONLY valid JSON (no markdown) with this exact shape:\n"
        "{\n"
        '  "questions": [\n'
        "    {\n"
        '      "question_text": "string",\n'
        '      "question_type": "multiple_choice",\n'
        '      "difficulty": "easy|medium|hard",\n'
        '      "correct_answer": "string (must match one of the choices)",\n'
        '      "explanation": "string",\n'
        '      "choices": ["string", "string", "string", "string"]\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        "Every question must have exactly 4 choices and one correct answer that is "
        "one of the choices. Base everything only on the material below.\n\n"
        "MATERIAL:\n"
        f"{text}"
    )


def _extract_json(content: str) -> dict[str, Any]:
    """Parse JSON from an AI reply, tolerating ```json fences."""
    content = content.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", content, re.DOTALL)
    if fenced:
        content = fenced.group(1).strip()
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", content, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise AIRequestError("The AI response was not valid JSON.")


GROQ_BASE_URL = "https://api.groq.com/openai/v1"


async def _call_openai(prompt: str, settings: Settings) -> str:
    if settings.ai_base_url:
        base = settings.ai_base_url
    elif settings.ai_provider.lower() == "groq":
        base = GROQ_BASE_URL
    else:
        base = "https://api.openai.com/v1"
    model = settings.ai_model or ("openai/gpt-oss-20b" if settings.ai_provider.lower() == "groq" else "gpt-4o-mini")
    async with httpx.AsyncClient(timeout=90) as client:
        response = await client.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {settings.ai_api_key}"},
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": "You output only valid JSON."},
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.4,
                "response_format": {"type": "json_object"},
            },
        )
    if response.status_code >= 400:
        raise AIRequestError(f"AI provider error ({response.status_code}): {response.text[:200]}")
    data = response.json()
    return data["choices"][0]["message"]["content"]


async def _call_anthropic(prompt: str, settings: Settings) -> str:
    base = settings.ai_base_url or "https://api.anthropic.com/v1"
    model = settings.ai_model or "claude-3-5-sonnet-latest"
    async with httpx.AsyncClient(timeout=90) as client:
        response = await client.post(
            f"{base}/messages",
            headers={
                "x-api-key": settings.ai_api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": 2048,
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
    async with httpx.AsyncClient(timeout=90) as client:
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


async def generate_questions(
    text: str,
    settings: Settings,
    question_count: int = 5,
    difficulty: str = "medium",
) -> list[dict[str, Any]]:
    """Generate quiz questions from study material text via the configured AI."""
    if not settings.is_ai_configured:
        raise AIConfigurationError(
            "AI is not configured. Set AI_PROVIDER and AI_API_KEY in the environment."
        )

    prompt = build_prompt(text, question_count, difficulty)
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
    questions = parsed.get("questions", [])
    return _normalize_questions(questions)


def _normalize_questions(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate/normalize AI output so every question has the expected fields."""
    normalized: list[dict[str, Any]] = []
    for item in questions:
        if not isinstance(item, dict):
            continue
        text = str(item.get("question_text", "")).strip()
        choices = [str(choice).strip() for choice in item.get("choices", []) if str(choice).strip()]
        correct = str(item.get("correct_answer", "")).strip()
        if not text or len(choices) < 2:
            continue
        if correct not in choices:
            correct = choices[0]
        normalized.append(
            {
                "question_text": text,
                "question_type": item.get("question_type") or "multiple_choice",
                "difficulty": item.get("difficulty") or "medium",
                "correct_answer": correct,
                "explanation": str(item.get("explanation", "")).strip(),
                "choices": choices,
            }
        )
    return normalized
