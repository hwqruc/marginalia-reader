"""Regenerate the original, MIT-licensed four-page reading guide and example anchors."""
import hashlib
import json
from pathlib import Path

from reportlab.pdfgen import canvas

ASSETS = Path(__file__).resolve().parents[1] / "assets"
PATH = ASSETS / "reading-as-a-method.pdf"
W, H = 612, 792
pdf = canvas.Canvas(str(PATH), pagesize=(W, H), invariant=True)
pdf.setTitle("Reading as a Method")
pdf.setAuthor("Marginalia")
pdf.setSubject("An original guide to reading and annotating academic papers")
INK = "#252823"
GREEN = "#475e49"
MUTED = "#6b7165"
notes = []


def text(value, x, y, size=11, face="Times-Roman", ink=INK):
    pdf.setFillColor(ink)
    pdf.setFont(face, size)
    pdf.drawString(x, H-y, value)


def rule(y, x=55, end=557):
    pdf.setStrokeColor("#b5b7aa")
    pdf.setLineWidth(0.6)
    pdf.line(x, H-y, end, H-y)


def paragraph(value, x, y, width, size=10.8, line=15, face="Times-Roman"):
    lines = []
    current = ""
    for word in value.split():
        candidate = f"{current} {word}".strip()
        if current and pdf.stringWidth(candidate, face, size) > width:
            lines.append(current)
            current = word
        else:
            current = candidate
    lines.append(current)
    for i, row in enumerate(lines):
        text(row, x, y + i * line, size, face)
    return y + len(lines) * line


def note(value, x, y, color, content, number, size=10.8):
    width = pdf.stringWidth(value, "Times-Roman", size)
    notes.append({"id":f"8cb95ad5-5346-4f19-bf77-526108e4090{number}", "page":1,
                  "quote":value, "rects":[{"x":x/W,"y":(y-9)/H,"w":width/W,"h":12/H}],
                  "color":color,"mark":"highlight","text":content,"source":"user",
                  "collapsed":False,"created":"2026-01-01T00:00:00Z","updated":"2026-01-01T00:00:00Z"})
    text(value, x, y, size)


def footer(n, total=4):
    rule(740)
    text("MARGINALIA  /  READER SERIES", 55, 758, 7.3, "Helvetica", MUTED)
    text(f"{n:02d} / {total:02d}", 524, 758, 7.3, "Helvetica", MUTED)
    pdf.showPage()


pdf.bookmarkPage("opening")
pdf.addOutlineEntry("Reading as a Method", "opening")
text("MARGINALIA READER SERIES", 55, 49, 8.2, "Helvetica-Bold", GREEN)
text("READER GUIDE   /   01", 465, 49, 7.4, "Helvetica", MUTED)
rule(61)
text("Reading as a Method", 53, 125, 44, "Times-Roman")
text("Annotation and the work of understanding", 56, 154, 19, "Times-Italic", GREEN)
text("Marginalia", 56, 190, 10, "Helvetica-Bold")
text("2026  /  An original reader guide", 56, 207, 9, "Helvetica", MUTED)
rule(227)
text("Abstract", 56, 256, 14, "Times-Bold")
paragraph("Annotation turns an encounter with a text into a record of questions, connections, and unresolved ideas. This guide describes a simple method for academic reading: identify the work a passage performs, trace the evidence supporting it, and place a durable note at the point where your own thinking begins.", 56, 277, 489, size=11.4, line=16)
text("Keywords", 56, 342, 8.7, "Helvetica-Bold", GREEN)
text("close reading, annotation, evidence, research practice", 108, 342, 9, "Helvetica", MUTED)
rule(361)
text("1   Reading with a question", 56, 391, 15, "Times-Bold")
text("2   A margin for thinking", 320, 391, 15, "Times-Bold")
paragraph("A paper can answer more than one kind of question. Begin by asking what the author is trying to explain, then look for the claims on which that explanation depends. Read the abstract for orientation, and return to it after examining the evidence.", 56, 414, 227)
note("Read for the work a passage performs.", 56, 503, "green",
     "**A question to carry**\n\nWhat is this passage doing for the argument?", 1)
