#!/usr/bin/env python3
"""Bake what a search engine reads into index.html, from data/benchmark.json.

The board is drawn in the browser, so until 2026-12-06 the served HTML named no model and no
score: in 90 days of Google data the site was found only by its own name, and no model search
ever showed it (Editor knowledge/research/bench-seo-202612). This script writes, from the same
generated JSON the board reads:

  - <title>, the meta description and the og:/twitter: copies of both, naming the leaderboard
    and the current top models;
  - the Dataset schema's dateModified;
  - the hero lede and the "Updated" date;
  - the Featured runs as plain rows inside the board's own <thead>/<tbody>, which main.js
    clears and redraws on load (theme-boot.js hides the table while it loads), so a reader with
    JavaScript never sees them and a crawler or a reader without it gets the real ranking.

No number is typed here: every figure comes from the JSON, so the rule in CLAUDE.md holds.
Dependency-free and idempotent. Runs as part of the Netlify build command, before
stamp-assets.py; run it locally too so the committed index.html matches what deploys.
Exits non-zero if a target element is missing, so a page change cannot silently disable it.
"""
import html
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "index.html"
DATA = ROOT / "data" / "benchmark.json"


def esc(s):
    return html.escape(str(s), quote=True)


def score(v):
    return f"{v:.1f}"


def nice_date(iso):
    d = date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def label(r):
    return f"{r['model']} ({r['effort']})" if r.get("effort") and r["effort"] != "default" else r["model"]


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    m = data["meta"]
    featured = sorted((r for r in data["runs"] if r.get("featured") and not r.get("superseded")),
                      key=lambda r: (-r["fixed"], r["model"], r.get("effort") or ""))
    if not featured:
        sys.exit("bake-seo: no featured runs in data/benchmark.json")

    # Best row per model, for the sentence: the same model at two effort levels is one name.
    best, seen = [], set()
    for r in featured:
        if r["model"] not in seen:
            seen.add(r["model"]); best.append(r)
    top = best[:3]
    total = m["planted_total"]
    updated = m["updated"]

    title = f"Bug Hunt Bench: AI coding model leaderboard on {total} real bugs, graded blind"
    desc = (f"Which AI model finds and fixes the most real bugs? Updated {nice_date(updated)}: "
            + ", ".join(f"{label(r)} {score(r['fixed'])}" for r in top)
            + f" of {total}. {m['models']} models, {m['runs']} runs, graded blind against a withheld answer key.")

    page = PAGE.read_text(encoding="utf-8")
    subs = [
        (r"<title>[^<]*</title>", f"<title>{esc(title)}</title>"),
        (r'(<meta name="description" content=")[^"]*(")', rf"\g<1>{esc(desc)}\g<2>"),
        (r'(<meta property="og:title" content=")[^"]*(")', rf"\g<1>{esc(title)}\g<2>"),
        (r'(<meta property="og:description" content=")[^"]*(")', rf"\g<1>{esc(desc)}\g<2>"),
        (r'(<meta name="twitter:title" content=")[^"]*(")', rf"\g<1>{esc(title)}\g<2>"),
        (r'(<meta name="twitter:description" content=")[^"]*(")', rf"\g<1>{esc(desc)}\g<2>"),
        (r'("dateModified": ")[^"]*(")', rf"\g<1>{updated}\g<2>"),
        (r'(<p class="lede" id="hero-lede">)[^<]*(</p>)', rf"\g<1>{esc(m['subtitle'])}\g<2>"),
        (r'(<time id="hero-updated" datetime=")[^"]*(">)[^<]*(</time>)',
         rf"\g<1>{updated}\g<2>{esc(nice_date(updated))}\g<3>"),
    ]
    head = ("<tr><th scope=\"col\">#</th><th scope=\"col\">Model</th><th scope=\"col\">Effort</th>"
            f"<th scope=\"col\">Harness</th><th scope=\"col\">Planted bugs fixed, of {total}</th>"
            "<th scope=\"col\">Run date</th></tr>")
    rows = "".join(
        f"<tr><td>{i}</td><th scope=\"row\">{esc(r['model'])}</th><td>{esc(r.get('effort') or '')}</td>"
        f"<td>{esc(r['harness'])}</td><td>{score(r['fixed'])}</td><td>{esc(r['date'])}</td></tr>"
        for i, r in enumerate(featured, 1))
    subs += [
        (r'(<thead id="board-head">).*?(</thead>)', rf"\g<1>{head}\g<2>"),
        (r'(<tbody id="board-body">).*?(</tbody>)', rf"\g<1>{rows}\g<2>"),
    ]
    for pat, rep in subs:
        page, n = re.subn(pat, lambda _m, rep=rep, pat=pat: _m.expand(rep), page, count=1, flags=re.S)
        if n != 1:
            sys.exit(f"bake-seo: no match for {pat!r} in index.html")
    PAGE.write_text(page, encoding="utf-8", newline="\n")
    print(f"bake-seo: {len(featured)} featured rows, top: {', '.join(label(r) for r in top)}; updated {updated}")


if __name__ == "__main__":
    main()
