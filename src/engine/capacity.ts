import { CanvasGraph, NetworkLink, NetworkNode } from '../types/network';

/** Every assumption is visible and can be changed. The defaults are starting points, not a forecast. */
export interface CapacityInputs {
  subscribers: number;
  /** Downlink plus uplink. */
  gbPerMonth: number;
  /** Share of a day's traffic in the busiest hour. */
  busyHourPct: number;
  downlinkPct: number;
  sites: number;
  cellsPerSite: number;
  bandwidthMhz: number;
  /** Downlink layers per cell. */
  layers: number;
  /** Average cell rate in the busy hour, as a share of the peak rate. */
  averageCellPct: number;
  /** Peak within the busy hour compared with its average. */
  peakFactor: number;
  /** GTP-U, UDP, IP, Ethernet and IPsec overhead. */
  overheadPct: number;
  /** Highest planned load on a link or UPF. */
  maxLoadPct: number;
  upfGbps: number;
}

export const DEFAULT_CAPACITY: CapacityInputs = {
  subscribers: 100000,
  gbPerMonth: 25,
  busyHourPct: 7,
  downlinkPct: 88,
  sites: 100,
  cellsPerSite: 3,
  bandwidthMhz: 100,
  layers: 4,
  averageCellPct: 20,
  peakFactor: 1.5,
  overheadPct: 15,
  maxLoadPct: 70,
  upfGbps: 100,
};

/** Resource blocks at 30 kHz subcarrier spacing, FR1 (3GPP TS 38.101-1, table 5.3.2-1). */
export const RESOURCE_BLOCKS: Record<number, number> = { 10: 24, 15: 38, 20: 51, 30: 78, 40: 106, 50: 133, 60: 162, 70: 189, 80: 217, 90: 245, 100: 273 };
const SYMBOLS_PER_SECOND = 28000; // 14 symbols x 2 slots x 1000 subframes
const TDD_DOWNLINK = 0.75;

/** 3GPP TS 38.306, 4.1.2: 256QAM, FR1 downlink overhead of 14%, in Mbps for a carrier that only sends downlink. */
export function peakRateMbps(bandwidthMhz: number, layers: number): number {
  return (layers * 8 * (948 / 1024) * (RESOURCE_BLOCKS[bandwidthMhz] ?? 273) * 12 * SYMBOLS_PER_SECOND * (1 - 0.14)) / 1e6;
}

/** Open Fronthaul split 7.2x user plane for one cell, in Gbps: 9-bit block floating point plus one exponent byte per resource block. */
export function fronthaulGbps(bandwidthMhz: number, layers: number): number {
  const bitsPerBlock = 12 * 2 * 9 + 8;
  const headers = 1.08; // eCPRI, O-RAN and Ethernet headers
  return ((RESOURCE_BLOCKS[bandwidthMhz] ?? 273) * bitsPerBlock * SYMBOLS_PER_SECOND * layers * headers) / 1e9;
}

export const LINK_SPEEDS = [1, 10, 25, 50, 100, 200, 400, 800];
/** The smallest standard speed that carries the load, or several of the largest. */
export function linkFor(gbps: number): { speed: number; count: number } {
  const speed = LINK_SPEEDS.find((s) => s >= gbps);
  return speed ? { speed, count: 1 } : { speed: 800, count: Math.ceil(gbps / 800) };
}

export interface CapacityResult {
  averageGbps: number;
  peakGbps: number;
  cellPeakGbps: number;
  fronthaulGbps: number;
  /** Including overhead and headroom. */
  backhaulGbps: number;
  coreGbps: number;
  n6Gbps: number;
  upfs: number;
}

