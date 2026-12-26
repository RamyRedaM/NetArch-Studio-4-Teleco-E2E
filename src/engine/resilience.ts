import { CanvasGraph } from '../types/network';

/**
 * Finds the nodes whose loss splits the network, by looking at the links actually drawn
 * (articulation points, Tarjan, iterative). For each one it returns the ids that are cut off:
 * everything except the largest part that is still connected.
 */
export function findCutNodes(graph: CanvasGraph): Map<string, string[]> {
  const next = new Map<string, Set<string>>(graph.nodes.map((n) => [n.id, new Set<string>()]));
  for (const l of graph.links) {
    if (l.sourceId === l.targetId || !next.has(l.sourceId) || !next.has(l.targetId)) continue;
    next.get(l.sourceId)!.add(l.targetId);
    next.get(l.targetId)!.add(l.sourceId);
  }
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const cut = new Set<string>();
  let t = 0;
  for (const root of next.keys()) {
    if (order.has(root)) continue;
    let rootChildren = 0;
    order.set(root, t);
    low.set(root, t++);
    const stack: Array<{ id: string; parent: string | null; it: Iterator<string> }> = [{ id: root, parent: null, it: next.get(root)!.values() }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const step = top.it.next();
      if (step.done) {
        stack.pop();
        const p = top.parent;
        if (p === null) continue;
        low.set(p, Math.min(low.get(p)!, low.get(top.id)!));
        if (p === root) rootChildren++;
        else if (low.get(top.id)! >= order.get(p)!) cut.add(p);
      } else if (!order.has(step.value)) {
        order.set(step.value, t);
        low.set(step.value, t++);
        stack.push({ id: step.value, parent: top.id, it: next.get(step.value)!.values() });
      } else if (step.value !== top.parent) {
        low.set(top.id, Math.min(low.get(top.id)!, order.get(step.value)!));
      }
    }
    if (rootChildren > 1) cut.add(root);
  }

  const result = new Map<string, string[]>();
  for (const id of cut) {
    const seen = new Set([id]);
    const parts: string[][] = [];
    for (const start of next.get(id)!) {
      if (seen.has(start)) continue;
      const part = [start];
      seen.add(start);
      for (let i = 0; i < part.length; i++) {
        for (const n of next.get(part[i])!) {
          if (seen.has(n)) continue;
          seen.add(n);
          part.push(n);
        }
      }
      parts.push(part);
    }
    parts.sort((a, b) => b.length - a.length);
    result.set(id, parts.slice(1).flat());
  }
  return result;
}
