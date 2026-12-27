import { NetworkLink, NetworkNode, PortSide } from '../types/network';

export interface Point {
  x: number;
  y: number;
}

export function getPortPoint(node: NetworkNode, side: PortSide, fanOffset = 0): Point {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  switch (side) {
    case 'N':
      return { x: cx + fanOffset, y: node.y };
    case 'S':
      return { x: cx + fanOffset, y: node.y + node.height };
    case 'W':
      return { x: node.x, y: cy + fanOffset };
    case 'E':
    default:
      return { x: node.x + node.width, y: cy + fanOffset };
  }
}

export function chooseOptimalPorts(src: NetworkNode, dst: NetworkNode): [PortSide, PortSide] {
  const dx = dst.x + dst.width / 2 - (src.x + src.width / 2);
  const dy = dst.y + dst.height / 2 - (src.y + src.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? ['E', 'W'] : ['W', 'E'];
  }
  return dy >= 0 ? ['S', 'N'] : ['N', 'S'];
}

function buildRoundedOrthoPath(pts: Point[], radius = 8): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }
    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1 = { x: curr.x - (v1x / len1) * r, y: curr.y - (v1y / len1) * r };
    const p2 = { x: curr.x + (v2x / len2) * r, y: curr.y + (v2y / len2) * r };
    d += ` L ${p1.x} ${p1.y} Q ${curr.x} ${curr.y} ${p2.x} ${p2.y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How many of the boxes, other than the link's own two ends, a route runs through. */
export function crossings(points: Point[], link: Pick<NetworkLink, 'sourceId' | 'targetId'>, boxes: Box[]): number {
  let count = 0;
  for (const b of boxes) {
    if (b.id === link.sourceId || b.id === link.targetId) continue;
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      if (Math.max(p.x, q.x) > b.x && Math.min(p.x, q.x) < b.x + b.width && Math.max(p.y, q.y) > b.y && Math.min(p.y, q.y) < b.y + b.height) {
        count++;
        break;
      }
    }
  }
  return count;
}

/** Keeps the usual middle bend, and moves it only when that stops the line from running behind a node. */
function clearest(via: (mid: number) => Point[], mid: number, from: number, to: number, link: NetworkLink, boxes: Box[], shift: number): Point[] {
  let best = via(mid);
  let at = mid;
  let fewest = boxes.length ? crossings(best, link, boxes) : 0;
  if (!fewest) return shift ? via(mid + shift) : best;
  const options = [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 0.9, 1].map((t) => from + (to - from) * t);
  options.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  for (const m of options) {
    const pts = via(m);
    const c = crossings(pts, link, boxes);
    if (c < fewest) [best, at, fewest] = [pts, m, c];
    if (!fewest) break;
  }
  return shift ? via(at + shift) : best;
}

const LANES = [0, 9, -9, 18, -18, 27, -27];

/**
 * Routes every link. Where the middle runs of two links would lie on top of each other, the later one moves to
 * a free lane beside it, so each line can be followed by eye.
 */
export function routeAll(links: NetworkLink[], nodes: NetworkNode[], fan?: Map<string, { idx: number; total: number }>): Map<string, RoutedLink> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, RoutedLink>();
  const runs: Array<{ vertical: boolean; at: number; from: number; to: number }> = [];
  const runsOf = (pts: Point[]) =>
    pts.slice(1).flatMap((q, i) => {
      const p = pts[i];
      const vertical = Math.abs(q.x - p.x) < 0.5;
      const [from, to] = vertical ? [Math.min(p.y, q.y), Math.max(p.y, q.y)] : [Math.min(p.x, q.x), Math.max(p.x, q.x)];
      return to - from > 4 && (vertical || Math.abs(q.y - p.y) < 0.5) ? [{ vertical, at: vertical ? p.x : p.y, from, to }] : [];
    });
  const shared = (r: RoutedLink) => {
    let sum = 0;
    const mid = r.points.length === 6 ? runsOf(r.points.slice(2, 4)) : [];
    for (const a of mid) for (const b of runs) if (a.vertical === b.vertical && Math.abs(a.at - b.at) < 7) sum += Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));
    return sum;
  };
  const level = (l: NetworkLink) => l.sourcePort === 'N' || l.sourcePort === 'S';
  const movable = (l: NetworkLink) => l.routing === 'orthogonal' && level(l) === (l.targetPort === 'N' || l.targetPort === 'S');
  // Fixed routes first, then the ones that can move
  for (const l of [...links].sort((a, b) => Number(movable(a)) - Number(movable(b)))) {
    const [src, dst] = [byId.get(l.sourceId), byId.get(l.targetId)];
    if (!src || !dst) continue;
    const f = fan?.get(l.id) ?? { idx: 0, total: 1 };
    let best = routeLink(l, src, dst, f.idx, f.total, nodes);
    const base = movable(l) ? shared(best) : 0;
    if (base > 12) {
      const behind = crossings(best.points, l, nodes);
      let least = base;
      for (const lane of LANES.slice(1)) {
        const r = routeLink(l, src, dst, f.idx, f.total, nodes, lane);
        if (crossings(r.points, l, nodes) > behind) continue;
        const s = shared(r);
        if (s < least - 6) [best, least] = [r, s];
        if (least < 6) break;
      }
    }
    runs.push(...runsOf(best.points));
    out.set(l.id, best);
  }
  return out;
}

const SIDES: PortSide[] = ['E', 'W', 'S', 'N'];

/** Picks the two ports that give the clearest and shortest route. Ports already in use cost a little. */
export function bestPorts(link: NetworkLink, src: NetworkNode, dst: NetworkNode, boxes: Box[], used?: Map<string, number>): [PortSide, PortSide] {
  const usual = chooseOptimalPorts(src, dst);
  let best = usual;
  let least = Infinity;
  for (const a of SIDES) {
    for (const b of SIDES) {
      const { points } = routeLink({ ...link, sourcePort: a, targetPort: b, routing: 'orthogonal' }, src, dst, 0, 1, boxes);
      let cost = crossings(points, link, boxes) * 1000;
      let heading = '';
      for (let i = 1; i < points.length; i++) {
        const [dx, dy] = [points[i].x - points[i - 1].x, points[i].y - points[i - 1].y];
        if (Math.abs(dx) + Math.abs(dy) < 0.5) continue;
        cost += Math.abs(dx) + Math.abs(dy);
        const h = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';
        // A line that turns back on itself runs through its own node
        if (heading && h !== heading) cost += heading + h === 'EW' || heading + h === 'WE' || heading + h === 'NS' || heading + h === 'SN' ? 900 : 40;
        heading = h;
      }
      cost += 60 * ((used?.get(`${src.id}:${a}`) ?? 0) + (used?.get(`${dst.id}:${b}`) ?? 0));
      if (a !== usual[0] || b !== usual[1]) cost += 10;
      if (cost < least) [best, least] = [[a, b], cost];
    }
  }
  return best;
}

export interface RoutedLink {
  pathD: string;
  labelX: number;
  labelY: number;
  start: Point;
  end: Point;
  /** Corner points of the route (the two ends only, for a curve). */
  points: Point[];
}

export function routeLink(
  link: NetworkLink,
  src: NetworkNode,
  dst: NetworkNode,
  parallelIndex = 0,
  parallelTotal = 1,
  obstacles: Box[] = [],
  shift = 0
): RoutedLink {
  const fanSpread = parallelTotal > 1 ? (parallelIndex - (parallelTotal - 1) / 2) * 16 : 0;
  const start = getPortPoint(src, link.sourcePort, fanSpread);
  const end = getPortPoint(dst, link.targetPort, fanSpread);

  if (link.routing === 'straight') {
    return {
      pathD: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
      labelX: (start.x + end.x) / 2,
      labelY: (start.y + end.y) / 2 - (parallelIndex % 2 === 0 ? 10 : -12),
      start,
      end,
      points: [start, end],
    };
  }

  if (link.routing === 'bezier') {
    const dx = Math.max(48, Math.abs(end.x - start.x) * 0.45);
    const dy = Math.max(48, Math.abs(end.y - start.y) * 0.45);
    const c1 = {
      x: start.x + (link.sourcePort === 'E' ? dx : link.sourcePort === 'W' ? -dx : 0),
      y: start.y + (link.sourcePort === 'S' ? dy : link.sourcePort === 'N' ? -dy : 0),
    };
    const c2 = {
      x: end.x + (link.targetPort === 'E' ? dx : link.targetPort === 'W' ? -dx : 0),
      y: end.y + (link.targetPort === 'S' ? dy : link.targetPort === 'N' ? -dy : 0),
    };
    const lx = 0.125 * start.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * end.x;
    const ly = 0.125 * start.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * end.y;
    return {
      pathD: `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`,
      labelX: lx,
      labelY: ly - 8,
      start,
      end,
      points: [start, end],
    };
  }

  if (link.routing === 'sba-bus') {
    const busY = Math.min(start.y, end.y) - 34;
    const pts = [start, { x: start.x, y: busY }, { x: end.x, y: busY }, end];
    return {
      pathD: buildRoundedOrthoPath(pts, 6),
      labelX: (start.x + end.x) / 2,
      labelY: busY - 8,
      start,
      end,
      points: pts,
    };
  }

  // Orthogonal rounded routing with clean port exit stubs
  const stub = 22;
  const sExit: Point = {
    x: start.x + (link.sourcePort === 'E' ? stub : link.sourcePort === 'W' ? -stub : 0),
    y: start.y + (link.sourcePort === 'S' ? stub : link.sourcePort === 'N' ? -stub : 0),
  };
  const eExit: Point = {
    x: end.x + (link.targetPort === 'E' ? stub : link.targetPort === 'W' ? -stub : 0),
    y: end.y + (link.targetPort === 'S' ? stub : link.targetPort === 'N' ? -stub : 0),
  };

  const sHoriz = link.sourcePort === 'E' || link.sourcePort === 'W';
  const eHoriz = link.targetPort === 'E' || link.targetPort === 'W';

  let pts: Point[];
  if (sHoriz && eHoriz) {
    const via = (x: number): Point[] => [start, sExit, { x, y: sExit.y }, { x, y: eExit.y }, eExit, end];
    pts = clearest(via, (sExit.x + eExit.x) / 2 + fanSpread * 0.6, sExit.x, eExit.x, link, obstacles, shift);
  } else if (!sHoriz && !eHoriz) {
    const via = (y: number): Point[] => [start, sExit, { x: sExit.x, y }, { x: eExit.x, y }, eExit, end];
    pts = clearest(via, (sExit.y + eExit.y) / 2 + fanSpread * 0.6, sExit.y, eExit.y, link, obstacles, shift);
  } else if (sHoriz && !eHoriz) {
    pts = [start, sExit, { x: eExit.x, y: sExit.y }, eExit, end];
  } else {
    pts = [start, sExit, { x: sExit.x, y: eExit.y }, eExit, end];
  }

  // Place label on longest middle segment with slight collision offset
  let bestLen = -1;
  let labelX = (start.x + end.x) / 2;
  let labelY = (start.y + end.y) / 2;
  for (let i = 1; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (len > bestLen) {
      bestLen = len;
      labelX = (pts[i].x + pts[i - 1].x) / 2;
      labelY = (pts[i].y + pts[i - 1].y) / 2;
    }
  }
  const offset = parallelIndex % 2 === 0 ? -9 : 11;
  return {
    pathD: buildRoundedOrthoPath(pts, 8),
    labelX,
    labelY: labelY + offset,
    start,
    end,
    points: pts,
  };
}
