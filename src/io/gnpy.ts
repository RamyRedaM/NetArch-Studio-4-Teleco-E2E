import { CanvasGraph, NetworkLink, NetworkNode } from '../types/network';

const OPTICAL = new Set(['roadm', 'dwdm', 'otn-xc']);

export interface GnpyResult {
  topology: string;
  services: string;
  readme: string;
  sites: number;
  spans: number;
  requests: number;
}

/**
 * Topology and service files for GNPy, the open optical planning tool of the Telecom Infra Project.
 * Each DWDM, ROADM or OTN element becomes a ROADM with a transceiver, and each fibre becomes two spans, one per direction.
 */
export function buildGnpy(graph: CanvasGraph, title: string): GnpyResult {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const isOptical = (n?: NetworkNode): n is NetworkNode => !!n && OPTICAL.has(n.type);
  const fibres = graph.links.filter((l) => l.sourceId !== l.targetId && isOptical(byId.get(l.sourceId)) && isOptical(byId.get(l.targetId)));
  if (!fibres.length) throw new Error('There is no optical line to export. Connect at least two DWDM, ROADM or OTN elements.');
  const used = new Set(fibres.flatMap((l) => [l.sourceId, l.targetId]));
  const sites = graph.nodes.filter((n) => used.has(n.id));
  const names = new Map<string, string>();
  for (const n of sites) {
    let s = n.name.trim() || n.type;
    for (let i = 2; [...names.values()].includes(s); i++) s = `${n.name.trim()} ${i}`;
    names.set(n.id, s);
  }
  const place = (n: NetworkNode) => ({ location: { city: names.get(n.id)!, region: n.specs.site, latitude: 0, longitude: 0 } });
  const elements: object[] = [];
  const connections: Array<{ from_node: string; to_node: string }> = [];
  const join = (...path: string[]) => path.slice(1).forEach((to, i) => connections.push({ from_node: path[i], to_node: to }));
  for (const n of sites) {
    const s = names.get(n.id)!;
    elements.push({ uid: `trx ${s}`, type: 'Transceiver', metadata: place(n) }, { uid: `roadm ${s}`, type: 'Roadm', metadata: place(n) });
    join(`trx ${s}`, `roadm ${s}`);
    join(`roadm ${s}`, `trx ${s}`);
  }
  const span = (l: NetworkLink, i: number, a: NetworkNode, b: NetworkNode) => {
    const uid = `fiber (${names.get(a.id)} to ${names.get(b.id)}) ${i + 1}`;
    elements.push({ uid, type: 'Fiber', type_variety: 'SSMF', metadata: place(a), params: { length: Math.max(0.1, l.distanceKm || 0.1), length_units: 'km', loss_coef: 0.2, con_in: 0.5, con_out: 0.5 } });
    join(`roadm ${names.get(a.id)}`, uid, `roadm ${names.get(b.id)}`);
  };
  fibres.forEach((l, i) => {
    const [a, b] = [byId.get(l.sourceId)!, byId.get(l.targetId)!];
    span(l, i, a, b);
    span(l, i, b, a);
  });

  // One 100G request between every pair of sites that are connected, up to 60
  const near = new Map<string, string[]>(sites.map((n) => [n.id, []]));
  fibres.forEach((l) => (near.get(l.sourceId)!.push(l.targetId), near.get(l.targetId)!.push(l.sourceId)));
  const part = new Map<string, number>();
  sites.forEach((n, i) => {
    if (part.has(n.id)) return;
    const queue = [n.id];
    part.set(n.id, i);
    for (const id of queue) for (const o of near.get(id)!) if (!part.has(o)) (part.set(o, i), queue.push(o));
  });
  const pairs = sites.flatMap((a, i) => sites.slice(i + 1).filter((b) => part.get(a.id) === part.get(b.id)).map((b) => [a, b])).slice(0, 60);
  const requests = pairs.map(([a, b], i) => {
    const [src, dst] = [`trx ${names.get(a.id)}`, `trx ${names.get(b.id)}`];
    return {
      'request-id': String(i),
      source: src,
      destination: dst,
      'src-tp-id': src,
      'dst-tp-id': dst,
      bidirectional: false,
      'path-constraints': {
        'te-bandwidth': { technology: 'flexi-grid', trx_type: 'Voyager', trx_mode: null, 'effective-freq-slot': [{ N: null, M: null }], spacing: 50e9, 'max-nb-of-channel': null, 'output-power': null, path_bandwidth: 100e9 },
      },
    };
  });
  return {
    topology: JSON.stringify({ network_name: title, elements, connections }, null, 2),
    services: JSON.stringify({ 'path-request': requests, synchronization: [] }, null, 2),
    readme: `GNPy files from NetArch Studio Pro\n\n1. Install GNPy:   pip install gnpy\n2. Run:            gnpy-path-request topology.json services.json -o results.json\n\nGNPy adds the amplifiers itself and reports OSNR and GSNR for each path.\n\nWhat was assumed\n- Every DWDM, ROADM and OTN element is a ROADM with one transceiver.\n- Fibre is standard single mode (G.652) with 0.2 dB/km and 0.5 dB per connector. Lengths come from the link distance in the design.\n- Each request is 100 Gbit/s with the "Voyager" transceiver of the GNPy example library. Replace the library and transceiver with your vendor's data before you use the result.\n`,
    sites: sites.length,
    spans: fibres.length,
    requests: requests.length,
  };
}
