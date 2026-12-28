import { CanvasAnnotation, CanvasGraph, NetworkContainer, NetworkLink, NetworkNode, NodeIpConfig, NodeSpecs, SelectionState } from '../types/network';
import { AddressPool, bare, usedAddresses } from './ipam';
import { newId } from './make';

/** What the clipboard holds: elements, the links between them, and the zone or note if selected. */
export interface Clip {
  nodes: NetworkNode[];
  links: NetworkLink[];
  containers: NetworkContainer[];
  annotations: CanvasAnnotation[];
}

export function copySelection(graph: CanvasGraph, sel: SelectionState): Clip | null {
  const ids = new Set(sel.nodeIds);
  const containers = graph.containers.filter((c) => c.id === sel.containerId);
  // A zone is copied with everything in it
  containers.forEach((c) => graph.nodes.forEach((n) => n.zoneId === c.id && ids.add(n.id)));
  const nodes = graph.nodes.filter((n) => ids.has(n.id));
  const annotations = graph.annotations.filter((a) => a.id === sel.annotationId);
  if (!nodes.length && !containers.length && !annotations.length) return null;
  const links = graph.links.filter((l) => ids.has(l.sourceId) && ids.has(l.targetId));
  return structuredClone({ nodes, links, containers, annotations });
}

/** AMF-01 becomes AMF-02, or the next number that is free. */
export function nextName(name: string, used: Set<string>): string {
  const m = name.match(/^(.*?)(\d+)$/);
  const stem = m ? m[1] : `${name}-`;
  const width = m ? m[2].length : 1;
  for (let i = m ? Number(m[2]) + 1 : 2; ; i++) {
    const s = stem + String(i).padStart(width, '0');
    if (!used.has(s.toLowerCase())) return s;
  }
}

/** Adds a clip with new ids, free names and free addresses, so a copy never clashes with its source. */
export function pasteClip(graph: CanvasGraph, clip: Clip, offset: number, others: CanvasGraph[] = []): { graph: CanvasGraph; selection: SelectionState } {
  const suffix = newId('-c');
  const names = new Set(graph.nodes.map((n) => n.name.toLowerCase()));
  const pool = new AddressPool(usedAddresses([graph, ...others]));
  const moved = new Set(clip.containers.map((c) => c.id));
  const nodes = clip.nodes.map((n): NetworkNode => {
    const name = names.has(n.name.toLowerCase()) ? nextName(n.name, names) : n.name;
    names.add(name.toLowerCase());
    const a = pool.node();
    return {
      ...structuredClone(n),
      id: n.id + suffix,
      name,
      x: n.x + offset,
      y: n.y + offset,
      zoneId: n.zoneId && moved.has(n.zoneId) ? n.zoneId + suffix : n.zoneId,
      drillDownCanvasId: undefined,
      ipConfig: { ...n.ipConfig, ...a, userPlaneIp: n.ipConfig.userPlaneIp ? a.userPlaneIp : '' },
    };
  });
  const links = clip.links.map((l) => ({ ...l, ...pool.link(), id: l.id + suffix, sourceId: l.sourceId + suffix, targetId: l.targetId + suffix }));
  const containers = clip.containers.map((c) => ({ ...structuredClone(c), id: c.id + suffix, x: c.x + offset, y: c.y + offset, drillDownCanvasId: undefined }));
  const annotations = clip.annotations.map((a) => ({ ...a, id: a.id + suffix, x: a.x + offset, y: a.y + offset }));
  const next = {
    ...graph,
    nodes: [...graph.nodes, ...nodes],
    links: [...graph.links, ...links],
    containers: [...graph.containers, ...containers],
    annotations: [...graph.annotations, ...annotations],
  };
  const placed = new Set(nodes.filter((n) => !n.zoneId?.endsWith(suffix)).map((n) => n.id));
  return {
    graph: rezone(next, placed),
    selection: {
      nodeIds: containers.length ? [] : nodes.map((n) => n.id),
      linkIds: [],
      containerId: containers[0]?.id ?? null,
      annotationId: !nodes.length && !containers.length ? annotations[0]?.id ?? null : null,
    },
  };
}

/** The smallest zone at a point, so that a zone inside another one wins. */
export function zoneAt(graph: CanvasGraph, x: number, y: number): NetworkContainer | undefined {
  return graph.containers
    .filter((c) => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height)
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
}

/** Sets the zone of the given nodes from where they now stand. The smallest zone around a node wins. */
export function rezone(graph: CanvasGraph, ids: Set<string>): CanvasGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (!ids.has(n.id)) return n;
      return { ...n, zoneId: zoneAt(graph, n.x + n.width / 2, n.y + n.height / 2)?.id };
    }),
  };
}

