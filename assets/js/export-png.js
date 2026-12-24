/* PNG export.
   Follows the active theme: every colour is read from the live custom properties,
   so the exported card is the one on screen, and run colours go through the same
   runColor() the page uses.
   Everything is drawn with the canvas 2D API — no SVG rasterisation, no library, no
   service. Rasterising the live SVG would lose the web fonts (an <img>-loaded SVG
   cannot reach them), and the labels are placed by measured text width, so a silent
   font substitution would shift every label. Drawing directly keeps the export
   identical to the screen and lets the attribution block be part of the image. */

import {
  COLUMNS, GROUPS, TOTALS, BAR_SCALE_NOTE, NOTE_MARK, fmtCost, fmtWall, fmtInt,
  fmtDate, barRatio, barScales, effortSuffix, compareRuns, firstSentence,
  costSentence, segmentsText, runName, reportRunNotes, reportFootnotes,
} from './format.js?v=be65e559b7';
import { scatterLayout, resolveAxis } from './scatter.js?v=be65e559b7';
import { coverageLayout, coverageOrderNote, coverageSummaryNote, coverageColor } from './coverage.js?v=be65e559b7';
import { runColor, activeTheme } from './theme.js?v=be65e559b7';
import { nRuns } from './table.js?v=be65e559b7';

const SCALE = 2;
const PAD = 32;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function theme() {
  return {
    plate: cssVar('--plate') || '#f8f9fb',
    page: cssVar('--page') || '#eef0f3',
    panel: cssVar('--panel') || '#e3e6ea',
    hairline: cssVar('--hairline') || '#d6dae1',
    chipRing: cssVar('--chip-ring'),
    rule: cssVar('--rule') || '#c4cad3',
    ink: cssVar('--ink') || '#1c2026',
    ink2: cssVar('--ink-2') || '#3d444d',
    muted: cssVar('--muted') || '#6b727b',
    accent: cssVar('--accent') || '#3f6b8f',
    neutral: cssVar('--neutral') || '#aab1ba',
    bar: cssVar('--bar') || '#aab1ba',
  };
}

const SANS = 'Inter, system-ui, sans-serif';
const SERIF = '"EB Garamond", Georgia, serif';
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace';

function hatchPattern(ctx, color) {
  const tile = document.createElement('canvas');
  tile.width = 4; tile.height = 4;
  const t = tile.getContext('2d');
  t.strokeStyle = color;
  t.lineWidth = 1.2;
  t.beginPath();
  t.moveTo(-1, 5); t.lineTo(5, -1);
  t.moveTo(1, 7); t.lineTo(7, 1);
  t.moveTo(-3, 3); t.lineTo(3, -3);
  t.stroke();
  return ctx.createPattern(tile, 'repeat');
}

/** Text with a surface-coloured halo, so a label stays readable over a rule. */
function haloText(ctx, str, x, y, font, color, align, halo) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = halo;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** Shrink a label until it fits its column, rather than letting it collide. */
function fitFont(ctx, str, maxW, weight, start, floor) {
  let size = start;
  while (size > floor) {
    ctx.font = `${weight} ${size}px ${SANS}`;
    if (ctx.measureText(str).width <= maxW) break;
    size -= 0.5;
  }
  return `${weight} ${size}px ${SANS}`;
}

/** Shrink a mono line until it fits, before resorting to an ellipsis: the
    harness line is provenance, and half of it is worth less than all of it. */
function fitMono(ctx, str, maxW, start, floor) {
  let size = start;
  while (size > floor) {
    ctx.font = `${size}px ${MONO}`;
    if (ctx.measureText(str).width <= maxW) break;
    size -= 0.25;
  }
  return `${size}px ${MONO}`;
}

function text(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function line(ctx, x1, y1, x2, y2, color, w) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w || 1;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 0.5);
  ctx.lineTo(x2, y2 + 0.5);
  ctx.stroke();
}

