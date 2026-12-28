import { ELEMENT_MAP } from '../data/library';
import { CanvasGraph, NetworkContainer, NetworkNode } from '../types/network';
import { bestPorts, Box, crossings, isBent, routeLink } from './router';

/** Used when the design has no zones of its own. */
const DOMAINS: Array<{ title: string; color: string; match: (n: NetworkNode) => boolean }> = [
  {
    title: '1. Endpoints & NTN',
    color: '#22d3ee',
    match: (n) => n.category === 'Endpoints & Verticals' || n.type.startsWith('ntn-') || n.type === 'haps',
  },
  {
    title: '2. Access & RAN / 6G',
    color: '#10b981',
    match: (n) =>
      ELEMENT_MAP[n.type]?.domainGroup === 'RAN / 6G' ||
      ['bts', 'bsc', 'nodeb', 'rnc', 'enb', 'gnb', 'anb', 'o-ru', 'o-du', 'o-cu-cp', 'o-cu-up', 'o-enb', 'vdu', 'vcu', 'cran-pool', 'isac-node', 'ris-panel', 'dapp', 'bbu', 'rru', 'small-cell', 'ibs-das', 'fhgw', 'near-rt-ric'].includes(n.type),
  },
  {
    title: '3. Transport, Optical & Sync',
    color: '#0ea5e9',
    match: (n) => n.category === 'IP / Optical / MEF' && !['gi-fw', 'asbr-router', 'ddos'].includes(n.type),
  },
  {
    title: '4. Core Control & User Plane',
    color: '#a855f7',
    match: (n) =>
      ['5G NR / 5GC', '4G LTE / EPC', '2G / 3G Legacy', '6G / AI-Native / NTN'].includes(n.category),
  },
  {
    title: '5. IMS, MEC & Cloud Orch',
    color: '#f59e0b',
    match: (n) => n.category === 'VoLTE / VoNR IMS' || n.category === 'Cloud / NFV / AI' || ['non-rt-ric', 'smo', 'o-cloud', 'anyran-adapter'].includes(n.type),
  },
  {
    title: '6. Egress & Interconnect',
    color: '#f97316',
    match: (n) => ['gi-fw', 'asbr-router', 'ddos'].includes(n.type),
  },
];

const COL = 204;
const ROW = 152;
const NODE_W = 112;
const NODE_H = 86;
const PAD_X = 34;
const PAD_TOP = 50;
const PAD_BOTTOM = 34;
const GAP = 92;

interface Group {
  zone: NetworkContainer;
  nodes: NetworkNode[];
}

const inside = (a: NetworkContainer, b: NetworkContainer) => a !== b && a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;

/** The design's own zones when it has them, otherwise one zone per telecom domain. */
function groupNodes(graph: CanvasGraph): Group[] {
  const byZone = graph.containers.map((zone) => ({ zone, nodes: graph.nodes.filter((n) => n.zoneId === zone.id) })).filter((g) => g.nodes.length);
  const zoned = byZone.reduce((a, g) => a + g.nodes.length, 0);
  if (byZone.length > 1 && zoned === graph.nodes.length) return byZone.sort((a, b) => a.zone.x - b.zone.x || a.zone.y - b.zone.y);
  const groups = DOMAINS.map((d, i): Group => ({
    zone: { id: `auto-z-${i}`, label: d.title, containerType: 'Domain Swimlane', x: 0, y: 0, width: 0, height: 0, color: d.color, metadata: {} },
    nodes: [],
  }));
  for (const n of graph.nodes) {
    const i = DOMAINS.findIndex((d) => d.match(n));
    groups[i < 0 ? 3 : i].nodes.push(n);
  }
  return groups.filter((g) => g.nodes.length);
}

