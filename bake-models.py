#!/usr/bin/env python3
"""Write one page per model (/models/<slug>) from data/benchmark.json, and link them from the site.

People search "<model> benchmark" and the board alone answers none of those searches (Editor
knowledge/research/bench-seo-202612). Each page holds that model's best row, every effort level and
its closest rivals. It writes, all from the same generated JSON the board reads:

  - models/<slug>.html            one page per model (not committed: written on every deploy)
  - assets/js/model-pages.js      model name -> page, so the board's table can link its names
  - the Models menu               in the header of index.html, method.html and harness/*.html
  - sitemap.xml                   one entry per model page

No number is typed here, so the rule in CLAUDE.md holds. Dependency-free and idempotent. Runs in the
Netlify build command after bake-seo.py and before stamp-assets.py; run it locally to see the pages.

WHICH MODELS: the names in MODELS, plus every model with a run dated AUTO_FROM or later, so a new
model gets its page with the wave that publishes it. A page never disappears by itself: that would
turn an indexed URL into a 404. To retire one, remove it here and add a redirect.
"""
import html
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = "https://bughunt.productcompass.pm"
AUTO_FROM = "2026-12-25"
MODELS = ["GPT-6.3 Astra", "Opus 5.6", "GPT-6.2 Astra", "Gemini 4 Neon", "Fable 5.2", "Gemini 4 Carbon",
          "GPT-6.2 Sol", "DeepSeek V4.1 Flash 1214", "Mistral 5 Flash", "Sonnet 5.6", "Gemini Helium", "Ergo 1.0"]
MENU_SIZE = 7
EFFORTS = ["max", "xhigh", "high", "medium", "low", "minimal", "default"]
# The coding agent of the model's own maker, for the AFK Pilot heading on its page.
OWN_AGENT = {"xAI": "Grok Build", "Mistral": "Mistral Vibe", "Meta": "Muse Code", "Google": "Antigravity"}
MENU_START, MENU_END = "<!-- models-menu:start -->", "<!-- models-menu:end -->"
MAP_START, MAP_END = "  <!-- models:start -->", "  <!-- models:end -->"

DATA = json.loads((ROOT / "data" / "benchmark.json").read_text(encoding="utf-8"))
TOTAL = DATA["meta"]["planted_total"]


def esc(s):
    return html.escape(str(s), quote=True)


def num(v):
    return "{:.1f}".format(v).rstrip("0").rstrip(".")


def nice(iso):
    d = date.fromisoformat(iso)
    return "{} {}, {}".format(d.strftime("%B"), d.day, d.year)


def slug(model):
    return re.sub(r"[^a-z0-9]+", "-", model.lower()).strip("-")


def ordinal(n):
    words = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]
    if n <= 10:
        return words[n - 1]
    return str(n) + ("th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th"))


# ---------------------------------------------------------------- the data, one row per effort level
def effort_key(r):
    return EFFORTS.index(r["effort"]) if r["effort"] in EFFORTS else len(EFFORTS)


BY = {}
for run in DATA["runs"]:
    if not run.get("superseded"):
        BY.setdefault(run["model"], []).append(run)
for name, runs in BY.items():
    best = {}
    for r in sorted(runs, key=lambda r: (r["n_runs"], r["date"])):  # most runs behind it, then newest
        best[r["effort"]] = r
    BY[name] = sorted(best.values(), key=effort_key)
TOP = {m: max(rs, key=lambda r: r["fixed"]) for m, rs in BY.items()}
RANK = sorted(TOP, key=lambda m: -TOP[m]["fixed"])


def newest(m):
    return max(r["date"] for r in BY[m])


def place(m):
    return 1 + sum(1 for x in TOP if TOP[x]["fixed"] > TOP[m]["fixed"])


def tied(m):
    return sum(1 for x in TOP if TOP[x]["fixed"] == TOP[m]["fixed"]) > 1


