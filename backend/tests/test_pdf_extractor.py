from io import BytesIO

import pytest
from pypdf import PdfWriter

from app.documents.pdf_extractor import PdfExtractionError, extract_pdf_text


def test_blank_pdf_reports_no_text_without_claiming_ocr():
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    pdf = BytesIO()
    writer.write(pdf)

    result = extract_pdf_text(pdf.getvalue())

    assert result["status"] == "NO_TEXT_FOUND"
    assert result["page_count"] == 1
    assert result["pages_checked"] == 1
    assert result["pages_with_text"] == 0
    assert result["text"] == ""


def test_non_pdf_content_fails_explicitly():
    with pytest.raises(PdfExtractionError, match="not a readable PDF"):
        extract_pdf_text(b"not a PDF")
