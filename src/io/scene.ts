import { CanvasGraph, NetworkLink, NetworkNode, ViewMode } from '../types/network';
import { PLANE_STYLES } from '../data/interfaces';
import { Point, routeAll } from '../engine/router';

/** Resolved drawing of one canvas. SVG, PDF and PPTX all render from this, so they always agree. */
export interface SceneLink {
  link: NetworkLink;
  src: NetworkNode;
  dst: NetworkNode;
  pathD: string;
  points: Point[];
  color: string;
  dash: string;
  width: number;
  label: { lines: string[]; x: number; y: number; w: number; h: number };
}

export interface Scene {
  minX: number;
  minY: number;
  width: number;
  height: number;
  links: SceneLink[];
  subLine: (n: NetworkNode) => string;
}

export const LABEL_FONT = 8.6;
const LABEL_LINE = 10;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Puts the label on the clearest straight run of its own route: off other labels first, then off nodes. */
export function placeLabel(l: NetworkLink, route: Point[], curveAt: Point, parts: string[], nodes: Rect[], taken: Rect[], charWidth = 5.25): SceneLink['label'] {
  // A bend right at the port repeats a point, which has no direction
  const points = route.filter((p, i) => !i || Math.hypot(p.x - route[i - 1].x, p.y - route[i - 1].y) > 0.5);
  const box = (vertical: boolean, x: number, y: number) => {
    // Horizontal gaps are narrow and get a stacked label, vertical gaps get one wide line
    const lines = vertical ? [parts.join(' · ')] : parts;
    return { lines, x, y, w: Math.max(...lines.map((t) => t.length)) * charWidth + 8, h: lines.length * LABEL_LINE + 5 };
  };
  const options: Array<{ box: SceneLink['label']; cost: number }> = [];
  const offer = (vertical: boolean, x: number, y: number, bias: number) => {
    const b = box(vertical, x, y);
    const r = { x: x - b.w / 2, y: y - b.h / 2, w: b.w, h: b.h };
    const cost = taken.reduce((a, o) => a + overlap(r, o) * 8, 0) + nodes.reduce((a, o) => a + overlap(r, o) * 4, 0) + bias;
    options.push({ box: b, cost });
  };
  if (l.routing === 'bezier') offer(false, curveAt.x, curveAt.y, 0);
  for (let i = 1; i < points.length; i++) {
    let j = i;
    while (j + 1 < points.length && sameDirection(points[j - 1], points[j], points[j + 1])) j++;
    const a = points[i - 1];
    const e = points[j];
    const len = Math.hypot(e.x - a.x, e.y - a.y);
    const vertical = Math.abs(e.y - a.y) > Math.abs(e.x - a.x);
    if (len > 24 && l.routing !== 'bezier') {
      for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9]) {
        offer(vertical, a.x + (e.x - a.x) * t, a.y + (e.y - a.y) * t, Math.abs(t - 0.5) * 40 + 2000 / len);
      }
    }
    i = j;
  }
  if (!options.length) offer(false, (points[0].x + points[points.length - 1].x) / 2, (points[0].y + points[points.length - 1].y) / 2, 0);
  const best = options.reduce((a, b) => (b.cost < a.cost ? b : a)).box;
  taken.push({ x: best.x - best.w / 2 - 2, y: best.y - best.h / 2 - 2, w: best.w + 4, h: best.h + 4 });
  return best;
}

function sameDirection(a: Point, b: Point, c: Point): boolean {
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return Math.abs(cross) < 0.5 && dot >= 0;
}

/** Areas a link label should keep clear of: nodes and zone titles. */
export const labelObstacles = (g: Pick<CanvasGraph, 'nodes' | 'containers'>): Rect[] => [
  ...g.nodes.map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height })),
  ...g.containers.map((c) => ({ x: c.x + 8, y: c.y + 6, w: Math.min(c.width - 16, c.label.length * 6.6), h: 18 })),
];

export function buildScene(graph: CanvasGraph, mode: ViewMode): Scene {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const links: SceneLink[] = [];
  const blocked = labelObstacles(graph);
  const routes = routeAll(graph.links, graph.nodes);
  const taken: Rect[] = [];
  for (const link of graph.links) {
    const src = byId.get(link.sourceId);
    const dst = byId.get(link.targetId);
    if (!src || !dst) continue;
    const style = PLANE_STYLES[link.plane] ?? PLANE_STYLES.User;
    const r = routes.get(link.id)!;
    links.push({
      link,
      src,
      dst,
      pathD: r.pathD,
      points: r.points,
      color: /^#[0-9a-f]{6}$/i.test(link.customColor ?? '') ? link.customColor! : style.color,
      dash: link.dashed ? style.dash || '6 4' : '',
      width: style.width,
      label: placeLabel(link, r.points, { x: r.labelX, y: r.labelY }, (mode === 'LLD' ? [link.interfaceName, link.capacity, `MTU ${link.mtu}`] : [link.interfaceName]).filter(Boolean), blocked, taken),
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number, w: number, h: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
  };
  graph.containers.forEach((c) => grow(c.x, c.y, c.width, c.height));
  graph.nodes.forEach((n) => grow(n.x, n.y, n.width, n.height));
  graph.annotations.forEach((a) =>
    a.text.split('\n').forEach((t, i) => grow(a.x, a.y - a.fontSize + i * a.fontSize * 1.3, t.length * a.fontSize * 0.55, a.fontSize * 1.4))
  );
  links.forEach((l) => {
    l.points.forEach((p) => grow(p.x, p.y, 0, 0));
    grow(l.label.x - l.label.w / 2, l.label.y - l.label.h / 2, l.label.w, l.label.h);
  });
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, width: 1200, height: 680, links, subLine: () => '' };
  const pad = 24;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
    links,
    subLine: (n) => (mode === 'LLD' ? n.ipConfig.mgmtIp || n.specs.capacity : n.deployment),
  };
}

/** Arrowhead triangle (tip first) at one end of a polyline. */
export function arrowHead(tip: Point, from: Point, size = 7): Point[] {
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const ux = (tip.x - from.x) / len;
  const uy = (tip.y - from.y) / len;
  const bx = tip.x - ux * size;
  const by = tip.y - uy * size;
  const half = size * 0.45;
  return [tip, { x: bx - uy * half, y: by + ux * half }, { x: bx + uy * half, y: by - ux * half }];
}

/** Direction points for arrowheads; a curve leaves its port square-on, not towards the far end. */
export function arrowEnds(l: SceneLink): { start: Point[]; end: Point[] } {
  const p = l.points;
  const curve = l.pathD.match(/C ([-\d.]+) ([-\d.]+), ([-\d.]+) ([-\d.]+)/);
  const s = curve ? { x: +curve[1], y: +curve[2] } : p[1];
  const e = curve ? { x: +curve[3], y: +curve[4] } : p[p.length - 2];
  return {
    start: l.link.arrow === 'both' ? arrowHead(p[0], s) : [],
    end: l.link.arrow !== 'none' ? arrowHead(p[p.length - 1], e) : [],
  };
}

/** The colour the user gave a note, if it is a valid one. */
export const noteColor = (a: { color?: string }) => (/^#[0-9a-f]{6}$/i.test(a.color ?? '') ? a.color : undefined);
