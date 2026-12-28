import { CanvasGraph, NetworkNode } from '../types/network';

export const RACK_UNITS = 42;
const text = (s: string, d: string) => s.trim() || d;
export const isHardware = (n: NetworkNode) => n.deployment === 'PNF';
export const heightOf = (n: NetworkNode) => Math.max(1, Math.round(n.specs.rackHeightU) || 1);
export const startOf = (n: NetworkNode) => Math.round(n.specs.rackRu) || 1;
export const rackKey = (n: NetworkNode) => [text(n.specs.site, 'No site'), text(n.specs.dc, 'No data centre'), text(n.specs.rackId, 'No rack')].join(' / ');

export interface RackItem {
  node: NetworkNode;
  bottom: number;
  height: number;
  /** Side by side place among items that want the same units. */
  lane: number;
  lanes: number;
  /** Two boxes in the same units, or a box that does not fit in the rack. */
  problem: '' | 'overlap' | 'outside';
}
export interface Rack {
  key: string;
  items: RackItem[];
  usedUnits: number;
  problems: number;
}

const meet = (a: RackItem, b: RackItem) => a.bottom < b.bottom + b.height && b.bottom < a.bottom + a.height;

/** Every rack of the design, with each element at its start unit. Software functions take no space, so they never clash. */
export function buildRacks(graph: CanvasGraph, withSoftware = true): Rack[] {
  const racks = new Map<string, RackItem[]>();
  for (const node of graph.nodes) {
    if (!withSoftware && !isHardware(node)) continue;
    const key = rackKey(node);
    const item: RackItem = { node, bottom: startOf(node), height: heightOf(node), lane: 0, lanes: 1, problem: '' };
    if (item.bottom < 1 || item.bottom + item.height - 1 > RACK_UNITS) item.problem = 'outside';
    racks.set(key, [...(racks.get(key) ?? []), item]);
  }
  return [...racks].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([key, items]) => {
    items.sort((a, b) => b.bottom - a.bottom);
    for (const i of items) {
      const others = items.filter((o) => o !== i && meet(i, o));
      if (isHardware(i.node) && !i.problem && others.some((o) => isHardware(o.node))) i.problem = 'overlap';
    }
    // Items that share units stand side by side
    const group: RackItem[] = [];
    const close = () => {
      const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
      group.forEach((g) => (g.lanes = lanes));
      group.length = 0;
    };
    for (const i of items) {
      if (group.length && !group.some((g) => meet(g, i))) close();
      const busy = new Set(group.filter((g) => meet(g, i)).map((g) => g.lane));
      while (busy.has(i.lane)) i.lane++;
      group.push(i);
    }
    close();
    const units = new Set(items.filter((i) => isHardware(i.node)).flatMap((i) => Array.from({ length: i.height }, (_, k) => i.bottom + k)).filter((u) => u >= 1 && u <= RACK_UNITS));
    return { key, items, usedUnits: units.size, problems: items.filter((i) => i.problem).length };
  });
}

/** The lowest unit where a new element fits, or 1 when its rack is full. */
export function freeRackUnit(graph: CanvasGraph, node: NetworkNode): number {
  const h = heightOf(node);
  const others = graph.nodes.filter((n) => n.id !== node.id && rackKey(n) === rackKey(node));
  for (let u = 1; u + h - 1 <= RACK_UNITS; u++) if (others.every((o) => u + h <= startOf(o) || u >= startOf(o) + heightOf(o))) return u;
  return 1;
}

/** Moves only the hardware that clashes or sticks out. What does not fit in its rack goes to the next one. */
export function arrangeRacks(graph: CanvasGraph): CanvasGraph {
  const used = new Map<string, Set<number>>();
  const fits = (key: string, u: number, h: number) => u >= 1 && u + h - 1 <= RACK_UNITS && Array.from({ length: h }, (_, i) => u + i).every((x) => !used.get(key)?.has(x));
  const put = (key: string, u: number, h: number) => {
    if (!used.has(key)) used.set(key, new Set());
    for (let i = 0; i < h; i++) used.get(key)!.add(u + i);
  };
  const waiting: NetworkNode[] = [];
  for (const n of graph.nodes.filter(isHardware)) {
    if (fits(rackKey(n), startOf(n), heightOf(n))) put(rackKey(n), startOf(n), heightOf(n));
    else waiting.push(n);
  }
  if (!waiting.length) return graph;
  const place = new Map<string, { rackId: string; rackRu: number }>();
  for (const n of waiting) {
    const h = Math.min(heightOf(n), RACK_UNITS);
    let rackId = n.specs.rackId.trim() || 'RACK-01';
    for (;;) {
      const key = rackKey({ ...n, specs: { ...n.specs, rackId } });
      const u = Array.from({ length: RACK_UNITS }, (_, i) => i + 1).find((x) => fits(key, x, h));
      if (u) {
        put(key, u, h);
        place.set(n.id, { rackId, rackRu: u });
        break;
      }
      const m = rackId.match(/^(.*?)(\d+)$/);
      rackId = m ? m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0') : `${rackId}-2`;
    }
  }
  return { ...graph, nodes: graph.nodes.map((n) => (place.has(n.id) ? { ...n, specs: { ...n.specs, ...place.get(n.id), rackHeightU: Math.min(heightOf(n), RACK_UNITS) } } : n)) };
}