function roundedRight(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

/** Wrap a sentence to a width. The canvas has no line breaking of its own, and a
    definition that runs off the edge of the card is worse than no card. */
function wrapText(ctx, str, font, maxW) {
  ctx.font = font;
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function truncate(ctx, str, font, maxW) {
  ctx.font = font;
  if (ctx.measureText(str).width <= maxW) return str;
  let s = str;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/* ------------------------------------------------------------------ header */

function drawHeader(ctx, T, w, title, subtitle, meta, siteUrl, runsLine) {
  const y0 = PAD + 14;
  let y = y0;
  ctx.save();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.16em';
  text(ctx, 'BUG HUNT BENCH', PAD, y, `600 12px ${SANS}`, T.ink);
  ctx.restore();
  text(ctx, `Updated ${meta.updatedLong}`, w - PAD, y, `12px ${SANS}`, T.muted, 'right');

  y += 40;
  text(ctx, title, PAD, y, `500 32px ${SERIF}`, T.ink);
  y += 22;
  text(ctx, subtitle, PAD, y, `13px ${SANS}`, T.ink2);
  if (runsLine) {
    y += 18;
    text(ctx, runsLine, PAD, y, `12px ${SANS}`, T.ink2);
  }
  y += 18;
  text(ctx, siteUrl, PAD, y, `12px ${SANS}`, T.muted);
  y += 14;
  line(ctx, PAD, y, w - PAD, y, T.rule);
  return y + 1;
}

function drawFooter(ctx, T, w, y, lines) {
  line(ctx, PAD, y, w - PAD, y, T.hairline);
  let yy = y + 18;
  lines.forEach((l) => {
    text(ctx, l, PAD, yy, `11.5px ${SANS}`, T.muted);
    yy += 15;
  });
  return yy;
}

/* ------------------------------------------------------------------- table */

function drawHarness(ctx, T, run, c, baseline, mark) {
  const x = c.x + 26;
  const name = runName(run) + mark;
  const nameFont = `600 14px ${SANS}`;
  text(ctx, name, x, baseline, nameFont, T.ink);
  let tagX = x + ctx.measureText(name).width + 6;
  // The same tags as the row on screen, the effort first (a report with several efforts has a row per harness and effort).
  const suffix = effortSuffix(run);
  const tags = [
    run.effort ? [`${String(run.effort).toUpperCase()}${suffix ? ` · ${suffix}` : ''}`, []] : null,
    run.native ? ['NATIVE', []] : null,
    run.authors_harness ? ['AUTHOR’S HARNESS', [2, 2]] : null,
  ].filter(Boolean);
  tags.forEach(([label, dash]) => {
    const font = `9.5px ${SANS}`;
    ctx.font = font;
    const width = ctx.measureText(label).width + 8;
    ctx.save();
    ctx.strokeStyle = T.neutral;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.roundRect(tagX, baseline - 12, width, 15, 2);
    ctx.stroke();
    ctx.restore();
    text(ctx, label, tagX + 4, baseline - 1, font, T.ink2);
    tagX += width + 4;
  });
  const detail = [run.harness_version, `n=${nRuns(run)}`].filter(Boolean).join(' · ');
  const detailFont = fitMono(ctx, detail, c.width - 34, 9.5, 7.5);
  text(ctx, detail, x, baseline + 14, detailFont, T.muted);
}

function drawTable(ctx, T, runs, state, w, report) {
  /* the same geometry as the screen: every bar scaled to the longest figure
     among the rows ON THIS CARD, so an exported selection reads like the
     selection it was exported from */
  const { fixedMax, extrasMax, wallMax, costMax } = barScales(runs);
  const { columns = COLUMNS, groups = GROUPS, scoreTotal = TOTALS.fixed, rowDetails } = report || {};
  const cols = columns.map((c) => ({ ...c }));
  const totalW = cols.reduce((s, c) => s + c.w, 0);
  const scale = (w - PAD * 2) / totalW;
  let x = PAD;
  cols.forEach((c) => { c.x = x; c.width = c.w * scale; x += c.width; });

  let y = ctx.__y;

  /* Group header. "Tracked, not scored" heads a single column now, so a label
     can be wider than the group it describes - it wraps inside its own width
     rather than running over the neighbour it does not describe. */
  y += 34;
  groups.forEach((g) => {
    const groupCols = cols.filter((c) => c.group === g.id);
    if (!groupCols.length || !g.label) return;
    const gx = groupCols[0].x;
    const gw = groupCols.reduce((sum, c) => sum + c.width, 0) - 12;
    const font = `600 10px ${SANS}`;
    const lines = wrapText(ctx, g.label.toUpperCase(), font, gw).slice(0, 2);
    lines.forEach((l, i) => {
      text(ctx, l, gx + 8, y - (lines.length - 1 - i) * 11, font, g.id === 'score' ? T.ink : T.muted);
    });
  });
  y += 8;
  line(ctx, PAD, y, w - PAD, y, T.hairline);

  // column header
  y += 20;
  cols.forEach((c) => {
    const active = state.sort === c.key;
    const label = c.label + (c.unit ? ` ${c.unit}` : '');
    const mark = active ? (state.dir === 'asc' ? ' ▲' : ' ▼') : '';
    const right = c.align === 'left' ? null : 'right';
    const tx = c.align === 'left' ? c.x + 8 : c.x + c.width - 8;
    const str = (label + mark).toUpperCase();
    const font = fitFont(ctx, str, c.width - 14, 600, 10, 7);
    text(ctx, str, tx, y, font, active ? T.ink : T.muted, right);
  });
  y += 9;
  line(ctx, PAD, y, w - PAD, y, T.ink, 2);
  ctx.__groupRules = cols.filter((c, i) => i > 0 && c.group !== cols[i - 1].group).map((c) => c.x);
  const rulesTop = y;

  const hatch = hatchPattern(ctx, T.muted);

  /* the on-screen geometry, in canvas terms: bar from the left edge of the
     column, value printed at its end, the value's width reserved out of the
     track so a full-length bar cannot push its own number off the column */
  const trackWidth = (c, reserve) => Math.max(10, c.width - 8 - reserve);
  const drawBar = (c, top, ratio, height, fill, reserve) => {
    const trackW = trackWidth(c, reserve);
    if (ratio === null || ratio === 0) return c.x + 4;
    const bw = Math.max(1.5, ratio * trackW);
    ctx.fillStyle = fill;
    roundedRight(ctx, c.x + 4, top, bw, height, 4);
    return c.x + 4 + bw;
  };
  /* The reserve is MEASURED from the widest label on this card, with the old constant as a floor. A fixed
     58px fit "45 /105" and not "51.3 /105", so once means carried a decimal, the longest bar on a card
     pushed its own label over the column rule (and "65.3" out of Unplanted into Wall clock). */
  const widest = (strs, font) => {
    ctx.font = font;
    return Math.max(0, ...strs.map((s) => ctx.measureText(s).width));
  };
  const has = (v) => v !== null && v !== undefined;
  const markFor = (run, key) => rowDetails?.get(run).marks.has(key) ? ` ${NOTE_MARK}` : '';
  const wallValue = report ? fmtInt : fmtWall;
  const wallUnit = (r) => 'min' + markFor(r, 'wall_min');
  const costValue = (r) => (report && r.cost_estimated ? '≈' : '') + fmtCost(r.cost_usd, r.cost_decimals) + markFor(r, 'cost_usd');
  const denominator = `/${scoreTotal}`;
  const reserve = {
    fixed: Math.max(report ? 78 : 58, 12 + widest(runs.map((r) => fmtInt(r.fixed)), `600 15px ${SANS}`)
      + widest([denominator], `11px ${SANS}`) + 8),
    extras: Math.max(28, 10 + widest(runs.map((r) => fmtInt(r.extras)), `12px ${SANS}`) + 8),
    wall: Math.max(62, 13 + widest(runs.filter((r) => has(r.wall_min)).map((r) => wallValue(r.wall_min)),
      `12.5px ${SANS}`) + widest(report ? runs.map(wallUnit) : ['min'], `10px ${SANS}`) + 8),
    cost: Math.max(56, 10 + widest(runs.map(costValue), `12.5px ${SANS}`) + 8),
  };
  const denWidth = report ? widest([denominator], `11px ${SANS}`) : 0;
  const sampleRadius = report ? parseFloat(cssVar('--sample-size')) / 2 : 0;
  const sampleStep = report ? parseFloat(cssVar('--sample-step')) : 0;
  const sorted = rowDetails ? [...rowDetails.keys()] : runs.slice().sort((a, b) => compareRuns(a, b, state.sort, state.dir));

  sorted.forEach((run) => {
    const top = y;
    const details = rowDetails?.get(run);
    y += details?.height ?? 50;
    const baseline = top + 19;

    cols.forEach((c) => {
      const rightX = c.x + c.width - 8;
      if (c.key === 'model') {
        ctx.fillStyle = runColor(run.color);
        ctx.fillRect(c.x + 8, top + 12, 11, 11);
        if (report) {
          drawHarness(ctx, T, run, c, baseline, markFor(run, c.key));
          return;
        }
        /* name and badge on one line, vendor · harness under it — the screen's
           two lines, and nothing else: what the tier means is in the footer */
        const suffix = effortSuffix(run);
        const badge = `${String(run.effort || '').toUpperCase()}${suffix ? ` · ${suffix}` : ''}`;
        ctx.font = `600 14px ${SANS}`;
        const nameW = Math.min(ctx.measureText(run.model).width, c.width - 40 - ctx.measureText(badge).width);
        const name = truncate(ctx, run.model, `600 14px ${SANS}`, nameW);
        text(ctx, name, c.x + 26, baseline, `600 14px ${SANS}`, run.superseded ? T.muted : T.ink);
        ctx.font = `600 14px ${SANS}`;
        text(ctx, badge, c.x + 32 + ctx.measureText(name).width, baseline - 1, `600 9px ${SANS}`, T.ink2);
        const n = Number.isFinite(run.n_runs) && run.n_runs > 0 ? run.n_runs : 1;
        const metaStr = [run.vendor, run.harness, n > 1 ? `n=${n}` : null]
          .filter(Boolean).join(' · ') + (run.superseded ? ' · superseded' : '');
        const metaFont = fitMono(ctx, metaStr, c.width - 32, 9.5, 7.5);
        text(ctx, truncate(ctx, metaStr, metaFont, c.width - 32), c.x + 26, baseline + 14, metaFont, T.muted);
      } else if (c.key === 'fixed') {
        const color = runColor(run.color);
        const end = drawBar(c, top + 11, barRatio(run.fixed, report ? scoreTotal : fixedMax), 18,
          color, reserve.fixed);
        if (report) {
          ctx.fillStyle = color;
          ctx.strokeStyle = T.plate;
          ctx.lineWidth = 1;
          run.samples.forEach((sample, i) => {
            const sx = c.x + 4 + barRatio(sample.fixed, scoreTotal) * trackWidth(c, reserve.fixed);
            ctx.beginPath();
            ctx.arc(sx, top + 7 + i * sampleStep, sampleRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
          text(ctx, fmtInt(run.fixed), rightX - denWidth - 2, baseline + 4, `600 15px ${SANS}`, T.ink, 'right');
          text(ctx, denominator, rightX, baseline + 4, `11px ${SANS}`, T.neutral, 'right');
          return;
        }
        ctx.font = `600 15px ${SANS}`;
        const nw = ctx.measureText(fmtInt(run.fixed)).width;
        text(ctx, fmtInt(run.fixed), end + 10, baseline + 4, `600 15px ${SANS}`, T.ink);
        text(ctx, denominator, end + 12 + nw, baseline + 4, `11px ${SANS}`, T.neutral);
      } else if (c.key === 'extras') {
        const end = drawBar(c, top + 16, barRatio(run.extras, extrasMax), 9, hatch, reserve.extras);
        text(ctx, fmtInt(run.extras), end + 10, baseline + 2, `12px ${SANS}`, T.muted);
      } else if (c.key === 'wall_min') {
        const end = drawBar(c, top + 14, barRatio(run.wall_min, wallMax), 13, T.bar, reserve.wall);
        ctx.font = `12.5px ${SANS}`;
        const vw = ctx.measureText(wallValue(run.wall_min)).width;
        text(ctx, wallValue(run.wall_min), end + 10, baseline + 2, `12.5px ${SANS}`, T.ink2);
        if (run.wall_min !== null && run.wall_min !== undefined) {
          text(ctx, wallUnit(run), end + 13 + vw, baseline + 2, `10px ${SANS}`, T.neutral);
        } else if (markFor(run, c.key)) {
          text(ctx, NOTE_MARK, end + 13 + vw, baseline + 2, `10px ${SANS}`, T.neutral);
        }
      } else if (c.key === 'cost_usd') {
        // the figure only; which of these are bills and which are estimates is
        // one generated sentence in the footer, as it is in the key on the page
        const end = drawBar(c, top + 13, barRatio(run.cost_usd, costMax), 13, T.bar, reserve.cost);
        text(ctx, costValue(run), end + 10, baseline + 2, `12.5px ${SANS}`, T.ink2);
      } else {
        const v = run[c.key];
        text(ctx, fmtInt(v), rightX, baseline, `12px ${SANS}`, v === 0 ? T.neutral : T.ink2, 'right');
      }
    });

    line(ctx, PAD, y - 1, w - PAD, y - 1, T.hairline);
  });

  ctx.strokeStyle = T.hairline;
  ctx.lineWidth = 1;
  ctx.__groupRules.forEach((gx) => {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, rulesTop - 54);
    ctx.lineTo(gx + 0.5, y - 1);
    ctx.stroke();
  });

  ctx.__y = y;
  return sorted;
}

/* ----------------------------------------------------------------- scatter */

function drawScatter(ctx, T, runs, allRuns, w, axis, defLines, reportLayout) {
  const A = resolveAxis(axis);
  const top = ctx.__y + 20;
  const plotW = w - PAD * 2;
  const height = Math.round(plotW * 0.5);
  const L = reportLayout || scatterLayout(runs, allRuns, plotW, height, A);
  ctx.save();
  ctx.translate(PAD, top);

  L.yTicks.forEach((t) => {
    line(ctx, L.m.left, t.y, L.m.left + L.plotW, t.y, T.hairline);
    text(ctx, String(t.v), L.m.left - 8, t.y + 4, `10.5px ${SANS}`, T.muted, 'right');
  });
  L.xTicks.forEach((t) => {
    line(ctx, t.x, L.m.top, t.x, L.m.top + L.plotH, T.hairline);
    text(ctx, t.label, t.x, L.m.top + L.plotH + 18, `10.5px ${SANS}`, T.muted, 'center');
  });
  line(ctx, L.m.left, L.baseY, L.m.left + L.plotW, L.baseY, T.rule);
  ctx.strokeStyle = T.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L.m.left + 0.5, L.m.top);
  ctx.lineTo(L.m.left + 0.5, L.baseY);
  ctx.stroke();

  if (L.ceilingY !== null) {
    line(ctx, L.m.left, L.ceilingY, L.m.left + L.plotW, L.ceilingY, T.rule);
    text(ctx, '105 — every planted bug', L.m.left + L.plotW, L.ceilingY - 7, `10.5px ${SANS}`, T.muted, 'right');
  }
  if (!reportLayout) text(ctx, A.corner.toUpperCase(), L.m.left + 8, L.m.top + 16, `10px ${SANS}`, T.muted);

  text(ctx, A.exportTitle, L.m.left, height - 12, `600 10px ${SANS}`, T.ink2);
  ctx.save();
  ctx.translate(12, L.m.top + L.plotH / 2);
  ctx.rotate(-Math.PI / 2);
  const scoreTitle = reportLayout ? `${A.scoreLabel}, of ${A.scoreTotal}`.toUpperCase() : 'PLANTED BUGS FIXED, OUT OF 105';
  text(ctx, scoreTitle, 0, 0, `600 10px ${SANS}`, T.ink2, 'center');
  ctx.restore();

  L.familyLines.forEach((f) => {
    ctx.strokeStyle = f.color;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(f.dash ? f.dash.split(' ').map(Number) : []);   // one line per model AND harness (scatterLayout)
    ctx.beginPath();
    ctx.moveTo(f.points[0].cx, f.points[0].cy);
    for (let i = 1; i < f.points.length; i += 1) ctx.lineTo(f.points[i].cx, f.points[i].cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  });
  // Pareto frontier removed 2026-08-27 (Pawel) - kept in scatterLayout for a later rethink.

  if (reportLayout) {
    ctx.lineWidth = 1;
    L.points.forEach((p) => {
      ctx.strokeStyle = p.color;
      ctx.stroke(new Path2D(p.range.score));
      if (p.range.measure) ctx.stroke(new Path2D(p.range.measure));
      if (p.labelPos?.leader) line(ctx, p.cx, p.cy, p.labelPos.x, p.labelPos.y - 3, T.muted);
    });
  }

  L.points.forEach((p) => {
    ctx.fillStyle = T.plate;
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = reportLayout ? T.chipRing : T.hairline;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, 5, 0, Math.PI * 2);
    ctx.fill();
    // the same broken ring the page draws: this figure carries a note of its own
    if (p.flagged) {
      ctx.save();
      ctx.strokeStyle = T.muted;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2.5]);
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  });
  L.points.forEach((p) => {
    if (!p.labelPos) return;
    haloText(ctx, p.label, p.labelPos.x, p.labelPos.y, `10.5px ${SANS}`,
      T.ink2, p.labelPos.anchor === 'middle' ? 'center' : p.labelPos.anchor, T.plate);
  });

  ctx.restore();
  ctx.__y = top + height + 8;

  /* What the measure IS, drawn with the plot rather than left to the footer: an
     exported card travels on its own, and a reader who meets it there has no
     page to read it against. */
  if (defLines && defLines.length) {
    let dy = ctx.__y + 14;
    const ruleY = dy - (reportLayout ? 16 : 10);
    line(ctx, PAD, ruleY, w - PAD, ruleY, T.hairline);
    defLines.forEach((l) => {
      text(ctx, l, PAD, dy, `11.5px ${SANS}`, T.ink2);
      dy += 15;
    });
    ctx.__y = dy - 4;
  }

  if (reportLayout) return L;

  // legend — identity is never colour alone
  const cols = 3;
  const colW = (w - PAD * 2) / cols;
  let ly = ctx.__y + 16;
  L.points.slice().sort((a, b) => b.score - a.score).forEach((p, i) => {
    const cx = PAD + (i % cols) * colW;
    const cy = ly + Math.floor(i / cols) * 17;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cx + 5, cy - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, truncate(ctx, `${p.run.model}${p.run.effort ? ` · ${p.run.effort}` : ''} — ${p.run.fixed}${p.flagged ? ` ${NOTE_MARK}` : ''}`, `11.5px ${SANS}`, colW - 26),
      cx + 15, cy, `11.5px ${SANS}`, T.ink2);
  });
  ly += Math.ceil(L.points.length / cols) * 17;
  ctx.__y = ly + 8;
  return L;
}

/* ----------------------------------------------------------------- coverage

   Same rows, same column order, same colours as the on-screen view — both
   read them from the one pure coverageLayout(runs, meta, pivotSlug), which
   knows nothing about pixels. Only the geometry below (gaps, row heights) is
   canvas-only, the way drawTable's rowH and drawScatter's plot size are; the
   DOM version gets its geometry from CSS flexbox instead. The constants are
   shared with the body-height estimate in exportView() so the two cannot
   drift apart — that now includes the zone-label row, present only when a
   pivot is active. */

const COV_GAP = 2;
const COV_DIVIDER_W = 10;   // a 2px line plus 4px margin either side — matches .coverage__divider
const COV_COLKEY_H = 6;
const COV_LABEL_H = 20;
const COV_TICK_H = 15;
const COV_ROW_GAP = 12;
const COV_TOP_GAP = 20;
const COV_AFTER_KEY_GAP = 14;
const COV_ZONELABEL_H = 14;
const COV_ZONELABEL_GAP = 6;

/** The non-empty zones' [x0, x1) spans across the plot width, left to right
    in the order coverageLayout() already put them in. Shared by the zone
    labels, the repo strip and every run's tick line, so a divider always
    lands in the same place whichever of those is drawing — the canvas
    equivalent of the DOM's shared `.coverage__zoned` row. */
function coverageZoneSpans(zones, cellW, gap, dividerW) {
  const shown = zones.filter((z) => z.bugs.length);
  let x = 0;
  return shown.map((z, i) => {
    if (i > 0) x += dividerW;
    const width = z.bugs.length * cellW + (z.bugs.length - 1) * gap;
    const span = { zone: z, x0: x, x1: x + width };
    x += width;
    return span;
  });
}

function drawCoverage(ctx, T, L, w) {
  const left = PAD;
  const plotW = w - PAD * 2;
  let y = ctx.__y + COV_TOP_GAP;

  const n = L.bugCount;
  const numGroups = L.zones.filter((z) => z.bugs.length).length;
  const dividerW = numGroups > 1 ? COV_DIVIDER_W : 0;
  const cellW = Math.max(0.5, (plotW - (numGroups - 1) * dividerW - (n - numGroups) * COV_GAP) / n);
  const spans = coverageZoneSpans(L.zones, cellW, COV_GAP, dividerW);

  // zone labels — plain words, not A/B/C/D, drawn only while a pivot is active
  if (L.pivot) {
    spans.forEach((s) => {
      if (!s.zone.label) return;
      const cx = left + (s.x0 + s.x1) / 2;
      const font = `600 9.5px ${SANS}`;
      const str = truncate(ctx, s.zone.label.toUpperCase(), font, Math.max(16, s.x1 - s.x0));
      text(ctx, str, cx, y + COV_ZONELABEL_H - 4, font, T.muted, 'center');
    });
    y += COV_ZONELABEL_H + COV_ZONELABEL_GAP;
  }

  // NO REPO STRIP — the card draws what the page draws, and the page dropped it: which
  // repo a column belongs to is not a question this view answers. The zone dividers below
  // still separate the pivot's zones; only the repo marking is gone.
  for (let i = 1; i < spans.length; i += 1) {
    const dx = left + (spans[i - 1].x1 + spans[i].x0) / 2;
    line(ctx, dx, y, dx, y + COV_COLKEY_H, T.ink2, 2);
  }
  y += COV_COLKEY_H + COV_AFTER_KEY_GAP;

  L.rows.forEach(({ run, hasData, ticks }) => {
    // label line: swatch, model + badge, fixed count at the right edge
    ctx.fillStyle = coverageColor(run);
    ctx.fillRect(left, y + 1, 10, 10);
    const suffix = effortSuffix(run);
    const badge = `${String(run.effort || '').toUpperCase()}${suffix ? ` · ${suffix}` : ''}`;
    const isPivot = Boolean(L.pivot && L.pivot.slug === run.slug);
    const chipFont = `600 8px ${SANS}`;
    ctx.font = chipFont;
    const chipW = isPivot ? ctx.measureText('SORTED BY').width + 8 : 0;
    // A mean row says so on the card, in the same one line the page uses: how many runs it is a
    // mean OF, how many distinct bugs it ever fixed, and how many it fixed in EVERY run. The
    // exported card used to show only the mean score, so it published a number with no hint that
    // it was an average at all - and the gap between "ever" and "always" is the reason an n>1 row
    // exists. It is drawn right-aligned against the count, where the page puts it.
    // n=1 rows get none of it and read exactly as before.
    const rel = L.reliability.get(run.slug) || null;
    const relStr = rel ? `n=${rel.runs} · ${rel.ever} ever · ${rel.always} always` : '';
    const relFont = `11px ${SANS}`;
    ctx.font = relFont;
    const relW = relStr ? ctx.measureText(relStr).width + 10 : 0;
    const countStr = `${fmtInt(run.fixed)}/${L.bugCount}${rel ? ' avg' : ''}`;
    ctx.font = `12px ${SANS}`;
    const countW = ctx.measureText(countStr).width;
    const nameMaxW = Math.max(40, plotW - 26 - countW - relW - chipW - 16);
    ctx.font = `600 13px ${SANS}`;
    const name = truncate(ctx, L.report ? runName(run) : run.model, `600 13px ${SANS}`, nameMaxW);
    text(ctx, name, left + 18, y + 10, `600 13px ${SANS}`, run.superseded ? T.muted : T.ink);
    const nameW = ctx.measureText(name).width;
    if (!L.report) text(ctx, badge, left + 18 + nameW + 6, y + 9, `600 9px ${SANS}`, T.ink2);
    if (isPivot) {
      ctx.font = `600 9px ${SANS}`;
      const badgeW = ctx.measureText(badge).width;
      text(ctx, 'SORTED BY', left + 18 + nameW + 6 + badgeW + 8, y + 9, chipFont, T.accent);
    }
    // Right edge, reading inward: the count, then the reliability line. The page lays them out
    // the same way (.coverage__count takes margin-left:auto and .coverage__rel is the element
    // immediately before it), and the card is not allowed to put the same words somewhere else.
    text(ctx, countStr, left + plotW, y + 10, `12px ${SANS}`, T.muted, 'right');
    if (relStr) text(ctx, relStr, left + plotW - countW - 10, y + 10, relFont, T.muted, 'right');
    y += COV_LABEL_H;

    // tick line: one tick per bug, in the shared column order, zoned the
    // same way the repo strip and the label row above it are
    if (hasData) {
      const tickByIdx = new Map(ticks.map((t) => [t.bugIdx, t]));
      spans.forEach((s) => {
        let x = left + s.x0;
        s.zone.bugs.forEach((bugIdx) => {
          const t = tickByIdx.get(bugIdx);
          if (t.hit) {
            // A mean-of-N row shades its ticks by the FRACTION of its runs that fixed that bug -
            // 1 of 3 draws at 33% alpha. Same rule as the on-screen view (coverage.js): alpha is the
            // rate with no floor, never a size change, and the outline stays the vendor colour so
            // a partial tick cannot be mistaken for the neutral miss ring.
            ctx.save();
            ctx.globalAlpha = t.strength < 1 ? t.strength : 1;
            ctx.fillStyle = coverageColor(run);
            ctx.fillRect(x, y, cellW, COV_TICK_H);
            ctx.restore();
            if (t.strength < 1) {
              ctx.strokeStyle = coverageColor(run);
              ctx.lineWidth = 1;
              ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0.5, cellW - 1), COV_TICK_H - 1);
            }
          } else {
            ctx.strokeStyle = T.rule;
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0.5, cellW - 1), COV_TICK_H - 1);
          }
          x += cellW + COV_GAP;
        });
      });
      for (let i = 1; i < spans.length; i += 1) {
        const dx = left + (spans[i - 1].x1 + spans[i].x0) / 2;
        line(ctx, dx, y, dx, y + COV_TICK_H, T.ink2, 2);
      }
    } else {
      text(ctx, 'No per-bug data available for this run.', left, y + COV_TICK_H - 4, `italic 11.5px ${SANS}`, T.muted);
    }
    y += COV_TICK_H + COV_ROW_GAP;
  });

  ctx.__y = y - COV_ROW_GAP;
  return L;
}