def family(m):
    """'Opus 5.6' -> ('Opus', (5, 6)). A trailing build date such as 1214 counts as part of the version."""
    parts = tuple(int(x) for x in re.findall(r"\d+", m))
    return re.sub(r"[\s-]*\d+(?:\.\d+)*[\s-]*", " ", m).strip(), parts


def previous(m):
    fam, version = family(m)
    older = [x for x in TOP if family(x)[0] == fam and family(x)[1] and family(x)[1] < version]
    return max(older, key=lambda x: family(x)[1]) if older else None


missing = [m for m in MODELS if m not in BY]
if missing:
    sys.exit("bake-models: no current row in data/benchmark.json for " + ", ".join(missing)
             + ". Renamed or removed? Update MODELS and add a redirect for the old page.")
PAGES = sorted((m for m in BY if m in MODELS or newest(m) >= AUTO_FROM), key=RANK.index)


# ---------------------------------------------------------------- shared parts, taken from index.html
INDEX = (ROOT / "index.html").read_text(encoding="utf-8")


def part(pattern, what):
    m = re.search(pattern, INDEX, re.S)
    if not m:
        sys.exit("bake-models: no {} in index.html".format(what))
    return m.group(0)


def menu(current=None):
    latest = sorted(PAGES, key=newest, reverse=True)[:MENU_SIZE]
    items = "".join(
        '\n              <a class="navmenu__item" href="/models/{}"{}>\n'
        '                <span class="navmenu__title">{}</span>\n'
        '                <span class="navmenu__meta">{} of {}</span>\n'
        '              </a>'.format(slug(m), ' aria-current="page"' if m == current else "", esc(m),
                                    num(TOP[m]["fixed"]), TOTAL) for m in latest)
    return (MENU_START + '\n        <details class="navmenu">\n          <summary>Models</summary>\n'
            '          <div class="navmenu__panel">\n            <div class="navmenu__group">\n'
            '              <p class="navmenu__bench">Newest on the board</p>' + items
            + '\n            </div>\n          </div>\n        </details>\n        ' + MENU_END)


def with_menu(page, current=None):
    """Replace the Models menu, or put it in front of Harness Comparisons on a page that has none yet."""
    page = re.sub(re.escape(MENU_START) + ".*?" + re.escape(MENU_END) + r"\s*", "", page, flags=re.S)
    return re.sub(r'<details class="navmenu">', lambda _: menu(current) + '\n        <details class="navmenu">', page, count=1)


def masthead(m):
    s = with_menu(part(r'<header class="masthead">.*?</header>', "masthead"), m)
    s = s.replace('<span class="wordmark" aria-current="page">Bug&nbsp;Hunt&nbsp;Bench</span>',
                  '<a class="wordmark" href="/">Bug&nbsp;Hunt&nbsp;Bench</a>')
    return s.replace('<a href="#leaderboard" aria-current="page">', '<a href="/">')


def afk_block(m):
    own = OWN_AGENT.get(BY[m][0]["vendor"])
    head = "Run {} from your phone".format(own) if own else "Run Grok Build, Mistral Vibe and more from your phone"
    s = part(r'<section class="coda wrap" aria-label="AFK Pilot">.*?</section>', "AFK Pilot block")
    s = re.sub(r'(<h2 class="maker__h">)[^<]*(</h2>)', lambda x: x.group(1) + esc(head) + x.group(2), s, count=1)
    return s.replace("utm_campaign=home", "utm_campaign=" + slug(m)).replace("utm_campaign%3Dhome", "utm_campaign%3D" + slug(m))


# ---------------------------------------------------------------- tables
def bar(kind, value, top, colour=None):
    return '<span class="bar-row bar-row--{0}"><span class="bar bar--{0}{1}" data-w="{2:.4f}"{3}></span>'.format(
        kind, "" if value else " bar--empty", (value or 0) / top, ' data-c="{}"'.format(colour) if colour else "")


