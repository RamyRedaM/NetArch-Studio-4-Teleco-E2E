import { CanvasGraph, NetworkContainer, NetworkLink, NetworkNode } from '../types/network';
import { buildLinkFromImport, buildNodeFromImport, matchTelcoLabel, overlay } from './importModel';
import { presetForName } from '../data/interfaces';

/** What a PPTX slide or a PDF page draws, in one top-left based coordinate space. */
export interface ShapeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  hint?: Record<string, unknown>;
}
export interface ShapeLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  srcId?: string;
  dstId?: string;
  hint?: Record<string, unknown>;
}
export interface ShapeText {
  x: number; // centre
  y: number;
  text: string;
}
export interface ShapePage {
  width: number;
  height: number;
  boxes: ShapeBox[];
  lines: ShapeLine[];
  texts: ShapeText[];
  /** The format says which boxes are shapes, so boxes that touch are not cells of a drawn table. */
  separateBoxes?: boolean;
}

const IP = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/;
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const contains = (o: ShapeBox, i: ShapeBox) => {
  const cx = i.x + i.w / 2;
  const cy = i.y + i.h / 2;
  return o !== i && o.w * o.h > i.w * i.h * 1.5 && cx > o.x && cx < o.x + o.w && cy > o.y && cy < o.y + o.h;
};
const rec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const near = (a: number, b: number) => Math.abs(a - b) < 1.5;

/** Cells of a drawn table share full edges with their neighbours; diagram boxes do not. */
function isTableCell(b: ShapeBox, all: ShapeBox[]): boolean {
  return all.some(
    (o) =>
      o !== b &&
      ((near(o.y, b.y) && near(o.h, b.h) && (near(o.x + o.w, b.x) || near(b.x + b.w, o.x))) ||
        (near(o.x, b.x) && near(o.w, b.w) && (near(o.y + o.h, b.y) || near(b.y + b.h, o.y))))
  );
}

/**
 * Turns drawn shapes into a topology. It reports only what is on the page: a box becomes a node,
 * a line becomes a link when both of its ends reach a node, and nothing is made up to fill gaps.
 */
