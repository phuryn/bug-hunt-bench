/* The three maps: score against cost, against wall clock, and against turns.
   One layout function, one renderer, three axis specs — the only thing that differs
   between them is the x measure, its scale and the sentence under the plot.
   Layout is computed in a pure function so the on-screen SVG and the PNG export
   cannot drift apart.

   EVERY MAP HAS A LOG / LINEAR SWITCH (2026-09-29), and every map opens on log.
   The old split - cost and turns logarithmic, wall clock linear - rested on a
   sentence that said minutes spanned "under sevenfold". They did, until Sonnet 5.5
   at max took four hours: the board then spanned 68-fold and the linear time map
   pushed most runs into its left fifth. Log is the default because on all three
   measures the board spans well over an order of magnitude; linear stays one click
   away, because it is the honest picture of distance - equal steps are equal
   dollars, minutes or turns. The sentence under each map is COMPUTED from the board
   (scaleSentence), never typed, so it cannot go stale the way that one did. */

import {
  pointLabels, fmtCost, fmtWall, fmtTurns, fmtDate, COST_KIND_LABEL, NOTE_MARK, svgEl, el, measureText, EFFORT_RANK,
  reportRunNotes,
  harnessShort, runName, sampleCost,
} from './format.js?v=11e9967a90';
import { runColor } from './theme.js?v=11e9967a90';

const LABEL_FONT = '10.5px Inter, system-ui, sans-serif';
const LOG_TICKS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const TURN_TICKS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
const MINUTE_TICKS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const CEILING = 105;

export const SCALES = ['log', 'linear'];

/* The x measures. `flag` names the field that marks a value as carrying its own
   note on how it was taken; a flagged point is drawn differently and says why.
   A spec here carries no scale: scaledAxis() adds one, with the titles that name it. */
export const AXES = {
  cost: {
    id: 'cost',
    key: 'cost_usd',
    defaultScale: 'log',
    name: 'Run cost, USD',
    nameCompact: 'Cost, USD',
    noun: 'Cost',
    unit: 'dollars',
    better: 'cheaper to the left',
    logTicks: LOG_TICKS,
    tickLabel: (t) => (t === 0 ? '$0' : t < 1 ? `$${t.toFixed(2).replace(/0$/, '')}` : `$${t}`),
    corner: 'cheap and strong',
    chartTitle: 'Score against cost',
    slug: 'score-vs-cost',
    fmt: fmtCost,
    flag: null,
  },
  time: {
    id: 'time',
    key: 'wall_min',
    defaultScale: 'log',
    name: 'Wall clock, minutes',
    nameCompact: 'Wall clock, min',
    noun: 'Wall clock',
    unit: 'minutes',
    better: 'faster to the left',
    logTicks: MINUTE_TICKS,
    tickLabel: (t) => String(t),
    corner: 'fast and strong',
    chartTitle: 'Score against wall clock',
    slug: 'score-vs-time',
    fmt: (v) => `${fmtWall(v)} min`,
    // No per-point flag (2026-10-08): every run shares a working machine with other agents, so marking
    // the few that recorded a peer singled them out unfairly. The detail stays in the GitHub receipts.
    flag: null,
  },
  turns: {
    id: 'turns',
    key: 'turns',
    defaultScale: 'log',
    name: 'Turns',
    nameCompact: 'Turns',
    noun: 'Turns',
    plural: true,
    unit: 'turns',
    better: 'fewer to the left',
    logTicks: TURN_TICKS,
    tickLabel: (t) => fmtTurns(t),
    corner: 'lean and strong',
    chartTitle: 'Score against turns',
    slug: 'score-vs-turns',
    fmt: (v) => `${fmtTurns(v)} turns`,
    flag: null,
  },
};

/** An axis spec with a scale applied. On screen the axis title does NOT name the
    scale - the switch sitting on the same line does, and a title that repeated it
    read as if the direction ("fewer to the left") should have changed with it
    (Pawel, 2026-09-29: "Why both scales say 'fewer to the left'?"). Direction is the
    same on both scales. The exported card has no switch, so its title names the
    scale. A non-default scale gets its own export file name. */
