"""Extract text from PDF documents using PyMuPDF."""

from __future__ import annotations

from dataclasses import dataclass

import pymupdf


@dataclass
class ExtractedPage:
    page_number: int
    text: str


@dataclass
class ExtractionResult:
    page_count: int
    pages: list[ExtractedPage]
    full_text: str


def extract_pdf_text(data: bytes) -> ExtractionResult:
    """Extract per-page and full text from PDF bytes.

    Raises ValueError for encrypted or unreadable documents.
    """
    if not data:
        raise ValueError("The uploaded file is empty.")

    try:
        document = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:  # noqa: BLE001 - surfaced to the client as a 400
        raise ValueError("Could not read the PDF file.") from exc

    try:
        if document.needs_pass:
            raise ValueError("This PDF is password protected.")

        pages: list[ExtractedPage] = []
        for index, page in enumerate(document):
            text = page.get_text("text") or ""
            pages.append(ExtractedPage(page_number=index + 1, text=text.strip()))

        full_text = "\n\n".join(page.text for page in pages if page.text)
        return ExtractionResult(page_count=document.page_count, pages=pages, full_text=full_text)
    finally:
        document.close()


def select_pages(pages: list[ExtractedPage], page_numbers: list[int] | None) -> list[ExtractedPage]:
    """Return the pages matching `page_numbers` (1-based).

    If `page_numbers` is None/empty, all pages are returned (entire document).
    """
    if not page_numbers:
        return pages
    wanted = set(page_numbers)
    return [page for page in pages if page.page_number in wanted]


def chunk_text(text: str, max_chars: int = 4000, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks suitable for AI processing."""
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    step = max(1, max_chars - overlap)
    while start < len(cleaned):
        chunks.append(cleaned[start : start + max_chars])
        if start + max_chars >= len(cleaned):
            break
        start += step
    return chunks
