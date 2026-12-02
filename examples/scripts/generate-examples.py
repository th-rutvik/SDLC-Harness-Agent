#!/usr/bin/env python3
"""Render the example requirement documents (PDF and DOCX) from Markdown sources.

Usage: python3 examples/scripts/generate-examples.py
Needs: reportlab, python-docx. Output is deterministic for the same sources.
"""
from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

EXAMPLES = Path(__file__).resolve().parent.parent
SOURCES = EXAMPLES / "sources"


def parse(md: str) -> list[tuple[str, object]]:
    """Very small Markdown subset: #, ##, ###, '- ' bullets, '|' tables, paragraphs."""
    blocks: list[tuple[str, object]] = []
    bullets: list[str] = []
    rows: list[list[str]] = []

    def flush() -> None:
        nonlocal bullets, rows
        if bullets:
            blocks.append(("bullets", bullets))
            bullets = []
        if rows:
            blocks.append(("table", rows))
            rows = []

    for raw in md.splitlines():
        line = raw.strip()
        if line.startswith("|"):
            cells = [c.strip() for c in line.strip("|").split("|")]
            if not all(set(c) <= {"-", " "} for c in cells):
                rows.append(cells)
            continue
        if line.startswith("- "):
            bullets.append(line[2:])
            continue
        flush()
        if not line:
            continue
        level = len(line) - len(line.lstrip("#"))
        if level:
            blocks.append((f"h{level}", line[level:].strip()))
        else:
            blocks.append(("p", line))
    flush()
    return blocks


def write_pdf(blocks: list[tuple[str, object]], out: Path) -> None:
    styles = getSampleStyleSheet()
    style_for = {"h1": styles["Title"], "h2": styles["Heading2"], "h3": styles["Heading3"], "p": styles["BodyText"]}
    story = []
    for kind, value in blocks:
        if kind == "bullets":
            items = [ListItem(Paragraph(text, styles["BodyText"])) for text in value]  # type: ignore[union-attr]
            story.append(ListFlowable(items, bulletType="bullet"))
        elif kind == "table":
            table = Table(value, hAlign="LEFT")
            table.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
            ]))
            story.append(table)
        else:
            story.append(Paragraph(str(value), style_for.get(kind, styles["BodyText"])))
        story.append(Spacer(1, 6))
    doc = SimpleDocTemplate(str(out), pagesize=A4, title=out.stem, author="SprintForge examples",
                            creator="SprintForge", invariant=1)
    doc.build(story)


def write_docx(blocks: list[tuple[str, object]], out: Path) -> None:
    doc = Document()
    doc.core_properties.author = "SprintForge examples"
    for kind, value in blocks:
        if kind.startswith("h"):
            doc.add_heading(str(value), level=int(kind[1]) - 1)
        elif kind == "bullets":
            for text in value:  # type: ignore[union-attr]
                doc.add_paragraph(text, style="List Bullet")
        elif kind == "table":
            rows = value  # type: ignore[assignment]
            table = doc.add_table(rows=len(rows), cols=len(rows[0]))
            table.style = "Table Grid"
            for r, row in enumerate(rows):
                for c, cell in enumerate(row):
                    table.cell(r, c).text = cell
        else:
            doc.add_paragraph(str(value))
    doc.save(str(out))


EVENT_ROWS = [
    ["ID", "Requirement", "Priority", "Notes"],
    ["R1", "Visitors can browse upcoming events by date and city", "Must", ""],
    ["R2", "Visitors can book up to 6 seats per event", "Must", "Seat limit per order"],
    ["R3", "Organisers can create events with capacity and price", "Must", ""],
    ["R4", "Booking confirmation email with a QR code", "Should", "Provider not chosen"],
    ["R5", "Waiting list when an event is full", "Could", ""],
]

SLIDES = [
    ("Lanternfield Events: booking site kickoff", ["Fictional SprintForge example", "Kickoff, March"]),
    ("Why", ["Bookings are taken by phone today", "Organisers re-type seat counts into a spreadsheet"]),
    ("Must have", ["Browse events by date and city", "Book up to 6 seats", "Organiser dashboard with seats left"]),
    ("Constraints", ["Launch in 10 weeks", "Payments through the existing card provider"]),
]

OCR_LINES = ["Whiteboard note - fictional", "Checkout must show seats left", "Refunds within 14 days"]


def write_xlsx(out: Path) -> None:
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = "Requirements"
    for row in EVENT_ROWS:
        ws.append(row)
    risks = wb.create_sheet("Risks")
    risks.append(["Risk", "Mitigation"])
    risks.append(["Double booking under load", "Seat holds with expiry"])
    wb.properties.creator = "SprintForge examples"
    wb.save(str(out))


def write_pptx(out: Path) -> None:
    from pptx import Presentation

    deck = Presentation()
    for title, bullets in SLIDES:
        slide = deck.slides.add_slide(deck.slide_layouts[1])
        slide.shapes.title.text = title
        body = slide.placeholders[1].text_frame
        body.text = bullets[0]
        for bullet in bullets[1:]:
            body.add_paragraph().text = bullet
    deck.core_properties.author = "SprintForge examples"
    deck.save(str(out))


def write_scan_png(out: Path) -> None:
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("L", (1400, 360), color=255)
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 44)
    except OSError:
        font = ImageFont.load_default(size=44)
    for i, line in enumerate(OCR_LINES):
        draw.text((40, 40 + i * 100), line, fill=0, font=font)
    image.save(str(out), optimize=True)


def main() -> int:
    write_pdf(parse((SOURCES / "online-store-prd.md").read_text()), EXAMPLES / "online-store-prd.pdf")
    write_docx(parse((SOURCES / "admin-dashboard-brief.md").read_text()), EXAMPLES / "admin-dashboard-brief.docx")
    write_xlsx(EXAMPLES / "event-booking-requirements.xlsx")
    write_pptx(EXAMPLES / "event-booking-kickoff.pptx")
    write_scan_png(EXAMPLES / "whiteboard-note.png")
    print("generated: pdf, docx, xlsx, pptx, png")
    return 0


if __name__ == "__main__":
    sys.exit(main())
