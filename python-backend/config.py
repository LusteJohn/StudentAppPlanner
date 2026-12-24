"""Configuration for the PDF extraction + quiz generation backend."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    """Runtime configuration read from environment variables."""

    # Which AI provider to use: "openai", "anthropic", "gemini", or "none".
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
    provider = os.getenv("AI_PROVIDER", "openai").strip().lower() or "openai"
    return Settings(
        ai_provider=provider,
        ai_api_key=os.getenv("AI_API_KEY", os.getenv("OPENAI_API_KEY", "")).strip(),
        ai_model=os.getenv("AI_MODEL", "").strip(),
        ai_base_url=os.getenv("AI_BASE_URL", "").strip(),
        max_context_chars=int(os.getenv("MAX_CONTEXT_CHARS", "12000")),
        max_upload_bytes=int(os.getenv("MAX_UPLOAD_BYTES", str(25 * 1024 * 1024))),
    )