export function shapesToGraph(page: ShapePage, name: string): CanvasGraph {
  const pageArea = page.width * page.height;
  let boxes = page.boxes.filter((b) => b.hint || (b.w > 4 && b.h > 4 && b.w * b.h < pageArea * 0.85));
  const drawn = boxes;
  boxes = drawn.filter((b) => b.hint || page.separateBoxes || !isTableCell(b, drawn));

  // Text drawn on top of a box, as separate text, belongs to the smallest box around it
  const loose: ShapeText[] = [];
  const claimed = new Map<ShapeBox, ShapeText[]>();
  for (const t of page.texts) {
    const host = boxes
      .filter((b) => t.x >= b.x && t.x <= b.x + b.w && t.y >= b.y && t.y <= b.y + b.h)
      .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (host) claimed.set(host, [...(claimed.get(host) ?? []), t]);
    else loose.push(t);
  }
  claimed.forEach((ts, b) => {
    if (!b.lines.length) b.lines = ts.sort((p, q) => p.y - q.y || p.x - q.x).map((t) => t.text);
  });

  const labelled = boxes.filter((b) => b.lines.length > 0);
  const zones: ShapeBox[] = [];
  const nodeBoxes: ShapeBox[] = [];
  const labels: ShapeText[] = [];
  for (const b of boxes) {
    const k = b.hint?.k;
    if (k === 'skip' || k === 'note') continue;
    if (k === 'zone') zones.push(b);
    else if (k === 'node') nodeBoxes.push(b);
    else if (labelled.some((o) => contains(b, o) && o.hint?.k !== 'label')) zones.push(b);
    else if (b.lines.length) {
      const text = b.lines.join(' ').trim();
      // A small tag that carries an interface name is the label of a line, not an element
      if (k === 'label' || isInterfaceName(text)) labels.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, text });
      else nodeBoxes.push(b);
    }
  }

  const isCaption = (t: ShapeText) =>
    t.y > page.height * 0.1 && // headings sit at the top of the page
    t.text.length <= 24 &&
    t.text.split(/\s+/).length <= 3 &&
    !isInterfaceName(t.text) &&
    matchTelcoLabel(t.text) !== null;
  // Only a page made mostly of captioned icons has elements without boxes
  const iconPage = !boxes.some((b) => b.hint) && loose.filter(isCaption).length > nodeBoxes.length;
  for (const t of loose) {
    const text = t.text.trim();
    // Icon decks: a caption such as "AMF-01" under a picture is an element without a box
    if (iconPage && isCaption(t)) {
      nodeBoxes.push({ id: `txt-${nodeBoxes.length}`, x: t.x - 30, y: t.y - 24, w: 60, h: 48, lines: [text] });
    } else labels.push(t);
  }

  // Scale so that the typical box becomes a standard 112 px canvas node
  const widths = nodeBoxes.map((b) => b.w).sort((a, b) => a - b);
  const heights = nodeBoxes.map((b) => b.h).sort((a, b) => a - b);
  const mid = Math.floor(widths.length / 2);
  const hinted = nodeBoxes.some((b) => b.hint?.k === 'node');
  const scale = widths.length
    ? Math.min(6, Math.max(0.2, 112 / widths[mid], hinted ? 0 : 86 / heights[mid]))
    : 1;
  const all = [...zones, ...nodeBoxes];
  const x0 = all.length ? Math.min(...all.map((b) => b.x)) : 0;
  const y0 = all.length ? Math.min(...all.map((b) => b.y)) : 0;
  const X = (x: number) => Math.round((x - x0) * scale + 60);
  const Y = (y: number) => Math.round((y - y0) * scale + 80);

  // Interface names written inside a zone label the links there, they do not name the zone
  zones.forEach((z) => {
    if (z.hint) return;
    (claimed.get(z) ?? []).filter((t) => isInterfaceName(t.text)).forEach((t) => labels.push(t));
    z.lines = z.lines.filter((t) => !isInterfaceName(t));
  });

  const containers: NetworkContainer[] = zones.map((z, i) => ({
    id: `imp-z-${i}`,
    label: str(z.hint?.name) ?? z.lines[0] ?? `Zone ${i + 1}`,
    containerType: str(z.hint?.type) ?? 'Domain Swimlane',
    x: X(z.x),
    y: Y(z.y),
    width: Math.round(z.w * scale),
    height: Math.round(z.h * scale),
    color: /^#[0-9a-f]{6}$/i.test(str(z.hint?.color) ?? '') ? str(z.hint?.color)! : '#38bdf8',
    metadata: rec(z.hint?.meta) ? Object.fromEntries(Object.entries(z.hint.meta).filter(([, v]) => typeof v === 'string')) : {},
  }));

  const nodes: NetworkNode[] = [];
  const byBox = new Map<string, NetworkNode>();
  nodeBoxes.forEach((b, i) => {
    // An address wrapped inside a narrow box ("10.1.1.5/2", "4") is one address
    if (b.lines.some((t, k) => /\d\/\d?$/.test(t) && /^\d$/.test(b.lines[k + 1] ?? ''))) b.lines = b.lines.join('\n').replace(/(\/\d?)\n(\d)(?=\n|$)/, '$1$2').split('\n');
    const ip = b.lines.map((t) => t.match(IP)?.[0]).find(Boolean) ?? str(b.hint?.ip) ?? '';
    const own = b.lines.map((t) => t.trim()).filter((t) => t && t !== ip);
    const label = str(b.hint?.name) ?? own[0]?.replace(ip, '').trim() ?? '';
    const n = buildNodeFromImport(`imp-n-${i}`, label || ip || `Node-${i + 1}`, X(b.x + b.w / 2) - 56, Y(b.y + b.h / 2) - 43, str(b.hint?.type));
    n.ipConfig.mgmtIp = ip;
    const dep = str(b.hint?.deployment);
    if (dep && ['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'].includes(dep)) n.deployment = dep as NetworkNode['deployment'];
    const data = b.hint?.data;
    if (rec(data)) {
      const { name: _n, ipConfig, specs, customFields, ...top } = data;
      overlay(n, { ...top, id: n.id, type: n.type });
      overlay(n.ipConfig, ipConfig);
      overlay(n.specs, specs);
      if (Array.isArray(customFields)) n.customFields = customFields.filter(rec).map((f) => ({ key: String(f.key ?? ''), value: String(f.value ?? '') }));
    }
    const zone = containers
      .filter((c) => n.x + 56 > c.x && n.x + 56 < c.x + c.width && n.y + 43 > c.y && n.y + 43 < c.y + c.height)
      .sort((p, q) => p.width * p.height - q.width * q.height)[0];
    if (zone) n.zoneId = zone.id;
    nodes.push(n);
    byBox.set(b.id, n);
  });

  const tol = Math.max(14, (heights[mid] ?? 0) * 0.4);
  const hit = (x: number, y: number) => {
    let best: { b: ShapeBox; d: number } | null = null;
    for (const b of nodeBoxes) {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w));
      const dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      const d = Math.hypot(dx, dy);
      if (d <= tol && (!best || d < best.d)) best = { b, d };
    }
    return best?.b.id;
  };
  const links: NetworkLink[] = [];
  const free = new Set(labels);
  const seen = new Set<string>();
  for (const l of page.lines) {
    const s = byBox.get(l.srcId && byBox.has(l.srcId) ? l.srcId : hit(l.x1, l.y1) ?? '');
    const d = byBox.get(l.dstId && byBox.has(l.dstId) ? l.dstId : hit(l.x2, l.y2) ?? '');
    if (!s || !d || s === d) continue;
    let label = str(l.hint?.name);
    if (label === undefined) {
      const mx = (l.x1 + l.x2) / 2;
      const my = (l.y1 + l.y2) / 2;
      const reach = Math.max(30, Math.hypot(l.x2 - l.x1, l.y2 - l.y1) * 0.35);
      const pick = [...free]
        .filter((t) => t.text.length <= 40)
        .map((t) => ({ t, d: Math.hypot(t.x - mx, t.y - my) }))
        .filter((q) => q.d <= reach)
        .sort((p, q) => p.d - q.d)[0];
      if (pick) {
        label = pick.t.text.trim();
        free.delete(pick.t);
      }
    }
    // The same line drawn twice (outline and fill passes) is one link
    const key = `${s.id}|${d.id}|${label ?? ''}`;
    if (!l.hint && (seen.has(key) || seen.has(`${d.id}|${s.id}|${label ?? ''}`))) continue;
    seen.add(key);
    links.push(buildLinkFromImport(`imp-l-${links.length}`, s, d, { ...(l.hint ?? {}), interfaceName: label }));
  }

  const annotations = page.boxes
    .filter((b) => b.hint?.k === 'note')
    .map((b, i) => ({ id: `imp-a-${i}`, x: X(b.x), y: Y(b.y) + (num(b.hint?.size) ?? 12), text: str(b.hint?.name) ?? b.lines.join('\n'), fontSize: num(b.hint?.size) ?? 12, ...(str(b.hint?.color) ? { color: str(b.hint?.color) } : {}) }));
  return { id: 'root', name, containers, nodes, links, annotations };
}

function isInterfaceName(t: string): boolean {
  return t.length <= 24 && (presetForName(t) !== undefined || /^(\d+(\.\d+)?\s?[GMT](bps|b|bit\/s|bE)|NR-Uu|MTU\s?\d+)$/i.test(t));
}