/** The wanted place, or the next one in the given direction that no other node covers. */
export function freeSpot(graph: CanvasGraph, x: number, y: number, step: [number, number] = [140, 0]): { x: number; y: number } {
  const taken = (px: number, py: number) => graph.nodes.some((n) => px < n.x + n.width + 8 && px + 120 > n.x && py < n.y + n.height + 8 && py + 94 > n.y);
  for (let i = 0; i < 400; i++) {
    const p = step[0] ? { x: x + (i % 6) * step[0], y: y + Math.floor(i / 6) * 110 } : { x: x + Math.floor(i / 6) * 140, y: y + (i % 6) * step[1] };
    if (!taken(p.x, p.y)) return p;
  }
  return { x, y };
}

export type ArrangeMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'spread-x' | 'spread-y';

export function arrange(graph: CanvasGraph, nodeIds: string[], mode: ArrangeMode): CanvasGraph {
  const ids = new Set(nodeIds);
  const sel = graph.nodes.filter((n) => ids.has(n.id));
  if (sel.length < 2) return graph;
  const x0 = Math.min(...sel.map((n) => n.x));
  const x1 = Math.max(...sel.map((n) => n.x + n.width));
  const y0 = Math.min(...sel.map((n) => n.y));
  const y1 = Math.max(...sel.map((n) => n.y + n.height));
  const at = new Map<string, { x: number; y: number }>();
  if (mode === 'spread-x' || mode === 'spread-y') {
    const horizontal = mode === 'spread-x';
    const size = (n: NetworkNode) => (horizontal ? n.width : n.height);
    const sorted = [...sel].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
    const span = horizontal ? x1 - x0 : y1 - y0;
    const gap = (span - sorted.reduce((s, n) => s + size(n), 0)) / (sorted.length - 1);
    let pos = horizontal ? x0 : y0;
    for (const n of sorted) {
      at.set(n.id, horizontal ? { x: Math.round(pos), y: n.y } : { x: n.x, y: Math.round(pos) });
      pos += size(n) + gap;
    }
  } else {
    for (const n of sel) {
      const x = mode === 'left' ? x0 : mode === 'right' ? x1 - n.width : mode === 'center' ? Math.round((x0 + x1 - n.width) / 2) : n.x;
      const y = mode === 'top' ? y0 : mode === 'bottom' ? y1 - n.height : mode === 'middle' ? Math.round((y0 + y1 - n.height) / 2) : n.y;
      at.set(n.id, { x, y });
    }
  }
  return rezone({ ...graph, nodes: graph.nodes.map((n) => ({ ...n, ...at.get(n.id) })) }, ids);
}

export interface BulkPatch {
  node: Partial<Pick<NetworkNode, 'vendor' | 'model' | 'deployment' | 'cloudPlatform' | 'status'>>;
  ip: Partial<Pick<NodeIpConfig, 'vrf' | 'vlans' | 'sliceSnssai' | 'asn'>>;
  specs: Partial<Pick<NodeSpecs, 'site' | 'dc' | 'rackId' | 'redundancy' | 'swVersion' | 'capacity'>>;
  /** Applied to links whose two ends are both selected. */
  link: Partial<Pick<NetworkLink, 'capacity' | 'mtu' | 'vrf'>>;
}

export function bulkEdit(graph: CanvasGraph, nodeIds: string[], p: BulkPatch): CanvasGraph {
  const ids = new Set(nodeIds);
  const hasLink = Object.keys(p.link).length > 0;
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (ids.has(n.id) ? { ...n, ...p.node, ipConfig: { ...n.ipConfig, ...p.ip }, specs: { ...n.specs, ...p.specs } } : n)),
    links: hasLink ? graph.links.map((l) => (ids.has(l.sourceId) && ids.has(l.targetId) ? { ...l, ...p.link } : l)) : graph.links,
  };
}