export function calculate(i: CapacityInputs): CapacityResult {
  const averageGbps = (i.subscribers * i.gbPerMonth * 8 * (i.busyHourPct / 100)) / 30 / 3600;
  const peakGbps = averageGbps * i.peakFactor;
  const cellPeakGbps = (peakRateMbps(i.bandwidthMhz, i.layers) * TDD_DOWNLINK) / 1000;
  const plan = (1 + i.overheadPct / 100) / (i.maxLoadPct / 100);
  // One cell at its peak or all cells at their busy-hour average, whichever is higher
  const site = Math.max(cellPeakGbps, i.cellsPerSite * cellPeakGbps * (i.averageCellPct / 100));
  const coreGbps = peakGbps * plan;
  return {
    averageGbps,
    peakGbps,
    cellPeakGbps,
    fronthaulGbps: fronthaulGbps(i.bandwidthMhz, i.layers),
    backhaulGbps: site * plan,
    coreGbps,
    n6Gbps: peakGbps / (i.maxLoadPct / 100),
    upfs: Math.max(1, Math.ceil((peakGbps * (1 + i.overheadPct / 100)) / (i.upfGbps * (i.maxLoadPct / 100)))),
  };
}

export function parseGbps(capacity: string): number | null {
  const x = capacity.match(/(?:(\d+)\s*[x×]\s*)?([\d.]+)\s*(t|g|m|k)(?:b|bps|e)?/i);
  if (!x) return null;
  return Number(x[1] ?? 1) * Number(x[2]) * { t: 1000, g: 1, m: 0.001, k: 0.000001 }[x[3].toLowerCase() as 't' | 'g' | 'm' | 'k'];
}

export interface LinkCheck {
  link: NetworkLink;
  kind: 'Fronthaul' | 'Backhaul' | 'N3' | 'N6';
  neededGbps: number;
  drawnGbps: number | null;
  ok: boolean;
}

const RADIO = ['gnb', 'enb', 'anb', 'o-enb', 'small-cell', 'o-du', 'gnb-du', 'vdu', 'bbu'];

/** Compares the drawn links with the result. Only links whose job is clear from their name or ends are checked. */
export function checkLinks(graph: CanvasGraph, r: CapacityResult): LinkCheck[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const upfs = Math.max(1, graph.nodes.filter((n) => n.type.startsWith('upf') || ['pgw', 'pgw-u'].includes(n.type)).length);
  const out: LinkCheck[] = [];
  for (const link of graph.links) {
    const ends = [byId.get(link.sourceId), byId.get(link.targetId)].filter((n): n is NetworkNode => !!n);
    const name = link.interfaceName;
    const is = (...types: string[]) => ends.some((e) => types.includes(e.type));
    let kind: LinkCheck['kind'] | null = null;
    let need = 0;
    if (/open-fh|ecpri/i.test(name)) [kind, need] = ['Fronthaul', r.fronthaulGbps];
    else if (/\bN3\b|\bS1-U\b/i.test(name)) [kind, need] = ['N3', r.coreGbps / upfs];
    else if (/\bN6\b|\bSGi\b/i.test(name) && is('upf-psa', 'upf-edge', 'pgw', 'pgw-u')) [kind, need] = ['N6', r.n6Gbps / upfs];
    else if (link.plane === 'User' && is(...RADIO) && !/uu/i.test(name) && ends.some((e) => e.category.startsWith('IP'))) [kind, need] = ['Backhaul', r.backhaulGbps];
    if (!kind) continue;
    const drawn = parseGbps(link.capacity);
    out.push({ link, kind, neededGbps: need, drawnGbps: drawn, ok: drawn !== null && drawn >= need });
  }
  return out;
}

/** Raises every link that is too small. Load is what the need, without headroom, takes of the drawn speed. */
export function applyCapacity(graph: CanvasGraph, checks: LinkCheck[], inputs: CapacityInputs): CanvasGraph {
  const by = new Map(checks.map((c) => [c.link.id, c]));
  return {
    ...graph,
    links: graph.links.map((l) => {
      const c = by.get(l.id);
      if (!c) return l;
      const { speed, count } = linkFor(c.neededGbps);
      const capacity = c.ok ? l.capacity : `${count > 1 ? `${count}x ` : ''}${speed} Gbps`;
      const total = c.ok ? c.drawnGbps! : speed * count;
      const load = c.kind === 'Fronthaul' ? c.neededGbps : c.neededGbps * (inputs.maxLoadPct / 100);
      return { ...l, capacity, utilizationPct: Math.max(1, Math.round((load / total) * 100)) };
    }),
  };
}
