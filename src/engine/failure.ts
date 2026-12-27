import { CanvasGraph } from '../types/network';

/** What the user has switched off. A zone stands for a whole site or domain. */
export interface Failure {
  nodes: string[];
  links: string[];
}

export interface FailureImpact {
  /** Working nodes that can no longer reach the largest working part of the network they were in. */
  cutOff: string[];
  /** Links that are down, or that only join nodes which are failed or cut off. */
  deadLinks: string[];
  /** Working nodes that have lost at least one link but are still connected. */
  degraded: string[];
}

function components(ids: Iterable<string>, near: Map<string, string[]>): string[][] {
  const left = new Set(ids);
  const parts: string[][] = [];
  while (left.size) {
    const first = left.values().next().value as string;
    left.delete(first);
    const part = [first];
    for (const id of part) for (const n of near.get(id) ?? []) if (left.delete(n)) part.push(n);
    parts.push(part);
  }
  return parts;
}

function neighbours(graph: CanvasGraph, skipLinks: Set<string>, skipNodes: Set<string>): Map<string, string[]> {
  const near = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const l of graph.links) {
    if (skipLinks.has(l.id) || skipNodes.has(l.sourceId) || skipNodes.has(l.targetId)) continue;
    near.get(l.sourceId)?.push(l.targetId);
    near.get(l.targetId)?.push(l.sourceId);
  }
  return near;
}

/** Follows the links that are drawn. It does not model routing protocols, capacity or restoration time. */
export function simulateFailure(graph: CanvasGraph, failure: Failure): FailureImpact {
  const downNodes = new Set(failure.nodes);
  const downLinks = new Set(failure.links);
  const whole = components(graph.nodes.map((n) => n.id), neighbours(graph, new Set(), new Set()));
  const near = neighbours(graph, downLinks, downNodes);
  const cut = new Set<string>();
  for (const part of whole) {
    const parts = components(part.filter((id) => !downNodes.has(id)), near).sort((a, b) => b.length - a.length);
    parts.slice(1).flat().forEach((id) => cut.add(id));
  }
  const lost = new Set([...downNodes, ...cut]);
  const deadLinks: string[] = [];
  const degraded = new Set<string>();
  for (const l of graph.links) {
    const down = downLinks.has(l.id) || downNodes.has(l.sourceId) || downNodes.has(l.targetId);
    if (down || (lost.has(l.sourceId) && lost.has(l.targetId))) deadLinks.push(l.id);
    if (down) [l.sourceId, l.targetId].forEach((id) => !lost.has(id) && degraded.add(id));
  }
  return { cutOff: [...cut], deadLinks, degraded: [...degraded] };
}

export interface WeakPoint {
  kind: 'node' | 'link';
  id: string;
  cutOff: number;
}

/** Every single node or link whose loss cuts something off, the worst first. */
export function weakPoints(graph: CanvasGraph): WeakPoint[] {
  const out: WeakPoint[] = [];
  for (const n of graph.nodes) {
    const c = simulateFailure(graph, { nodes: [n.id], links: [] }).cutOff.length;
    if (c) out.push({ kind: 'node', id: n.id, cutOff: c });
  }
  for (const l of graph.links) {
    const c = simulateFailure(graph, { nodes: [], links: [l.id] }).cutOff.length;
    if (c) out.push({ kind: 'link', id: l.id, cutOff: c });
  }
  return out.sort((a, b) => b.cutOff - a.cutOff || (a.kind === b.kind ? 0 : a.kind === 'node' ? -1 : 1));
}
