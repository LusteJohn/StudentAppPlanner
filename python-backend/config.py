"""Configuration for the PDF extraction + quiz generation backend."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()

GROQ_BASE_URL = "https://api.groq.com/openai/v1"
GROQ_DEFAULT_MODEL = "openai/gpt-oss-20b"


@dataclass(frozen=True)
class Settings:
    """Runtime configuration read from environment variables."""

    # Which AI provider to use: "groq", "openai", "anthropic", "gemini", or "none".
    ai_provider: str
    # API key for the chosen provider.
    ai_api_key: str
    # Model name. Defaults are chosen per provider when left blank.
    ai_model: str
    # Base URL for the AI API (override for Azure/proxies/compatible APIs).
    ai_base_url: str
    # Maximum characters of PDF text to send in one AI request.
    max_context_chars: int
    # Hard cap on the file size accepted by the upload endpoint (bytes).
    max_upload_bytes: int

    @property
    def is_ai_configured(self) -> bool:
        return self.ai_provider.lower() != "none" and bool(self.ai_api_key)


def get_settings() -> Settings:
    """Resolve settings, supporting Groq via GROQ_API_KEY/GROQ_MODEL."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    groq_model = os.getenv("GROQ_MODEL", "").strip()

    provider = os.getenv("AI_PROVIDER", "").strip().lower()
    if not provider:
        provider = "groq" if groq_key else "openai"

    # Groq takes precedence for its own key; otherwise fall back to AI_API_KEY.
    if provider == "groq":
        api_key = groq_key or os.getenv("AI_API_KEY", "").strip()
        model = os.getenv("AI_MODEL", "").strip() or groq_model or GROQ_DEFAULT_MODEL
        base_url = os.getenv("AI_BASE_URL", "").strip() or GROQ_BASE_URL
    else:
        api_key = os.getenv("AI_API_KEY", os.getenv("OPENAI_API_KEY", "")).strip() or groq_key
        model = os.getenv("AI_MODEL", "").strip() or groq_model
        base_url = os.getenv("AI_BASE_URL", "").strip()

    return Settings(
        ai_provider=provider,
        ai_api_key=api_key,
        ai_model=model,
        ai_base_url=base_url,
        max_context_chars=int(os.getenv("MAX_CONTEXT_CHARS", "12000")),
        max_upload_bytes=int(os.getenv("MAX_UPLOAD_BYTES", str(25 * 1024 * 1024))),
    )