/** The runs on the card that the map cannot place: no figure at all, or a zero on a log axis. */
function unplottedNote(runs, axis) {
  const v = (r) => r[axis.key];
  const what = { cost: 'cost', time: 'wall-clock', turns: 'turn' }[axis.id] || axis.id;
  const missing = runs.filter((r) => v(r) === null || v(r) === undefined);
  const zero = axis.scale === 'log' ? runs.filter((r) => v(r) === 0) : [];
  if (!missing.length && !zero.length) return null;
  const name = (r) => axis.scoreTotal !== undefined ? runName(r) : `${r.model}${r.effort ? ` · ${r.effort}` : ''}`;
  const parts = [];
  if (missing.length) parts.push(`${missing.map(name).join(', ')} (no ${what} figure)`);
  if (zero.length) parts.push(`${zero.map(name).join(', ')} (zero, which a logarithmic axis cannot place)`);
  const n = missing.length + zero.length;
  return `Not plotted: ${parts.join('; ')}. ${n === 1 ? 'It is' : 'They are'} in the leaderboard.`;
}

/* -------------------------------------------------------------------- main */

export async function exportView({
  view, axis, runs, allRuns, state, meta, glossary, caveat, siteUrl, presetName, report,
}) {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const T = theme();
  const isChart = Boolean(axis);
  const isCoverage = view === 'coverage';
  // computed once, used for the body-height estimate below and passed straight
  // into drawCoverage — the same rows, order, zones and counts either way,
  // pivot included, so the exported card never disagrees with the screen it
  // was exported from
  const covL = isCoverage ? coverageLayout(runs, meta, state.pivot) : null;

  const w = isChart ? 1100 : 1240;
  const plotW = w - PAD * 2;
  const sortCol = (report?.columns || COLUMNS).find((c) => c.key === state.sort);
  const sortLabel = `${sortCol ? sortCol.label : state.sort} ${state.dir === 'asc' ? 'ascending' : 'descending'}`;
  const reportChart = report && isChart ? scatterLayout(runs, allRuns, plotW, Math.round(plotW * 0.5), axis) : null;
  const tableNotes = report && !isChart && !isCoverage
    ? new Map(runs.slice().sort((a, b) => compareRuns(a, b, state.sort, state.dir)).map((r) => [r, reportRunNotes(r)]))
    : null;
  const harnessNotes = reportFootnotes(reportChart
    ? reportChart.points.map(({ run, notes }) => [run, notes])
    : tableNotes || []);

  /* The definition line, and — only when there are any on this card — how many of
     the runs shown carry a note on their own figure. Measured before the canvas
     is sized, because wrapping decides how tall the card has to be. */
  const measure = document.createElement('canvas').getContext('2d');
  let defLines = [];
  if (reportChart) {
    defLines = wrapText(measure, report.chartCaption(reportChart), `11.5px ${SANS}`, plotW);
  } else if (isChart && caveat) {
    const flagged = axis.flag ? runs.filter((r) => r[axis.flag]).length : 0;
    const defText = firstSentence(caveat)
      + (flagged ? ` ${NOTE_MARK} ${flagged} of the ${runs.length} runs shown carry a note on how that figure was taken.` : '');
    defLines = wrapText(measure, defText, `11.5px ${SANS}`, w - PAD * 2);
  }

  /* The card travels on its own, so every sentence the page keeps in the key
     under the table has to be on it: how the bars are scaled, and which of these
     dollar figures are bills. The cost sentence is generated from the runs on
     THIS card, exactly as the key generates it from the runs on screen. */
  // coverage has no cost sentence of its own — the caption there is the order
  // note and the summary counts, added to the footer lines below instead
  const costLine = !report && (isChart ? axis.id === 'cost' : !isCoverage)
    ? segmentsText(costSentence(runs, glossary))
    : '';
  const skippedReportRuns = reportChart && (axis.describeSkipped
    ? axis.describeSkipped(reportChart)
    : unplottedNote(runs, reportChart.axis));
  const viewNotes = report ? [
    !isChart && !isCoverage ? `Sorted by ${sortLabel}.` : null,
    skippedReportRuns,
    ...report.notes,
    ...harnessNotes,
  ] : [
    isChart
      ? `${runs.length} of ${allRuns.length} runs shown — ${presetName}. ${resolveAxis(axis).noun} on a ${resolveAxis(axis).scale === 'log' ? 'logarithmic' : 'linear'} axis; the score axis stops above the board's best run, which is out of 105.`
      : isCoverage
        ? `${runs.length} of ${allRuns.length} runs shown — ${presetName}.`
        : `${runs.length} of ${allRuns.length} runs shown — ${presetName}. Sorted by ${sortLabel}.`,
    // a run with no figure on this map's measure is not drawn - the card says so, as the page does
    isChart ? unplottedNote(runs, axis) : null,
    'Score = planted bugs fixed, verified blind against a withheld answer key. Unplanted defects are real, but they are counted separately and never added to the score.',
    // the same sentence the page carries, because an exported PNG travels alone
    isChart || isCoverage ? null : BAR_SCALE_NOTE,
  ];
  const footerLines = [
    ...viewNotes,
    costLine || null,
    isCoverage ? coverageOrderNote(covL) : null,
    isCoverage ? coverageSummaryNote(covL) : null,
    siteUrl,
  ].filter(Boolean)
    // the canvas has no line breaking: wrap here or a long sentence runs off the card
    .flatMap((l) => wrapText(measure, l, `11.5px ${SANS}`, w - PAD * 2));

  const headH = report ? 168 : 150;
  let reportTable;
  let bodyH;
  if (isChart) {
    bodyH = 20 + Math.round(plotW * 0.5) + 8
      + (defLines.length ? 14 + defLines.length * 15 - 4 : 0)
      + (reportChart ? 20 : 16 + Math.ceil(runs.length / 3) * 17 + 16);
  } else if (isCoverage) {
    // the same rhythm drawCoverage() draws in, so the canvas is never too
    // short (clipped) or too tall (a band of empty plate before the footer) —
    // including the zone-label row, which only exists while a pivot does
    bodyH = COV_TOP_GAP + (covL.pivot ? COV_ZONELABEL_H + COV_ZONELABEL_GAP : 0)
      + COV_COLKEY_H + COV_AFTER_KEY_GAP
      + covL.rows.length * (COV_LABEL_H + COV_TICK_H + COV_ROW_GAP);
  } else {
    let rowsHeight = runs.length * 50;
    if (report) {
      const { columns, groups } = report;
      const step = parseFloat(cssVar('--sample-step'));
      const size = parseFloat(cssVar('--sample-size'));
      const keys = new Set(columns.map((c) => c.key));
      const rowDetails = new Map([...tableNotes].map(([run, notes]) => {
        const marks = new Set(notes.map(({ column }) => keys.has(column) ? column : 'model'));
        const height = Math.max(50, 15 + step * (run.samples.length - 1) + size);
        return [run, { marks, height }];
      }));
      rowsHeight = [...rowDetails.values()].reduce((sum, { height }) => sum + height, 0);
      reportTable = { columns, groups, scoreTotal: meta.score_total, rowDetails };
    }
    bodyH = 34 + 8 + 20 + 9 + rowsHeight + 20;
  }
  const footH = 18 + footerLines.length * 15 + 14;
  const h = headH + bodyH + footH;

  const canvas = document.createElement('canvas');
  canvas.width = w * SCALE;
  canvas.height = h * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

  ctx.fillStyle = T.plate;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = T.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  const title = report ? report.title : isChart ? axis.chartTitle : isCoverage ? 'Coverage' : 'Leaderboard';
  const subtitle = report ? `Harness Comparisons · ${report.viewName}` : isCoverage
    ? 'Which of the 105 planted bugs each run fixed, and where models overlap.'
    : 'Planted bugs only — unplanted fixes are never added to the score.';
  const runsLine = report
    ? meta.configuration_count
      ? `${meta.configuration_count} configurations · ${meta.runs_label}`
      : `${meta.harness_count} harnesses × ${meta.runs_label || `${meta.runs_per_harness} runs each`}`
    : null;
  ctx.__y = drawHeader(ctx, T, w, title, subtitle, { updatedLong: fmtDate(meta.updated) }, siteUrl, runsLine);

  if (isChart) drawScatter(ctx, T, runs, allRuns, w, axis, defLines, reportChart);
  else if (isCoverage) drawCoverage(ctx, T, covL, w);
  else drawTable(ctx, T, runs, state, w, reportTable);

  drawFooter(ctx, T, w, Math.max(ctx.__y + 10, h - footH), footerLines);

  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // the view and the theme are both baked into the file name, so two exports never collide
  const fileRoot = report ? meta.slug : 'bug-hunt-bench';
  a.download = `${fileRoot}-${isChart ? axis.slug : isCoverage ? 'coverage' : 'leaderboard'}-${activeTheme()}-${meta.updated}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { width: canvas.width, height: canvas.height, blob };
}