export function scaledAxis(axis, scale) {
  const s = SCALES.includes(scale) ? scale : axis.defaultScale;
  return {
    ...axis,
    scale: s,
    title: `${axis.name} — ${axis.better}`,
    titleCompact: axis.nameCompact,
    exportTitle: `${axis.name} — ${s === 'log' ? 'logarithmic' : 'linear'}, ${axis.better}`.toUpperCase(),
    slug: s === axis.defaultScale ? axis.slug : `${axis.slug}-${s}`,
  };
}

/** Accepts a scaled axis, a bare spec (gets its default scale) or nothing (cost). */
export function resolveAxis(axis) {
  const a = axis || AXES.cost;
  return a.scale ? a : scaledAxis(a);
}

/** The sentence under a map: which scale it is on, and how wide the board is on
    that measure - read from the board every time, so it cannot go stale. */
export function scaleSentence(axis, allRuns) {
  const A = resolveAxis(axis);
  const vals = allRuns.map((r) => r[A.key]).filter((v) => v !== null && v !== undefined);
  const pos = vals.filter((v) => v > 0);
  if (pos.length < 2) return '';
  const lo = Math.min(...pos);
  const hi = Math.max(...pos);
  const zeros = vals.length - pos.length;
  const fold = Math.round(hi / lo).toLocaleString('en-US');
  const [it, runs] = A.plural ? ['they', 'run'] : ['it', 'runs'];
  const span = `across the board ${it} ${runs} from ${A.fmt(lo)} to ${A.fmt(hi)}`
    + `${zeros ? ` (not counting ${zeros === 1 ? 'one run' : `${zeros} runs`} at zero)` : ''}, a ${fold}-fold spread`;
  const is = A.plural ? 'are' : 'is';
  return A.scale === 'log'
    ? `${A.noun} ${is} on a logarithmic axis: ${span}, and on a linear axis most runs would crowd into the left margin. Each step along it is a multiple, not a fixed number of ${A.unit}.`
    : `${A.noun} ${is} on a linear axis from zero, so equal distances are equal ${A.unit} — but ${span}, so the low end crowds together.`;
}

/* What each map measures, in the words a sentence needs ("no turn figure"). */
const MEASURE_NAME = { cost: 'cost', time: 'wall-clock', turns: 'turn' };
const MEASURE_ARIA = { cost: 'run cost', time: 'wall clock', turns: 'turns taken' };

/* The y-axis stops just above the best run on the whole board, not at 105 and
   not at the leaderboard's 100-unit bar reference either. Both answer the same
   question - how do I separate these runs - with the number that separates best
   in each place: a fixed 100 for bars, which have to stay comparable between one
   screenshot and the next, and a dynamic cap here, because the chart is redrawn
   for whatever is selected and a fixed top would waste half the plot. The axis
   is ticked in real fixed counts either way, its title says "out of 105", and
   the note under the chart says where it stops and why. */
function yDomainTop(allRuns) {
  const best = Math.max(0, ...allRuns.map((r) => r.fixed || 0));
  return Math.min(CEILING, Math.ceil((best + 4) / 10) * 10);
}

const CANDIDATES = [
  [11, 4, 'start'], [-11, 4, 'end'],
  [0, -11, 'middle'], [0, 16, 'middle'],
  [9, -8, 'start'], [-9, -8, 'end'],
  [9, 15, 'start'], [-9, 15, 'end'],
  [16, 4, 'start'], [-16, 4, 'end'],
];
const REPORT_CANDIDATES = [...CANDIDATES, ...[24, 36, 49, 63, 78, 95, 116].flatMap((offset) =>
  [[10, -offset, 'start'], [-10, -offset, 'end'], [10, offset, 'start'], [-10, offset, 'end']])];

function overlaps(a, b) {
  return !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);
}

/** Runs that no other selected run beats on both x and score at once. Lower x is
    the better direction on both maps — cheaper, or faster. */
