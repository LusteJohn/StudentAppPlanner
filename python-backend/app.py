"""FastAPI backend: extract PDF text with PyMuPDF and generate quiz questions via AI."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ai_service import AIConfigurationError, AIRequestError, generate_questions
from config import get_settings
from pdf_extractor import chunk_text, extract_pdf_text

app = FastAPI(title="Study App Planner — PDF & Quiz Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GenerateQuizRequest(BaseModel):
    text: str
    question_count: int = 5
    difficulty: str = "medium"


@app.get("/health")
async def health() -> dict[str, Any]:
    settings = get_settings()
    return {
        "status": "ok",
        "ai_provider": settings.ai_provider,
        "ai_configured": settings.is_ai_configured,
    }


@app.post("/extract")
async def extract(file: UploadFile = File(...)) -> dict[str, Any]:
    """Extract per-page text from an uploaded PDF."""
    settings = get_settings()
    data = await file.read()
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="The PDF file is too large.")

    try:
        result = extract_pdf_text(data)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    chunks = chunk_text(result.full_text, max_chars=settings.max_context_chars)
    return {
        "file_name": file.filename,
        "page_count": result.page_count,
        "pages": [{"page_number": page.page_number, "text": page.text} for page in result.pages],
        "full_text": result.full_text,
        "chunk_count": len(chunks),
    }


@app.post("/generate-quiz")
async def generate_quiz(request: GenerateQuizRequest) -> dict[str, Any]:
    """Generate quiz questions from provided study material text."""
    settings = get_settings()
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Material text is required.")

    context = request.text[: settings.max_context_chars]
    count = max(1, min(request.question_count, 20))
    difficulty = request.difficulty if request.difficulty in {"easy", "medium", "hard"} else "medium"

    try:
        questions = await generate_questions(context, settings, question_count=count, difficulty=difficulty)
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except AIRequestError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    return {"questions": questions, "difficulty": difficulty}


@app.post("/extract-and-quiz")
async def extract_and_quiz(
    file: UploadFile = File(...),
    question_count: int = Form(5),
    difficulty: str = Form("medium"),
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

    if not result.full_text.strip():
        raise HTTPException(status_code=400, detail="No extractable text was found in this PDF.")

    context = result.full_text[: settings.max_context_chars]
    count = max(1, min(int(question_count), 20))
    difficulty = difficulty if difficulty in {"easy", "medium", "hard"} else "medium"

    try:
        questions = await generate_questions(context, settings, question_count=count, difficulty=difficulty)
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except AIRequestError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    return {
        "file_name": file.filename,
        "page_count": result.page_count,
        "questions": questions,
    }
