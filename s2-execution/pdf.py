"""Generate a paginated local PDF using the already installed PyMuPDF."""
import html
import json
import sys
from pathlib import Path
import fitz

src, dest = map(Path, sys.argv[1:3])
if dest.exists() or dest.suffix.lower() != ".pdf":
    raise ValueError("Destination must be a new PDF")
spec = json.loads(src.read_text(encoding="utf-8"))
def escape(s):
    return html.escape(s, quote=True)
parts = ["<h1>" + escape(spec["title"]) + "</h1>"]
for item in spec["sections"]:
    parts.append("<h2>" + escape(item["heading"]) + "</h2>")
    for line in item["body"].splitlines():
        if line.strip():
            parts.append("<p>" + escape(line) + "</p>")
style = """
body { font-family: sans-serif; font-size: 10.5pt; color: #172b38; }
h1 { color: #174b60; font-size: 24pt; margin-bottom: 18pt; }
h2 { color: #174b60; font-size: 15pt; margin-top: 13pt; }
p { margin-bottom: 7pt; line-height: 1.35; }
"""
story = fitz.Story(html="".join(parts), user_css=style)
paper = fitz.paper_rect("a4")
box = fitz.Rect(54, 54, paper.width - 54, paper.height - 54)
writer = fitz.DocumentWriter(str(dest))
more = True
pages = 0
while more:
    if pages >= 200:
        raise ValueError("PDF page limit exceeded")
    dev = writer.begin_page(paper)
    more, _ = story.place(box)
    story.draw(dev)
    writer.end_page()
    pages += 1
writer.close()
with fitz.open(dest) as check:
    assert check.page_count == pages and pages > 0
    assert check[0].get_text().strip()