def rows(rs, me, rivals):
    ms = max(r["fixed"] for r in rs)
    mw = max(r["wall_min"] or 0 for r in rs) or 1
    mc = max(r["cost_usd"] or 0 for r in rs) or 1
    out = ""
    for r in rs:
        m = r["model"]
        name = '<a class="mlink" href="/models/{}">{}</a>'.format(slug(m), esc(m)) if rivals and m != me and m in PAGES else esc(m)
        n = " · n={}".format(r["n_runs"]) if r["n_runs"] > 1 else ""
        meta = ("#{} · {} · {}{}".format(place(m), esc(r["vendor"]), esc(r["harness"]), n) if rivals
                else "{}{} · {}".format(esc(r["harness"]), n, nice(r["date"])))
        wall = ('<span class="bar-val"><span class="wall__num">{:.1f}</span><span class="wall__unit">min</span></span>'.format(r["wall_min"])
                if r["wall_min"] is not None else '<span class="bar-val">—</span>')
        cost = ('<span class="bar-val"><span class="cost__val">${:.2f}</span></span>'.format(r["cost_usd"])
                if r["cost_usd"] is not None else '<span class="bar-val">—</span>')
        out += (
            '<tr{me}><td class="model-cell"><span class="model"><span class="swatch" data-c="{colour}"></span><span class="model__body">'
            '<span class="model__name">{name} <a class="badge" href="/method#def-effort"><span class="badge__tier">{effort}</span></a></span>'
            '<span class="model__meta">{meta}</span></span></span></td>\n'
            '<td class="score divide">{score}<span class="bar-val"><span class="score__num">{fixed}</span><span class="score__den">/{total}</span></span></span></td>\n'
            '<td class="divide" data-label="Wall clock">{wallbar}{wall}</span></td><td data-label="Cost">{costbar}{cost}</span></td></tr>\n'
        ).format(me=' class="is-me"' if rivals and m == me else "", colour=esc(r["color"]), name=name, effort=esc(r["effort"]),
                 meta=meta, score=bar("score", r["fixed"], ms, esc(r["color"])), fixed=num(r["fixed"]), total=TOTAL,
                 wallbar=bar("wall", r["wall_min"], mw), wall=wall, costbar=bar("cost", r["cost_usd"], mc), cost=cost)
    return out


def table(rs, first, caption, me, rivals):
    return ('<div class="panel"><div class="tablewrap"><table class="board board--model"><caption class="board__caption">{}</caption>'
            '<thead><tr class="cols"><th scope="col">{}</th><th scope="col" class="divide">Fixed <span class="unit">/{}</span></th>'
            '<th scope="col" class="divide">Wall clock <span class="unit">min</span></th><th scope="col">Cost <span class="unit">usd</span></th></tr></thead>\n'
            '<tbody>{}</tbody></table></div></div>').format(caption, first, TOTAL, rows(rs, me, rivals))


KINDS = {"list": "an estimate from tokens at list prices", "bill": "the actual bill", "floor": "a lower bound", "free": "free"}


def cost_note(rs):
    """Says once what the cost column is, as the board does (CLAUDE.md, cost_kind)."""
    kinds = []
    for r in rs:
        if r["cost_usd"] is not None and r["cost_kind"] not in kinds:
            kinds.append(r["cost_kind"])
    if not kinds:
        return ""
    if len(kinds) == 1:
        return " Cost is {}.".format(KINDS.get(kinds[0], kinds[0]))
    main = max(kinds, key=lambda k: sum(1 for r in rs if r["cost_kind"] == k))
    rest = ["{}: {}".format(", ".join("{} ({})".format(esc(r["model"]), esc(r["effort"])) for r in rs if r["cost_kind"] == k),
                            KINDS.get(k, k)) for k in kinds if k != main]
    return " Cost is {}, except {}.".format(KINDS.get(main, main), "; ".join(rest))