paragraph("A definition establishes what a concept can mean. A method specifies how an observation was made. A finding reports what the authors observed. These roles affect what a reader can reasonably infer from the same sentence.", 56, 523, 227)
paragraph("When an argument feels difficult, pause at the first sentence you cannot explain. Identify the term, assumption, or missing step that makes it difficult. That small interruption gives your next reading a specific purpose.", 56, 618, 227)
paragraph("A note placed next to a passage makes it possible to return to the original moment of interpretation. Over time, that record can reveal what you understood immediately and what required a second reading.", 320, 414, 237)
paragraph("For a useful margin note, quote briefly and write a sentence in your own words. Ask what the evidence supports, which change would alter the conclusion, or how the idea might travel to another setting.", 320, 497, 236)
note("Keep the evidence beside the inference.", 320, 578, "yellow",
     "**Evidence and inference**\n\nWhich sentence would I cite to justify my reading?", 2)
paragraph("A margin filled with copied sentences can still leave the argument obscure. A short note about why a particular claim matters often makes it easier to find that claim again.", 320, 600, 237)
footer(1)

sections = [
    ("Following the evidence", "3   From claims to evidence",
     "When an article reports a result, follow the chain from the result back to the observation, measurement, or interpretation that produced it.",
     "Ask what would have counted as a different observation. The answer clarifies whether the claim depends on a particular sample, measurement strategy, or theoretical distinction."),
    ("Reading methods closely", "4   Learn the method",
     "An unfamiliar method becomes more concrete when you recount what the researchers did in the order they did it.",
     "Identify the unit of observation, what changed across units, and which information was available at each step. Distinguish a replicable decision from a judgment the article leaves implicit."),
    ("Returning to the margin", "5   Revisit and synthesize",
     "Reopen the text with the questions you wrote on the first pass. Mark which questions the paper answers, which need adjacent evidence, and which could become research questions.",
     "A good note retains enough of the source that you can check your earlier interpretation. Record where the argument depends on a particular population, historical context, or sample."),
]
for n, (title, subsection, intro, body) in enumerate(sections, 2):
    if n == 3:
        pdf.setPageSize((W, H - 32))
    else:
        pdf.setPageSize((W, H))
    pdf.bookmarkPage(f"section{n}")
    pdf.addOutlineEntry(title, f"section{n}")
    text("MARGINALIA READER SERIES", 55, 49, 8.2, "Helvetica-Bold", GREEN)
    rule(61)
    text(title, 55, 119, 34)
    text(subsection, 55, 169, 16, "Times-Bold")
    paragraph(intro, 55, 198, 498, size=13, line=19)
    rule(261)
    text("Reading practice", 55, 295, 14, "Times-Bold")
    paragraph(body, 55, 322, 498, size=12, line=18)
    text("A passage worth revisiting", 55, 436, 14, "Times-Bold")
    paragraph("Try this approach with a paragraph whose conclusion you can summarize but whose warrant is still unclear. Write down the evidence you expect to find before looking for it. Compare that expectation with what the paper actually reports.", 55, 465, 500, size=12, line=18)
    if n == 3:
        rule(544)
        text("Example: Accuracy = correct predictions / all predictions", 55, 573, 13, "Times-Italic")
        pdf.rect(55, 148, 500, 34)
        text("Quantity", 68, 632, 10, "Helvetica-Bold")
        text("Illustrative value", 250, 632, 10, "Helvetica-Bold")
        text("Correct predictions", 68, 661)
        text("75 of 100", 250, 661)
    footer(n)
pdf.save()

manifest = {
    "paper": {"id": hashlib.sha256(PATH.read_bytes()).hexdigest(), "title":"Reading as a Method",
              "author":"Marginalia", "year":"2026", "doi":"", "folder":"Reader series",
              "tags":["Close reading","Annotation"], "pages":len(sections)+1,"status":"reading",
              "filename":PATH.name},
    "notes":notes,
}
(ASSETS/"sample.json").write_text(json.dumps(manifest, indent=2)+"\n")