function frontierOf(points) {
  const keep = points.filter((p) => !points.some((q) => (
    q !== p && q.xv <= p.xv && q.score >= p.score && (q.xv < p.xv || q.score > p.score)
  )));
  return keep.sort((a, b) => a.xv - b.xv);
}

/* A linear axis from zero, ticked on a 1-2-2.5-5 ladder at whatever power of ten
   gives roughly one tick per 110px - the same density on dollars, minutes and
   turns, whose ranges differ by two orders of magnitude. */
function linearTicks(hi, plotW) {
  const want = Math.max(3, Math.min(8, Math.round(plotW / 110)));
  const mag = 10 ** Math.floor(Math.log10(hi / want));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => hi / s <= want) || 10 * mag;
  const out = [];
  for (let v = 0; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function hasMissingTaskCosts(run) {
  return run.samples?.some((sample) => sample.cost_missing_tasks > 0);
}

function sampleValues(run, key) {
  if (key === 'cost_usd' && hasMissingTaskCosts(run)) return [];
  return (run.samples || []).map((sample) => sample[key]);
}

export function scatterLayout(runs, allRuns, width, height, axis) {
  const A = resolveAxis(axis);
  const report = A.scoreTotal !== undefined;
  const compact = width < 620;
  const m = {
    top: 38,
    right: compact ? 16 : 26,
    bottom: compact ? 52 : 58,
    left: compact ? 38 : 52,
  };
  const plotW = Math.max(60, width - m.left - m.right);
  const plotH = Math.max(60, height - m.top - m.bottom);

  const val = (r) => r[A.key];
  const isNum = (v) => v !== null && v !== undefined;
  const values = (rows, key) => rows.flatMap((r) => [r[key], ...sampleValues(r, key)]);
  const scores = report ? values(allRuns, 'fixed') : [];
  const yBottom = report ? Math.max(0, Math.floor((Math.min(...scores) - 3) / 5) * 5) : 0;
  const yTop = report ? Math.min(A.scoreTotal, Math.ceil((Math.max(...scores) + 3) / 5) * 5) : yDomainTop(allRuns);
  const y = (s) => m.top + plotH - ((s - yBottom) / (yTop - yBottom)) * plotH;

  /* THE X AXIS FITS THE SELECTION, NOT THE BOARD (2026-11-13). It used to span every run on the board,
     so with the most expensive, slowest or longest runs deselected the selected points sat in a corner
     and the axis ran far past the highest value shown (Pawel: "the X scale should adjust to what is
     currently selected, so that the diagrams would be easier to understand, and the same with linear
     scales"). The board's full span stays in the sentence under the map (scaleSentence). A selection
     with no usable value falls back to the board, so the axis is never empty. */
  const fitTo = (keep) => {
    const sel = values(runs, A.key).filter(keep);
    return sel.length ? sel : values(allRuns, A.key).filter(keep);
  };
  let x;
  let xTicks;
  let plotted;
  if (A.scale === 'log') {
    const vals = fitTo((c) => isNum(c) && c > 0);
    const ticks = A.logTicks || LOG_TICKS;
    let lo = vals.length ? Math.min(...vals) / 1.7 : 0.5;
    let hi = vals.length ? Math.max(...vals) * 1.7 : 100;
    // a tight selection can fit between two ticks: widen to the neighbouring ticks so the axis always
    // carries at least two labelled steps and still reads as a logarithmic scale
    if (ticks.filter((t) => t >= lo && t <= hi).length < 2) {
      const below = ticks.filter((t) => t <= lo);
      const above = ticks.filter((t) => t >= hi);
      if (below.length) lo = below[below.length - 1];
      if (above.length) hi = above[0];
    }
    const l0 = Math.log10(lo);
    const l1 = Math.log10(hi);
    x = (c) => m.left + ((Math.log10(c) - l0) / (l1 - l0)) * plotW;
    xTicks = ticks.filter((t) => t >= lo && t <= hi).map((t) => ({
      v: t,
      x: x(t),
      label: A.tickLabel ? A.tickLabel(t) : String(t),
    }));
    // on a phone, half the ticks is still a readable log axis; all of them collide
    if (compact && xTicks.length > 4) xTicks = xTicks.filter((_, i) => i % 2 === 0);
    plotted = runs.filter((r) => isNum(val(r)) && val(r) > 0);
  } else {
    // a linear axis starts at zero: no dollars, no minutes and no turns are all real places
    const vals = fitTo(isNum);
    const top = vals.length ? Math.max(...vals) : 0;
    const hi = top > 0 ? top * 1.06 : 10;
    x = (c) => m.left + (c / hi) * plotW;
    xTicks = linearTicks(hi, plotW).map((t) => ({ v: t, x: x(t), label: A.tickLabel ? A.tickLabel(t) : String(t) }));
    plotted = runs.filter((r) => isNum(val(r)));
  }

  /* Two different reasons a run can have no place on a log axis, and they are not
     the same claim: a run with NO figure, and a run whose figure is genuinely
     ZERO — a known, meaningful number a logarithmic axis cannot place. Say which.
     A linear axis has neither problem; only the missing case can arise there. */
  const zeroRuns = A.scale === 'log' ? runs.filter((r) => val(r) === 0) : [];
  const missingRuns = runs.filter((r) => !isNum(val(r)));
  const skipped = runs.length - plotted.length;
  const labels = pointLabels(plotted);

  const points = plotted.map((r) => {
    const notes = report ? reportRunNotes(r, A.key) : [];
    const flagged = Boolean(A.flag && r[A.flag]);
    return {
      run: r,
      id: r.id,
      // the drawn colour, not the raw one: a couple of hues get a dark-mode variant
      color: runColor(r.color),
      xv: val(r),
      score: r.fixed,
      cx: x(val(r)),
      cy: y(r.fixed),
      flagged, notes,
      label: (labels.get(r.id) || runName(r)) + (flagged || notes.length ? ` ${NOTE_MARK}` : ''),
    };
  }).sort((a, b) => b.score - a.score);

  if (report) {
    points.forEach((p) => {
      const measures = sampleValues(p.run, A.key).filter((v) => isNum(v) && (A.scale !== 'log' || v > 0));
      const scores = p.run.samples.map((r) => r.fixed);
      p.incompleteCost = A.id === 'cost' && hasMissingTaskCosts(p.run);
      const top = y(Math.max(...scores));
      const bottom = y(Math.min(...scores));
      const left = x(Math.min(...measures));
      const right = x(Math.max(...measures));
      p.range = {
        score: `M${p.cx} ${top}V${bottom}m-3 0h6 M${p.cx - 3} ${top}h6`,
        measure: measures.length ? `M${left} ${p.cy}H${right}m0 -3v6 M${left} ${p.cy - 3}v6` : null,
      };
    });
  }

  // Greedy label placement: first come, first served, in score order.
  const placedRects = [];
  const pointRects = points.map((p) => ({
    x0: p.cx - 8, x1: p.cx + 8, y0: p.cy - 8, y1: p.cy + 8,
  }));
  points.forEach((p) => {
    const w = measureText(p.label, LABEL_FONT);
    let done = false;
    for (const [dx, dy, anchor] of report ? REPORT_CANDIDATES : CANDIDATES) {
      const lx = p.cx + dx;
      const ly = p.cy + dy;
      const x0 = anchor === 'start' ? lx : anchor === 'end' ? lx - w : lx - w / 2;
      const rect = { x0: x0 - 2, x1: x0 + w + 2, y0: ly - 9, y1: ly + 3 };
      const inset = report ? 12 : 2;
      if (rect.x0 < inset || rect.x1 > width - inset || rect.y0 < 6 || rect.y1 > m.top + plotH + 4) continue;
      if (placedRects.some((r) => overlaps(rect, r))) continue;
      if (pointRects.some((r) => overlaps(rect, r))) continue;
      placedRects.push(rect);
      p.labelPos = { x: lx, y: ly, anchor, leader: report && Math.abs(dy) >= 24 };
      done = true;
      break;
    }
    if (!done) p.labelPos = null;
  });

  const yStep = report ? (yTop - yBottom > 40 ? 10 : 5) : yTop > 60 ? 20 : 10;
  const yTicks = [];
  for (let v = yBottom; v <= yTop; v += yStep) yTicks.push({ v, y: y(v) });

  // Family lines (Pawel 2026-08-27): join one model's efforts in dial order (low -> max) and give
  // the whole family one colour on these two maps, so a reader sees a trajectory, not loose dots.
  // The Pareto frontier is computed separately below and still governs.
  const effRankOf = (e) => {
    const i = EFFORT_RANK.indexOf(String(e || '').toLowerCase());
    return i < 0 ? EFFORT_RANK.length : i;
  };
  // A family is one model IN ONE HARNESS (Pawel 2026-10-18: "never connect points for different harnesses. Here I
  // should get three different trends not one big"). DeepSeek V4.1 Flash 1017 ran in Claude Code, DeepSeek Harness
  // and Pi (OpenCode followed on 2026-10-19); joined by model alone, its nine points made one zig-zag across three harnesses. Each harness now gets its
  // own line in the model's colour, told apart by dash pattern (solid, dashed, dotted, dash-dot, in harness-name order) and by
  // the harness in the point labels.
  const fam = new Map();
  points.forEach((p) => {
    const k = `${runName(p.run)}|${harnessShort(p.run)}`;
    if (!fam.has(k)) fam.set(k, []);
    fam.get(k).push(p);
  });
  const harnessesOf = new Map();
  [...fam.keys()].forEach((k) => {
    const [model, h] = k.split('|');
    if (!harnessesOf.has(model)) harnessesOf.set(model, []);
    harnessesOf.get(model).push(h);
  });
  harnessesOf.forEach((hs) => hs.sort());
  const DASH = [null, '7 5', '2 4', '9 3 2 3'];
  const familyLines = [];
  fam.forEach((grp, key) => {
    const [model, h] = key.split('|');
    const ordered = grp.slice().sort((a, b) => effRankOf(a.run.effort) - effRankOf(b.run.effort));
    const famColor = ordered[0].color;                 // the top-effort member's colour
    ordered.forEach((p) => { p.color = famColor; });   // one colour per family on these views
    if (ordered.length > 1) {
      let d = `M${ordered[0].cx.toFixed(1)} ${ordered[0].cy.toFixed(1)}`;
      for (let i = 1; i < ordered.length; i += 1) d += ` L${ordered[i].cx.toFixed(1)} ${ordered[i].cy.toFixed(1)}`;
      const hs = harnessesOf.get(model);
      const dash = hs.length > 1 ? DASH[Math.min(hs.indexOf(h), DASH.length - 1)] : null;
      familyLines.push({ model, harness: h, color: famColor, d, dash, points: ordered });
    }
  });

  const frontier = frontierOf(points);
  let frontierPath = '';
  if (frontier.length > 1) {
    frontierPath = `M${frontier[0].cx.toFixed(1)} ${frontier[0].cy.toFixed(1)}`;
    for (let i = 1; i < frontier.length; i += 1) {
      frontierPath += ` L${frontier[i].cx.toFixed(1)} ${frontier[i].cy.toFixed(1)}`;
    }
  }

  return {
    axis: A, width, height, m, plotW, plotH, compact,
    x, y, xTicks, yTicks, yTop, points, frontier, frontierPath, familyLines,
    skipped, zeroRuns, missingRuns,
    flagged: points.filter((p) => p.flagged),
    ceilingY: !report && yTop === CEILING ? y(CEILING) : null, baseY: y(yBottom),
  };
}

function tipRow(label, value) {
  return el('div', { class: 'tip-row' }, [`${label}: ${value}`]);
}

function tooltipContent(p, axis) {
  const r = p.run;
  const kind = COST_KIND_LABEL[r.cost_kind] || r.cost_kind;
  const frag = document.createDocumentFragment();
  const score = axis.scoreTotal ? `${r.fixed} of ${axis.scoreTotal} · mean score` : `${r.fixed} of 105 fixed`;
  frag.appendChild(el('span', { class: 'tip-val', text: score }));
  frag.appendChild(el('div', { class: 'tip-name' }, [
    el('i', { class: 'tip-key', style: { 'background-color': p.color } }),
    `${runName(r)}${r.effort ? ` · ${r.effort}` : ''}`,
  ]));
  if (axis.scoreTotal) {
    frag.appendChild(tipRow('Version', r.harness_version));
    if (r.native || r.authors_harness) frag.appendChild(el('div', { class: 'tip-row', text: r.native ? 'Native harness' : 'Site author’s harness' }));
    const label = p.incompleteCost ? 'Published cost per run' : axis.noun;
    frag.appendChild(tipRow(label, (axis.id === 'cost' && r.cost_estimated ? '≈' : '') + axis.fmt(r[axis.key])));
    r.samples.forEach((sample) => {
      const metric = axis.id === 'cost' ? sampleCost(sample) : axis.fmt(sample[axis.key]);
      frag.appendChild(tipRow(`Run ${sample.run}`, `${sample.fixed} · ${metric}`));
    });
    p.notes.filter((note) => !note.shownWithSamples).forEach((note) => {
      const runs = note.passes.length ? `Run${note.passes.length > 1 ? 's' : ''} ${note.passes.join(', ')}: ` : '';
      frag.appendChild(el('div', { class: 'tip-row', text: runs + note.text }));
    });
    return frag;
  }
  if (r.harness) frag.appendChild(tipRow('Harness', r.harness));
  const rows = {
    cost: () => tipRow('Cost', `${fmtCost(r.cost_usd, r.cost_decimals)} (${kind})`),
    time: () => tipRow('Wall clock', `${fmtWall(r.wall_min)} min`),
    turns: () => tipRow('Turns', r.turns === null || r.turns === undefined ? 'not counted' : fmtTurns(r.turns)),
  };
  // the measure this map is about goes first, the other two after it
  const order = [axis.id, ...['cost', 'time', 'turns'].filter((k) => k !== axis.id)];
  order.forEach((k) => { if (rows[k]) frag.appendChild(rows[k]()); });
  frag.appendChild(tipRow('Unplanted, not scored', String(r.extras)));
  if (r.partial != null) frag.appendChild(tipRow('Partial', String(r.partial)));
  frag.appendChild(tipRow('Claimed only', String(r.claimed_only)));
  frag.appendChild(tipRow('Run date', fmtDate(r.date)));
  return frag;
}

/* `control`, when given, is placed straight after the plot: the page passes the
   log / linear switch, which CSS lifts onto the x-axis title row. */
export function renderScatter(host, runs, allRuns, axis, footnote, control) {
  const A = resolveAxis(axis);
  const report = A.scoreTotal !== undefined;
  host.classList.add('chart-host');
  host.textContent = '';
  if (!runs.length) return null;

  const width = Math.max(report ? 280 : 320, host.clientWidth || 900);
  const height = width < 620 ? (report ? 510 : 400) : Math.min(520, Math.round(width * 0.46));
  const L = scatterLayout(runs, allRuns, width, height, A);
  // the switch sits ON the axis-title row at full width; a compact plot has no room
  // there beside its tick labels, so it gets its own row under the axis instead
  host.classList.toggle('chart-host--compact', L.compact);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    'aria-label': `${A.scoreLabel || 'Planted bugs fixed'} plotted against ${A.measureLabel || MEASURE_ARIA[A.id]}, on a ${A.scale === 'log' ? 'logarithmic' : 'linear'} axis.`
      + (report ? '' : ' Every value is also in the leaderboard table.'),
  });
  svg.appendChild(svgEl('title', { text: report ? A.chartTitle : `${A.chartTitle}, for the selected runs` }));

  const grid = svgEl('g', { 'aria-hidden': 'true' });
  L.yTicks.forEach((t) => {
    grid.appendChild(svgEl('line', {
      class: 'grid-line', x1: L.m.left, x2: L.m.left + L.plotW, y1: t.y, y2: t.y,
    }));
    grid.appendChild(svgEl('text', {
      class: 'tick-label', x: L.m.left - 8, y: t.y + 3.5, 'text-anchor': 'end', text: String(t.v),
    }));
  });
  L.xTicks.forEach((t) => {
    grid.appendChild(svgEl('line', {
      class: 'grid-line', x1: t.x, x2: t.x, y1: L.m.top, y2: L.m.top + L.plotH,
    }));
    grid.appendChild(svgEl('text', {
      class: 'tick-label', x: t.x, y: L.m.top + L.plotH + 18, 'text-anchor': 'middle', text: t.label,
    }));
  });
  grid.appendChild(svgEl('line', {
    class: 'axis-line', x1: L.m.left, x2: L.m.left + L.plotW, y1: L.baseY, y2: L.baseY,
  }));
  grid.appendChild(svgEl('line', {
    class: 'axis-line', x1: L.m.left, x2: L.m.left, y1: L.m.top, y2: L.baseY,
  }));
  svg.appendChild(grid);

  const ceil = svgEl('g', { 'aria-hidden': 'true' });
  if (L.ceilingY !== null) {
    ceil.appendChild(svgEl('line', {
      class: 'axis-line', x1: L.m.left, x2: L.m.left + L.plotW, y1: L.ceilingY, y2: L.ceilingY,
    }));
    ceil.appendChild(svgEl('text', {
      class: 'ceiling-label', x: L.m.left + L.plotW, y: L.ceilingY - 7, 'text-anchor': 'end',
      text: '105 — every planted bug',
    }));
  }
  if (!report) ceil.appendChild(svgEl('text', {
    class: 'corner-label', x: L.m.left + 8, y: L.m.top + 16, text: A.corner,
  }));
  svg.appendChild(ceil);

  // axis titles
  svg.appendChild(svgEl('text', {
    class: 'axis-title', x: L.m.left, y: height - 14,
    text: L.compact ? A.titleCompact : A.title,
  }));
  svg.appendChild(svgEl('text', {
    class: 'axis-title', x: -(L.m.top + L.plotH / 2), y: 13,
    transform: 'rotate(-90)', 'text-anchor': 'middle',
    text: report ? `${A.scoreLabel}, of ${A.scoreTotal}` :
      (L.compact ? 'Fixed, of 105' : 'Planted bugs fixed, out of 105'),
  }));

  L.familyLines.forEach((f) => {
    svg.appendChild(svgEl('path', { class: 'family-line', d: f.d, stroke: f.color, 'stroke-dasharray': f.dash || null, 'aria-hidden': 'true' }));
  });
  // Pareto frontier removed 2026-08-27 (Pawel: too chaotic alongside the family lines - to be
  // rethought). frontierOf/frontierPath still computed in scatterLayout; re-enable by drawing
  // L.frontierPath as a <path class="frontier"> here.

  const tip = el('div', { class: 'chart__tip', role: 'status', hidden: true });
  const ranges = svgEl('g', { 'aria-hidden': 'true' });
  const marks = svgEl('g', {});

  const showTip = (p, group) => {
    tip.textContent = '';
    tip.appendChild(tooltipContent(p, A));
    tip.hidden = false;
    const hostW = host.clientWidth;
    const scale = hostW / width;
    const tw = tip.offsetWidth;
    let left = p.cx * scale + 14;
    if (left + tw > hostW - 6) left = p.cx * scale - tw - 14;
    if (left < 4) left = 4;
    tip.style.setProperty('left', `${left}px`);
    tip.style.setProperty('top', `${Math.max(4, p.cy * scale - 12)}px`);
    group.classList.add('is-active');
  };
  const hideTip = (group) => {
    tip.hidden = true;
    if (group) group.classList.remove('is-active');
  };

  L.points.forEach((p) => {
    const g = svgEl('g', { class: 'pt' });
    if (p.range) {
      const attrs = { stroke: p.color, 'data-run': p.run.slug };
      ranges.appendChild(svgEl('path', { ...attrs, class: 'sample-range sample-range--score', d: p.range.score }));
      if (p.range.measure) {
        ranges.appendChild(svgEl('path', { ...attrs, class: 'sample-range sample-range--measure', d: p.range.measure }));
      }
      if (p.labelPos?.leader) ranges.appendChild(svgEl('line', {
        class: 'sample-leader', x1: p.cx, x2: p.labelPos.x, y1: p.cy, y2: p.labelPos.y - 3,
      }));
    }
    g.appendChild(svgEl('circle', { class: 'pt-halo', cx: p.cx, cy: p.cy, r: 9 }));
    g.appendChild(svgEl('circle', { class: 'pt-ring', cx: p.cx, cy: p.cy, r: 7 }));
    g.appendChild(svgEl('circle', { cx: p.cx, cy: p.cy, r: 5, fill: p.color }));
    /* A figure that carries its own note wears a broken ring, and its label
       wears a star. The table carries no marker at all now, so this pair is the
       only place a bent figure is flagged - which is the place it matters, since
       a reader compares minutes along the axis. Neither mark is a colour, so
       both survive the run colour underneath, a colourblind reader and a
       black-and-white print. */
    if (p.flagged) {
      g.appendChild(svgEl('circle', { class: 'pt-flag', cx: p.cx, cy: p.cy, r: 10.5 }));
    }
    if (p.labelPos) {
      g.appendChild(svgEl('text', {
        class: 'pt-label', x: p.labelPos.x, y: p.labelPos.y,
        'text-anchor': p.labelPos.anchor, text: p.label,
      }));
    }
    const name = report ? runName(p.run) :
      `${p.run.model}${p.run.effort ? ` · ${p.run.effort}` : ''}${p.run.harness ? ` · ${p.run.harness}` : ''}`;
    const hit = svgEl('circle', {
      class: 'hit', cx: p.cx, cy: p.cy, r: 18, tabindex: '0', role: 'button',
      'aria-label': `${name}: ${p.run.fixed} of ${A.scoreTotal || 105}${report ? '' : ' fixed'}, ${A.fmt(p.xv, p.run.cost_decimals)}${p.flagged ? `. Note on this figure: ${p.run[A.flag]}` : ''}`,
    });
    hit.addEventListener('pointerenter', () => showTip(p, g));
    hit.addEventListener('pointerleave', () => hideTip(g));
    hit.addEventListener('focus', () => showTip(p, g));
    hit.addEventListener('blur', () => hideTip(g));
    g.appendChild(hit);
    marks.appendChild(g);
  });
  svg.appendChild(ranges);
  svg.appendChild(marks);

  host.appendChild(svg);
  if (control) host.appendChild(control);
  host.appendChild(tip);

  /* What the measure IS, inside the plate with the plot, so it travels with the
     chart instead of sitting somewhere below it. */
  if (footnote) {
    const parts = footnote(L);
    if (parts) host.appendChild(el('p', { class: 'chart__def' }, parts));
  }

  if (L.skipped > 0) {
    if (A.describeSkipped) {
      host.appendChild(el('p', { class: 'chart__def chart__def--skip', text: A.describeSkipped(L) }));
      return L;
    }
    const parts = [];
    const zero = L.zeroRuns || [];
    const missing = L.missingRuns || [];
    if (zero.length) {
      const names = zero.map((r) => r.model).join(', ');
      parts.push(`${names} cost nothing to run, and zero has no place on a logarithmic cost axis — switch the axis to linear to see ${zero.length === 1 ? 'it' : 'them'} at $0.`);
    }
    if (missing.length) {
      parts.push(`${missing.length} selected run${missing.length === 1 ? ' carries' : 's carry'} no ${MEASURE_NAME[A.id] || 'cost'} figure.`);
    }
    parts.push(`${L.skipped === 1 ? 'It is' : 'They are'} in the table.`);
    host.appendChild(el('p', { class: 'chart__def chart__def--skip', text: parts.join(' ') }));
  }

  return L;
}
