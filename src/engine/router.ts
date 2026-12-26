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
  parallelTotal = 1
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
    const midX = (sExit.x + eExit.x) / 2 + fanSpread * 0.6;
    pts = [start, sExit, { x: midX, y: sExit.y }, { x: midX, y: eExit.y }, eExit, end];
  } else if (!sHoriz && !eHoriz) {
    const midY = (sExit.y + eExit.y) / 2 + fanSpread * 0.6;
    pts = [start, sExit, { x: sExit.x, y: midY }, { x: eExit.x, y: midY }, eExit, end];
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
