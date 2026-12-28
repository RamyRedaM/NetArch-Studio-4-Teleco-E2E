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

export const isBent = (l: Pick<NetworkLink, 'bendX' | 'bendY'>) => l.bendX !== undefined || l.bendY !== undefined;

const flat = (p: PortSide) => p === 'E' || p === 'W';
/** The middle between the two ports. Bends are measured from here, so a dragged line follows its nodes. */
const middle = (l: NetworkLink, src: NetworkNode, dst: NetworkNode): Point => {
  const [a, b] = [getPortPoint(src, l.sourcePort), getPortPoint(dst, l.targetPort)];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
const turn = (p: Point): Point => ({ x: p.y, y: p.x });
const TURNED: Record<PortSide, PortSide> = { E: 'S', S: 'E', W: 'N', N: 'W' };
/** Keeps a coordinate on the outer side of a port, so that the line never runs back through its own node. */
const outside = (v: number, exit: number, port: PortSide) => (port === 'E' || port === 'S' ? Math.max(v, exit) : Math.min(v, exit));

/** The corners of an orthogonal line that the user has dragged. `at` is the dragged place, `m` the middle between the ports. */
function bentRoute(l: NetworkLink, start: Point, sExit: Point, eExit: Point, end: Point, m: Point): Point[] {
  const [sp, tp] = [l.sourcePort, l.targetPort];
  if (!flat(sp)) {
    // The same shapes, turned by a quarter: work with x and y exchanged
    const turned = { ...l, sourcePort: TURNED[sp], targetPort: TURNED[tp], bendX: l.bendY, bendY: l.bendX };
    return bentRoute(turned, turn(start), turn(sExit), turn(eExit), turn(end), turn(m)).map(turn);
  }
  const [bx, by] = [l.bendX ?? 0, l.bendY];
  if (!flat(tp)) {
    // One end level, the other upright: two corners become a staircase through the dragged point
    const x = outside(m.x + bx, sExit.x, sp);
    const y = outside(m.y + (by ?? 0), eExit.y, tp);
    return [start, { x, y: start.y }, { x, y }, { x: end.x, y }, end];
  }
  if (by === undefined) {
    const x = outside(outside(m.x + bx, eExit.x, tp), sExit.x, sp);
    return [start, sExit, { x, y: start.y }, { x, y: end.y }, eExit, end];
  }
  const y = m.y + by;
  let a = outside(sExit.x + bx, sExit.x, sp);
  let b = outside(eExit.x + bx, eExit.x, tp);
  if (sp !== tp && (sp === 'E') === sExit.x <= eExit.x) {
    // The run between the two drops never turns inside out
    a = sp === 'E' ? Math.min(a, eExit.x) : Math.max(a, eExit.x);
    b = sp === 'E' ? Math.max(b, sExit.x) : Math.min(b, sExit.x);
  }
  return [start, { x: a, y: start.y }, { x: a, y }, { x: b, y }, { x: b, y: end.y }, end];
}

type Bend = Pick<NetworkLink, 'bendX' | 'bendY'>;
const AUTO: Bend = { bendX: undefined, bendY: undefined };

/**
 * Starts dragging a line at a point. The returned function gives the bend for a mouse movement: an upright run moves
 * left and right, a level run moves up and down, and a line that comes back to its usual place is automatic again.
 */
export function startBend(l: NetworkLink, src: NetworkNode, dst: NetworkNode, route: RoutedLink, grab: Point): (dx: number, dy: number) => Bend {
  const m = middle(l, src, dst);
  const round = (x?: number, y?: number): Bend => ({ bendX: x === undefined ? undefined : Math.round(x), bendY: y === undefined ? undefined : Math.round(y) });
  const p = route.points;
  if (l.routing === 'straight' || l.routing === 'bezier') {
    return (dx, dy) => {
      const [x, y] = [(l.bendX ?? 0) + dx, (l.bendY ?? 0) + dy];
      return Math.hypot(x, y) < 6 ? AUTO : round(x, y);
    };
  }
  if (l.routing === 'sba-bus') {
    const usual = Math.min(p[0].y, p[p.length - 1].y) - 34;
    return (_, dy) => (Math.abs(p[1].y + dy - usual) < 6 ? AUTO : round(undefined, p[1].y + dy - m.y));
  }
  const upright = grabbedUpright(p, grab);
  if (!flat(l.sourcePort)) {
    const turned = { ...l, sourcePort: TURNED[l.sourcePort], targetPort: TURNED[l.targetPort], bendX: l.bendY, bendY: l.bendX };
    const move = bendLevel(turned, p.map(turn), turn(m), !upright, grab.x);
    return (dx, dy) => {
      const b = move(dy, dx);
      return round(b.bendY, b.bendX);
    };
  }
  const move = bendLevel(l, p, m, upright, grab.y);
  return (dx, dy) => {
    const b = move(dx, dy);
    return round(b.bendX, b.bendY);
  };
}

function grabbedUpright(p: Point[], g: Point): boolean {
  let best = Infinity;
  let upright = false;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
    const near = { x: Math.min(Math.max(g.x, Math.min(a.x, b.x)), Math.max(a.x, b.x)), y: Math.min(Math.max(g.y, Math.min(a.y, b.y)), Math.max(a.y, b.y)) };
    const d = Math.hypot(near.x - g.x, near.y - g.y);
    if (d < best) [best, upright] = [d, Math.abs(b.y - a.y) > Math.abs(b.x - a.x)];
  }
  return upright;
}

