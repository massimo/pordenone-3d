"""The two pharmacy PDFs -> JSON {duty: [[comune, name, address, [phones], first day, last day (not included), night 0/1]], extra: [[comune, name, address, day, [hours]]]}.
Usage: read_pharmacies.py TURNISETTIMANE.PDF APERTURESTRAORDINARIE.PDF"""
import sys, json, re, pdfplumber
iso = lambda d: "-".join(reversed(d.split("/")))
flat = lambda s: re.sub(r"\s+", " ", s or "").strip()
MONTH = {m: i + 1 for i, m in enumerate("gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split())}
def rows(path):
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables(): yield from table
duty, bad = [], 0
for r in rows(sys.argv[1]):
    if len(r) == 7 and all(re.fullmatch(r"\d\d/\d\d/\d{4}", flat(c)) for c in r[4:6]):
        duty.append([flat(r[0]), flat(r[1]), flat(r[2]), re.findall(r"\d[\d\- /]{6,}\d", r[3] or ""), iso(flat(r[4])), iso(flat(r[5])), int("notturno" in flat(r[6]).lower())])
    elif any(re.search(r"\d\d/\d\d/\d{4}", c or "") for c in r): bad += 1
if len(duty) < 20 or bad > 3: sys.exit(f"The rota's layout has changed ({len(duty)} rows read, {bad} not). Keeping the old file.")
extra = []
try:
    for r in rows(sys.argv[2]):
        m = next((m for c in r if (m := re.search(r"(\d{1,2}) (%s) (\d{4})" % "|".join(MONTH), flat(c).lower()))), None)
        if m and len(r) == 6: extra.append([flat(r[0]), flat(r[2]), flat(r[1]), f"{m[3]}-{MONTH[m[2]]:02}-{int(m[1]):02}", ["–".join(h) for c in r[4:] for h in [re.findall(r"\d\d:\d\d", c or "")] if len(h) == 2]])
except Exception as e: print("Extra openings not read:", e, file=sys.stderr)
print(f"{len(duty)} duty rows, {bad} unreadable, {len(extra)} extra openings", file=sys.stderr)
json.dump({"duty": duty, "extra": extra}, sys.stdout, ensure_ascii=False)