/** Orthogonal ports that avoid other nodes, chosen link by link so that ports are shared out. */
export function tidyPorts(graph: CanvasGraph, onlyBlocked = false): CanvasGraph {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const used = new Map<string, number>();
  const boxes: Box[] = graph.nodes;
  return {
    ...graph,
    links: graph.links.map((l) => {
      const [s, d] = [byId.get(l.sourceId), byId.get(l.targetId)];
      if (!s || !d || s === d || (onlyBlocked && isBent(l))) return l;
      if (l.routing !== 'orthogonal') return isBent(l) ? { ...l, bendX: undefined, bendY: undefined } : l;
      let next = l;
      if (!onlyBlocked || crossings(routeLink(l, s, d, 0, 1, boxes).points, l, boxes)) {
        const [sourcePort, targetPort] = bestPorts(l, s, d, boxes, used);
        next = { ...l, sourcePort, targetPort, bendX: undefined, bendY: undefined };
      }
      for (const k of [`${s.id}:${next.sourcePort}`, `${d.id}:${next.targetPort}`]) used.set(k, (used.get(k) ?? 0) + 1);
      return next;
    }),
  };
}

/**
 * Arranges the canvas zone by zone, left to right. Inside each zone the nodes take the grid cells that keep
 * their links short and off other nodes, then every link gets the clearest pair of ports.
 */