# ---------------------------------------------------------------- the page
def page(m):
    rs, b, i, prev = BY[m], TOP[m], RANK.index(m), previous(m)
    s, nth = num(b["fixed"]), ("tied for " if tied(m) else "") + ordinal(place(m))
    lede = "{} is {} of {} models at finding and fixing bugs planted in two production repos.".format(esc(m), nth, len(RANK))
    if prev:
        lede += " {}, the version before it, fixed {}.".format(esc(prev), num(TOP[prev]["fixed"]))
    cheap = [r for r in rs if r is not b and r["cost_usd"] and b["cost_usd"]
             and r["cost_usd"] <= .5 * b["cost_usd"] and r["fixed"] >= .85 * b["fixed"]]
    caption = "Planted bugs fixed, out of {}, with the time and cost of one full run.".format(TOTAL)
    if cheap:
        v = max(cheap, key=lambda r: r["fixed"])
        caption = "At {} effort it fixed {} for ${:.2f} a run. At {} it fixed {} for ${:.2f}.".format(
            esc(v["effort"]), num(v["fixed"]), v["cost_usd"], esc(b["effort"]), s, b["cost_usd"])
    caption += cost_note(rs)

    hits, n = b.get("bug_hits") or {}, b.get("coverage_runs") or b["n_runs"]
    always = sum(1 for h in hits.values() if h == n)
    some = len(hits) - always
    never = TOTAL - always - some
    figure = ""
    if hits:
        striped = (' <span class="tickkey"><span class="tickkey__mark tickkey__mark--some"></span>Striped: fixed in some of its {} runs (<b>{}</b>).</span>'
                   .format(n, some) if some else "")
        figure = (
            '<figure class="tickrule"><div class="tickrule__plot" aria-hidden="true">{ticks}</div><figcaption>Each tick is one of the <b>{total}</b> planted bugs. '
            '<span class="tickkey tickkey--fixed"><span class="tickkey__mark"></span>Solid: fixed {when} (<b>{always}</b>).</span>{striped} '
            '<span class="tickkey tickkey--survivor"><span class="tickkey__mark"></span>Hollow: never fixed by it (<b>{never}</b>).</span></figcaption></figure>'
        ).format(ticks='<span class="tick tick--fixed"></span>' * always + '<span class="tick tick--some"></span>' * some
                 + '<span class="tick tick--survivor"></span>' * never, total=TOTAL,
                 when="in all {} runs".format(n) if n > 1 else "in its run", always=always, striped=striped, never=never)

    near = [TOP[x] for x in RANK[max(0, i - 3):i + 5]]
    if prev and TOP[prev] not in near:
        near.append(TOP[prev])
    near_cap = "Each model at its best effort level."
    if prev:
        near_cap += " {}, the version before {}, is in the table too.".format(esc(prev), esc(m))
    near_cap += cost_note(near)

    title = "{} benchmark: {} of {} real bugs fixed".format(m, s, TOTAL)
    desc = "{} fixed {} of {} planted bugs at {} effort, {} of {} models, graded blind. Score, cost and time at every effort level.".format(
        m, s, TOTAL, b["effort"], nth, len(RANK))
    url = "{}/models/{}".format(SITE, slug(m))
    image = re.search(r'<meta property="og:image" content="([^"]+)"', INDEX).group(1)
    caveat = '\n<p class="pullquote"><b>Before you quote this score.</b> {}</p>'.format(esc(b["caveat"])) if b.get("caveat") else ""
    runs = "{} full run{}".format(b["n_runs"], "" if b["n_runs"] == 1 else "s")
    return '''<!doctype html>
<html lang="en">
<head>
<!-- written by bake-models.py from data/benchmark.json on every deploy; do not edit -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#eef0f3">
<meta name="author" content="Pawel Huryn">
<script src="/assets/js/theme-boot.js"></script>
<meta property="og:type" content="article">
<meta property="og:site_name" content="Bug Hunt Bench">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Bug Hunt Bench leaderboard">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{image}">
<meta name="twitter:creator" content="@PawelHuryn">
{head}
<script type="module" src="/assets/js/model.js"></script>
<script src="/assets/js/clarity.js" async></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to the results</a>
{masthead}
<main id="main">
<section class="hero wrap"><p class="kicker">{vendor} · Run {ran}</p>
<h1>{name} benchmark: <em>{s} of {total}</em> real bugs fixed</h1>
<p class="lede">{lede}</p>
<aside class="bridge"><p class="eyebrow">How it was tested</p><p>One prompt per repo in {harness}, {runs} at {effort} effort. An independent judge grades the diff against an answer key the model never sees.</p><p class="bridge__more"><a href="/method">Method, caveats and definitions</a></p></aside>
{figure}</section>
<section class="views wrap"><div class="views__bar"><h2 class="views__title">{name} at every effort level</h2></div>
{efforts}</section>
<section class="views wrap"><div class="views__bar"><h2 class="views__title">{name} and its closest rivals</h2><a class="views__more" href="/">All {models} models</a></div>
{rivals}{caveat}</section>
{afk}
</main>
{footer}
</body>
</html>
'''.format(title=esc(title), desc=esc(desc), url=url, image=image,
           head=part(r'<link rel="icon" href="/assets/favicon.svg".*?<link rel="stylesheet" href="/assets/css/models.css[^>]*>', "stylesheets"),
           masthead=masthead(m), vendor=esc(b["vendor"]), ran=nice(b["date"]), name=esc(m), s=s, total=TOTAL, lede=lede,
           harness=esc(b["harness"]), runs=runs, effort=esc(b["effort"]), figure=figure,
           efforts=table(rs, "Effort", caption, m, False), models=len(RANK), rivals=table(near, "Model", near_cap, m, True),
           caveat=caveat, afk=afk_block(m),
           footer=re.sub(r'(<time id="footer-updated" datetime=")[^"]*(">)[^<]*', lambda x: x.group(1) + DATA["meta"]["updated"] + x.group(2)
                         + nice(DATA["meta"]["updated"]), part(r'<footer class="footer">.*?</footer>', "footer")))


