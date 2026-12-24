from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PdfReadError


MAX_PDF_PAGES = 100
MAX_EXTRACTED_CHARACTERS = 250_000


class PdfExtractionError(ValueError):
    pass


def extract_pdf_text(content: bytes) -> dict[str, str | int | bool]:
    if not content.startswith(b"%PDF-"):
        raise PdfExtractionError("The stored file is not a readable PDF.")

    try:
        reader = PdfReader(BytesIO(content), strict=False)
    except PdfReadError as exc:
        raise PdfExtractionError("The PDF is damaged or cannot be read.") from exc

    if reader.is_encrypted and not reader.decrypt(""):
        raise PdfExtractionError("Password-protected PDFs cannot be extracted.")
    if len(reader.pages) > MAX_PDF_PAGES:
        raise PdfExtractionError(f"PDF text extraction is limited to {MAX_PDF_PAGES} pages.")

    text_parts = []
    pages_with_text = 0
    pages_checked = 0
    character_count = 0
    truncated = False
    try:
        for page in reader.pages:
            pages_checked += 1
            page_text = page.extract_text() or ""
            if page_text.strip():
                pages_with_text += 1
            if not page_text:
                continue
            separator = "\n\n" if text_parts else ""
            available = MAX_EXTRACTED_CHARACTERS - character_count - len(separator)
            if len(page_text) > available:
                if available > 0:
                    text_parts.append(f"{separator}{page_text[:available]}")
                    character_count += len(separator) + available
                truncated = True
                break
            text_parts.append(f"{separator}{page_text}")
            character_count += len(separator) + len(page_text)
    except PdfReadError as exc:
        raise PdfExtractionError("The PDF contains unreadable page data.") from exc

    text = "".join(text_parts)
    return {
        "status": "TEXT_EXTRACTED" if text.strip() else "NO_TEXT_FOUND",
        "page_count": len(reader.pages),
        "pages_checked": pages_checked,
        "pages_with_text": pages_with_text,
        "text": text,
        "text_truncated": truncated,
    }
