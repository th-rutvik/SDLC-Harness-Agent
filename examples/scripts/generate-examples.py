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


def main() -> int:
    write_pdf(parse((SOURCES / "online-store-prd.md").read_text()), EXAMPLES / "online-store-prd.pdf")
    write_docx(parse((SOURCES / "admin-dashboard-brief.md").read_text()), EXAMPLES / "admin-dashboard-brief.docx")
    print("generated: online-store-prd.pdf, admin-dashboard-brief.docx")
    return 0


if __name__ == "__main__":
    sys.exit(main())