export function autoLayout(graph: CanvasGraph): CanvasGraph {
  if (!graph.nodes.length) return graph;
  const groups = groupNodes(graph);
  const rows = Math.max(3, Math.ceil(Math.sqrt(graph.nodes.length / 1.7)));

  interface Cell {
    x: number;
    y: number;
  }
  const cells: Cell[][] = [];
  const at = new Map<string, Cell>();
  const noteRoom = graph.annotations.length ? graph.annotations.length * 32 + 16 : 0;
  const top = 60 + noteRoom;
  const zones: NetworkContainer[] = [];
  let x = 40;
  for (const g of groups) {
    const r = Math.min(rows, g.nodes.length);
    const cols = Math.ceil(g.nodes.length / r);
    const grid: Cell[] = [];
    for (let c = 0; c < cols; c++) for (let i = 0; i < rows; i++) grid.push({ x: x + PAD_X + c * COL, y: top + PAD_TOP + i * ROW });
    cells.push(grid);
    // Start from the present order, so the result stays familiar
    const order = [...g.nodes].sort((a, b) => Math.round((a.x - b.x) / 90) || a.y - b.y);
    order.forEach((n, i) => at.set(n.id, grid[Math.floor(i / r) * rows + (i % r)]));
    const width = Math.max(PAD_X * 2 + (cols - 1) * COL + NODE_W, Math.min(300, g.zone.label.length * 7 + 28));
    zones.push({ ...g.zone, x, y: top, width });
    x += width + GAP;
  }

  // Improve by swapping two cells of the same zone while that lowers the total cost
  const near = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const l of graph.links) {
    if (l.sourceId === l.targetId || !near.has(l.sourceId) || !near.has(l.targetId)) continue;
    near.get(l.sourceId)!.push(l.targetId);
    near.get(l.targetId)!.push(l.sourceId);
  }
  const key = (c: Cell) => `${c.x},${c.y}`;
  const holder = new Map([...at].map(([id, c]) => [key(c), id]));
  const rowY = cells[0].map((c) => c.y).slice(0, rows);
  const colX = [...new Set(cells.flat().map((c) => c.x))].sort((a, b) => a - b);
  const wire = (a: Cell, b: Cell) => {
    let cost = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + (a.x !== b.x && a.y !== b.y ? 60 : 0);
    // A straight run through occupied cells hides the line
    if (a.y === b.y) for (const cx of colX) if (cx > Math.min(a.x, b.x) && cx < Math.max(a.x, b.x) && holder.has(`${cx},${a.y}`)) cost += 260;
    if (a.x === b.x) for (const cy of rowY) if (cy > Math.min(a.y, b.y) && cy < Math.max(a.y, b.y) && holder.has(`${a.x},${cy}`)) cost += 260;
    return cost;
  };
  const costOf = (id: string | undefined) => (id ? near.get(id)!.reduce((s, o) => s + wire(at.get(id)!, at.get(o)!), 0) + at.get(id)!.y * 0.05 : 0);
  const put = (id: string | undefined, c: Cell) => {
    if (id) {
      at.set(id, c);
      holder.set(key(c), id);
    } else holder.delete(key(c));
  };
  for (let pass = 0; pass < 12; pass++) {
    let better = false;
    for (const grid of cells) {
      for (let i = 0; i < grid.length; i++) {
        for (let j = i + 1; j < grid.length; j++) {
          const [a, b] = [holder.get(key(grid[i])), holder.get(key(grid[j]))];
          if (!a && !b) continue;
          const before = costOf(a) + costOf(b);
          put(a, grid[j]);
          put(b, grid[i]);
          if (costOf(a) + costOf(b) < before - 0.5) better = true;
          else {
            put(a, grid[i]);
            put(b, grid[j]);
          }
        }
      }
    }
    if (!better) break;
  }

  const zoneOf = new Map(groups.flatMap((g) => g.nodes.map((n) => [n.id, g.zone.id] as const)));
  const placed = () => graph.nodes.map((n) => {
    const c = at.get(n.id)!;
    return { ...n, x: c.x + Math.round((NODE_W - n.width) / 2), y: c.y + Math.round((NODE_H - n.height) / 2), zoneId: zoneOf.get(n.id) };
  });

  // The cost above only estimates the routes. If a real route still runs behind a node, try swaps that free it
  const hidden = () => {
    const g = tidyPorts({ ...graph, nodes: placed() });
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    return g.links.reduce((sum, l) => {
      const [s, d] = [byId.get(l.sourceId), byId.get(l.targetId)];
      return s && d ? sum + crossings(routeLink(l, s, d, 0, 1, g.nodes).points, l, g.nodes) : sum;
    }, 0);
  };
  let behind = hidden();
  // Keeps the work small on very large designs
  let tries = Math.min(600, Math.floor(60_000 / Math.max(1, graph.nodes.length * graph.links.length)));
  for (let better = true; behind && better && tries > 0; ) {
    better = false;
    let pick: { a?: string; b?: string; from: Cell; to: Cell; cost: number } | undefined;
    for (const grid of cells) {
      for (let i = 0; i < grid.length; i++) {
        for (let j = i + 1; j < grid.length && tries > 0; j++) {
          const [a, b] = [holder.get(key(grid[i])), holder.get(key(grid[j]))];
          if (!a && !b) continue;
          tries--;
          const before = costOf(a) + costOf(b);
          put(a, grid[j]);
          put(b, grid[i]);
          const cost = hidden() * 1000 + costOf(a) + costOf(b) - before;
          put(a, grid[i]);
          put(b, grid[j]);
          if (cost < (pick?.cost ?? behind * 1000 - 400)) pick = { a, b, from: grid[i], to: grid[j], cost };
        }
      }
    }
    if (pick) {
      put(pick.a, pick.to);
      put(pick.b, pick.from);
      behind = hidden();
      better = true;
    }
  }

  const nodes = placed();
  const bottom = Math.max(...nodes.map((n) => n.y + n.height)) + PAD_BOTTOM;
  zones.forEach((z) => (z.height = bottom - z.y));

  // Zones that hold other zones wrap them again; empty ones line up below
  const own = new Set(zones.map((z) => z.id));
  const kept = groups[0].zone.id.startsWith('auto-z-') ? [] : graph.containers.filter((c) => !own.has(c.id));
  let ex = 40;
  const outer = kept.map((c) => {
    const held = zones.filter((z) => inside(graph.containers.find((o) => o.id === z.id)!, c));
    if (held.length) {
      const [l, r] = [Math.min(...held.map((z) => z.x)), Math.max(...held.map((z) => z.x + z.width))];
      return { ...c, x: l - 18, y: top - 34, width: r - l + 36, height: bottom - top + 52 };
    }
    const spot = { ...c, x: ex, y: bottom + 60 };
    ex += c.width + 40;
    return spot;
  });
  return tidyPorts({
    ...graph,
    nodes,
    containers: [...outer, ...zones],
    annotations: graph.annotations.map((a, i) => ({ ...a, x: 40, y: 40 + i * 32 })),
  });
}