/** The same for a line that leaves its source to the left or right. */
function bendLevel(l: NetworkLink, p: Point[], m: Point, upright: boolean, grabbedAt: number): (dx: number, dy: number) => Bend {
  const [s, e] = [p[0], p[p.length - 1]];
  const level = (y: number) => (Math.abs(y - s.y) < 6 ? s.y : Math.abs(y - e.y) < 6 ? e.y : y);
  if (!flat(l.targetPort)) {
    // From the simple corner, a level part moves up and down and an upright part moves left and right
    const exit = { x: s.x + (l.sourcePort === 'E' ? 22 : -22), y: e.y + (l.targetPort === 'S' ? 22 : -22) };
    const at = isBent(l) ? p[2] : upright ? { x: e.x, y: exit.y } : { x: exit.x, y: s.y };
    return (dx, dy) => (Math.abs(at.x + dx - e.x) < 6 || Math.abs(at.y + dy - s.y) < 6 ? AUTO : { bendX: at.x + dx - m.x, bendY: at.y + dy - m.y });
  }
  const run = l.bendY !== undefined;
  // The level part that was grabbed: the one at the source or the one at the target
  const grabY = Math.abs(grabbedAt - s.y) <= Math.abs(grabbedAt - e.y) ? s.y : e.y;
  const y0 = run ? m.y + l.bendY! : upright ? (s.y + e.y) / 2 : grabY;
  const x0 = run ? l.bendX ?? 0 : p[2].x - m.x;
  return (dx, dy) => {
    // An upright run in its usual place only moves sideways, until it is pulled past one of the ends
    const y = level(y0 + dy);
    if (!run && upright && y >= Math.min(s.y, e.y) && y <= Math.max(s.y, e.y)) return { bendX: x0 + dx, bendY: undefined };
    if (Math.abs(s.y - e.y) < 1 && y === s.y) return AUTO;
    return { bendX: run ? x0 + dx : dx, bendY: y - m.y };
  };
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
  const movable = (l: NetworkLink) => l.routing === 'orthogonal' && !isBent(l) && level(l) === (l.targetPort === 'N' || l.targetPort === 'S');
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
      const { points } = routeLink({ ...link, ...AUTO, sourcePort: a, targetPort: b, routing: 'orthogonal' }, src, dst, 0, 1, boxes);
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

  const bent = isBent(link);
  const [mx, my] = [(start.x + end.x) / 2, (start.y + end.y) / 2];
  const [bx, by] = [link.bendX ?? 0, link.bendY ?? 0];

  if (link.routing === 'straight' && bent) {
    const at = { x: mx + bx, y: my + by };
    return { pathD: buildRoundedOrthoPath([start, at, end], 10), labelX: at.x, labelY: at.y, start, end, points: [start, at, end] };
  }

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
    // The middle of the curve moves by three quarters of what its two control points move
    for (const c of [c1, c2]) {
      c.x += (bx * 4) / 3;
      c.y += (by * 4) / 3;
    }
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
    const busY = link.bendY !== undefined ? middle(link, src, dst).y + link.bendY : Math.min(start.y, end.y) - 34;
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
  if (bent) {
    pts = bentRoute(link, start, sExit, eExit, end, middle(link, src, dst));
  } else if (sHoriz && eHoriz) {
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