def write(path, text):
    old = path.read_text(encoding="utf-8") if path.exists() else None
    if old != text:
        path.write_text(text, encoding="utf-8", newline="\n") if sys.version_info >= (3, 10) else path.write_bytes(text.encode("utf-8"))
    return old != text


def main():
    out = ROOT / "models"
    out.mkdir(exist_ok=True)
    wanted = {slug(m) + ".html" for m in PAGES}
    for f in out.glob("*.html"):
        if f.name not in wanted:
            f.unlink()
    for m in PAGES:
        write(out / (slug(m) + ".html"), page(m))

    links = {m: "/models/" + slug(m) for m in PAGES}
    write(ROOT / "assets" / "js" / "model-pages.js",
          "// Written by bake-models.py: which models have a page of their own. Do not edit.\nexport const MODEL_PAGES = "
          + json.dumps(links, indent=2, ensure_ascii=False) + ";\n")

    for f in [ROOT / "index.html", ROOT / "method.html"] + sorted((ROOT / "harness").glob("*.html")):
        text = f.read_text(encoding="utf-8")
        new = with_menu(text)
        if MENU_START not in new:
            sys.exit("bake-models: no Harness Comparisons menu to put Models next to in " + f.name)
        write(f, new)

    path = ROOT / "sitemap.xml"
    text = re.sub(re.escape(MAP_START) + ".*?" + re.escape(MAP_END) + "\n", "", path.read_text(encoding="utf-8"), flags=re.S)
    entries = "".join("  <url>\n    <loc>{}/models/{}</loc>\n    <lastmod>{}</lastmod>\n  </url>\n".format(SITE, slug(m), newest(m)) for m in PAGES)
    if "</urlset>" not in text:
        sys.exit("bake-models: no </urlset> in sitemap.xml")
    write(path, text.replace("</urlset>", MAP_START + "\n" + entries + MAP_END + "\n</urlset>"))
    print("bake-models: {} pages: {}".format(len(PAGES), ", ".join(PAGES)))


if __name__ == "__main__":
    main()
