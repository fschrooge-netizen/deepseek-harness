"""Local, dependency-light editable document generator (python-docx)."""
import json
import sys
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

src, dest = map(Path, sys.argv[1:3])
if dest.exists() or dest.suffix.lower() != ".docx":
    raise ValueError("Destination must be a new DOCX")
spec = json.loads(src.read_text(encoding="utf-8"))
doc = Document()
section = doc.sections[0]
section.top_margin = Inches(0.8)
section.bottom_margin = Inches(0.8)
section.left_margin = Inches(0.85)
section.right_margin = Inches(0.85)
styles = doc.styles
for name in ("Normal", "Heading 1", "Heading 2", "Title"):
    styles[name].font.name = "Calibri"
styles["Normal"].font.size = Pt(11)
styles["Normal"].paragraph_format.space_after = Pt(7)
styles["Heading 1"].font.size = Pt(15)
styles["Heading 1"].font.color.rgb = RGBColor.from_string("174B60")
title = doc.add_heading(spec["title"], 0)
title.alignment = WD_ALIGN_PARAGRAPH.LEFT
for item in spec["sections"]:
    doc.add_heading(item["heading"], level=1)
    for line in item["body"].splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith(("- ", "* ")):
            doc.add_paragraph(line[2:], style="List Bullet")
        else:
            doc.add_paragraph(line)
doc.save(dest)
validated = Document(dest)
assert validated.paragraphs[0].text == spec["title"]
assert len(validated.paragraphs) >= 1 + len(spec["sections"])