/** Moves a zone together with the nodes that belong to it. */
export function moveZone(graph: CanvasGraph, id: string, x: number, y: number): CanvasGraph {
  const zone = graph.containers.find((c) => c.id === id);
  if (!zone || (zone.x === x && zone.y === y)) return graph;
  const [dx, dy] = [x - zone.x, y - zone.y];
  return {
    ...graph,
    containers: graph.containers.map((c) => (c.id === id ? { ...c, x, y } : c)),
    nodes: graph.nodes.map((n) => (n.zoneId === id ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
  };
}

/** Removes the selection. Nodes of a removed zone stay, and belong to the zone around them, if any. */
export function removeSelection(graph: CanvasGraph, sel: SelectionState): CanvasGraph {
  const delNodes = new Set(sel.nodeIds);
  const delLinks = new Set(sel.linkIds);
  const orphans = new Set(graph.nodes.filter((n) => sel.containerId && n.zoneId === sel.containerId).map((n) => n.id));
  return rezone(
    {
      ...graph,
      nodes: graph.nodes.filter((n) => !delNodes.has(n.id)),
      links: graph.links.filter((l) => !delLinks.has(l.id) && !delNodes.has(l.sourceId) && !delNodes.has(l.targetId)),
      containers: graph.containers.filter((c) => c.id !== sel.containerId),
      annotations: graph.annotations.filter((a) => a.id !== sel.annotationId),
    },
    orphans
  );
}

/** Puts a second design to the right of the first. Names and addresses that are already taken get new values. */
export function mergeGraphs(graph: CanvasGraph, added: CanvasGraph, others: CanvasGraph[] = []): CanvasGraph {
  const suffix = newId('-m');
  const right = Math.max(0, ...graph.nodes.map((n) => n.x + n.width), ...graph.containers.map((c) => c.x + c.width));
  const xs = [...added.nodes, ...added.containers, ...added.annotations].map((o) => o.x);
  const dx = graph.nodes.length + graph.containers.length ? right + 120 - (xs.length ? Math.min(...xs) : 0) : 0;
  const names = new Set(graph.nodes.map((n) => n.name.toLowerCase()));
  const taken = usedAddresses([graph, ...others]);
  const pool = new AddressPool(new Set([...taken, ...usedAddresses([added])]));
  const clash = (...ips: string[]) => ips.some((ip) => ip && taken.has(bare(ip)));
  const zones = new Set(added.containers.map((c) => c.id));
  return {
    ...graph,
    nodes: [
      ...graph.nodes,
      ...added.nodes.map((n): NetworkNode => {
        const name = names.has(n.name.toLowerCase()) ? nextName(n.name, names) : n.name;
        names.add(name.toLowerCase());
        const ip = n.ipConfig;
        const fresh = clash(ip.mgmtIp, ip.mgmtIpv6, ip.loopbackIp, ip.signalingIp, ip.userPlaneIp) ? pool.node() : null;
        return {
          ...structuredClone(n),
          id: n.id + suffix,
          name,
          x: n.x + dx,
          zoneId: n.zoneId && zones.has(n.zoneId) ? n.zoneId + suffix : undefined,
          drillDownCanvasId: undefined,
          ipConfig: fresh ? { ...ip, ...fresh, userPlaneIp: ip.userPlaneIp ? fresh.userPlaneIp : '' } : { ...ip },
        };
      }),
    ],
    links: [
      ...graph.links,
      ...added.links.map((l) => ({ ...l, id: l.id + suffix, sourceId: l.sourceId + suffix, targetId: l.targetId + suffix, ...(clash(l.srcIp, l.dstIp) ? pool.link() : {}) })),
    ],
    containers: [...graph.containers, ...added.containers.map((c) => ({ ...structuredClone(c), id: c.id + suffix, x: c.x + dx, drillDownCanvasId: undefined }))],
    annotations: [...graph.annotations, ...added.annotations.map((a) => ({ ...a, id: a.id + suffix, x: a.x + dx }))],
  };
}

export interface GraphChange {
  id: string;
  kind: 'Node' | 'Link' | 'Zone' | 'Note';
  name: string;
  change: 'added' | 'removed' | 'changed';
  fields: Array<{ field: string; from: string; to: string }>;
}

/** Position on the canvas is left out: moving a box does not change the design. */
const PLACE = new Set(['id', 'x', 'y', 'width', 'height', 'sourcePort', 'targetPort', 'bendX', 'bendY']);

function flatten(o: object, path = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || (!path && PLACE.has(k))) continue;
    if (v && typeof v === 'object') flatten(v, k).forEach((x, y) => out.set(y, x));
    else out.set(path && /^\d+$/.test(path) ? `${path}.${k}` : k, String(v));
  }
  return out;
}

/** Every difference between two versions of a canvas, field by field. */
export function compareGraphs(before: CanvasGraph, after: CanvasGraph): GraphChange[] {
  const out: GraphChange[] = [];
  const run = <T extends { id: string }>(kind: GraphChange['kind'], a: T[], b: T[], name: (o: T, g: CanvasGraph) => string) => {
    const old = new Map(a.map((o) => [o.id, o]));
    const now = new Set(b.map((o) => o.id));
    for (const o of b) {
      const was = old.get(o.id);
      if (!was) {
        out.push({ id: o.id, kind, name: name(o, after), change: 'added', fields: [] });
        continue;
      }
      const [f, t] = [flatten(was), flatten(o)];
      const fields = [...new Set([...f.keys(), ...t.keys()])].filter((k) => (f.get(k) ?? '') !== (t.get(k) ?? '')).map((k) => ({ field: k, from: f.get(k) ?? '', to: t.get(k) ?? '' }));
      if (fields.length) out.push({ id: o.id, kind, name: name(o, after), change: 'changed', fields });
    }
    for (const o of a) if (!now.has(o.id)) out.push({ id: o.id, kind, name: name(o, before), change: 'removed', fields: [] });
  };
  const nameOf = (g: CanvasGraph, id: string) => g.nodes.find((n) => n.id === id)?.name ?? '?';
  run('Node', before.nodes, after.nodes, (n) => n.name);
  run('Link', before.links, after.links, (l, g) => `${nameOf(g, l.sourceId)} - ${l.interfaceName} - ${nameOf(g, l.targetId)}`);
  run('Zone', before.containers, after.containers, (c) => c.label);
  run('Note', before.annotations, after.annotations, (a) => a.text.slice(0, 40));
  return out;
}
