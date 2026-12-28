"""FastAPI backend: extract PDF text with PyMuPDF and generate quiz questions via AI."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ai_service import (
    DIFFICULTIES,
    QUESTION_TYPES,
    AIConfigurationError,
    AIRequestError,
    generate_questions,
)
from config import get_settings
from pdf_extractor import chunk_text, extract_pdf_text, select_pages

app = FastAPI(title="Study App Planner — PDF & Quiz Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


MIN_QUESTION_COUNT = 10


class GenerateQuizRequest(BaseModel):
    text: str
    question_count: int = MIN_QUESTION_COUNT
    difficulty: str = "medium"
    question_types: list[str] = ["multiple_choice"]
    topic: str | None = None


def _clean_types(question_types: list[str] | None) -> list[str]:
    cleaned = [t for t in (question_types or []) if t in QUESTION_TYPES]
    return cleaned or ["multiple_choice"]


def _clean_difficulty(difficulty: str | None) -> str:
    value = (difficulty or "medium").strip().lower()
    return value if value in DIFFICULTIES else "medium"


@app.get("/health")
async def health() -> dict[str, Any]:
    settings = get_settings()
    return {
        "status": "ok",
        "ai_provider": settings.ai_provider,
        "ai_configured": settings.is_ai_configured,
    }


@app.post("/extract")
async def extract(
    file: UploadFile = File(...),
    pages: str | None = Form(None),
) -> dict[str, Any]:
    """Extract per-page text from an uploaded PDF.

    `pages` is an optional comma-separated list of 1-based page numbers to
    limit extraction to (used when the learner picks specific topics/pages).
    """
    settings = get_settings()
    data = await file.read()
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="The PDF file is too large.")

    try:
        result = extract_pdf_text(data)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    selected_pages = _parse_pages(pages)
    chosen = select_pages(result.pages, selected_pages)
    full_text = "\n\n".join(page.text for page in chosen if page.text)

    chunks = chunk_text(full_text, max_chars=settings.max_context_chars)
    return {
        "file_name": file.filename,
        "page_count": result.page_count,
        "pages": [{"page_number": page.page_number, "text": page.text} for page in result.pages],
        "full_text": full_text,
        "chunk_count": len(chunks),
    }


def _parse_pages(raw: str | None) -> list[int] | None:
    if not raw:
        return None
    numbers: list[int] = []
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            numbers.append(int(part))
    return numbers or None


@app.post("/generate-quiz")
async def generate_quiz(request: GenerateQuizRequest) -> dict[str, Any]:
    """Generate quiz questions from provided study material text."""
    settings = get_settings()
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Material text is required.")

    context = request.text[: settings.max_context_chars]
    count = max(MIN_QUESTION_COUNT, min(request.question_count, 20))
    difficulty = _clean_difficulty(request.difficulty)
    types = _clean_types(request.question_types)

    try:
        questions = await generate_questions(
            context,
            settings,
            question_count=count,
            difficulty=difficulty,
            question_types=types,
            topic=request.topic,
        )
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except AIRequestError as error:
        raise HTTPException(
            status_code=502,
            detail="The AI service returned an unexpected response. Please try again.",
        ) from error

    return {"questions": questions, "difficulty": difficulty}


@app.post("/extract-and-quiz")
async def extract_and_quiz(
    file: UploadFile = File(...),
    question_count: int = Form(MIN_QUESTION_COUNT),
    difficulty: str = Form("medium"),
    question_types: str = Form("multiple_choice"),
    pages: str = Form(""),
    topic: str = Form(""),
) -> dict[str, Any]:
    """Upload a PDF, extract its text, and generate quiz questions in one call."""
    settings = get_settings()
    data = await file.read()
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="The PDF file is too large.")

    try:
        result = extract_pdf_text(data)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    selected_pages = _parse_pages(pages)
    chosen = select_pages(result.pages, selected_pages)
    material_text = "\n\n".join(page.text for page in chosen if page.text)

    if not material_text.strip():
        raise HTTPException(status_code=400, detail="No extractable text was found in this PDF.")

    context = material_text[: settings.max_context_chars]
    count = max(MIN_QUESTION_COUNT, min(int(question_count), 20))
    difficulty = _clean_difficulty(difficulty)
    types = _clean_types([part.strip() for part in question_types.split(",") if part.strip()])

    try:
        questions = await generate_questions(
            context,
            settings,
            question_count=count,
            difficulty=difficulty,
            question_types=types,
            topic=topic or None,
        )
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except AIRequestError as error:
        raise HTTPException(
            status_code=502,
            detail="The AI service returned an unexpected response. Please try again.",
        ) from error

    return {
        "file_name": file.filename,
        "page_count": result.page_count,
        "questions": questions,
    }
