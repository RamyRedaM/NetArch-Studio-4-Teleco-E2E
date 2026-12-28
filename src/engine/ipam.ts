import { CanvasGraph, NetworkNode, NodeIpConfig } from '../types/network';

/** Usable host numbers per /24 in the generated plan: .10 to .249. */
const HOSTS = 240;
const FIRST = 10;

export type NodeAddresses = Pick<NodeIpConfig, 'mgmtIp' | 'mgmtIpv6' | 'loopbackIp' | 'signalingIp' | 'userPlaneIp'>;

/** The address set of slot n. Every slot gets a different one, up to 60,960 slots. */
export function addressesForSlot(slot: number): NodeAddresses {
  const net = Math.floor(slot / HOSTS);
  const host = FIRST + (slot % HOSTS);
  if (net > 253) throw new Error('The address plan is full: more than 60,960 elements in one project.');
  return {
    mgmtIp: `10.10.${net}.${host}/24`,
    mgmtIpv6: net ? `fd00:10:0:${net}::${host}/64` : `fd00:10::${host}/64`,
    loopbackIp: `10.255.${net}.${host}/32`,
    signalingIp: `10.20.${net + 1}.${host}/24`,
    userPlaneIp: `10.30.${net + 1}.${host}/24`,
  };
}

export const bare = (ip: string) => ip.trim().split('/')[0].toLowerCase();

/** Every address already in use on the given canvases. */
export function usedAddresses(graphs: CanvasGraph[]): Set<string> {
  const used = new Set<string>();
  const add = (v: string) => v && used.add(bare(v));
  for (const g of graphs) {
    for (const n of g.nodes) {
      const ip = n.ipConfig;
      [ip.mgmtIp, ip.mgmtIpv6, ip.loopbackIp, ip.signalingIp, ip.userPlaneIp].forEach(add);
    }
    for (const l of g.links) [l.srcIp, l.dstIp].forEach(add);
  }
  return used;
}

/** Hands out node address sets and /31 link pairs that are free, and reserves each one it gives. */
export class AddressPool {
  private slot = 0;
  private pair = 0;
  constructor(private used: Set<string> = new Set()) {}

  node(): NodeAddresses {
    for (;;) {
      const a = addressesForSlot(this.slot++);
      const all = Object.values(a).map(bare);
      if (all.some((v) => this.used.has(v))) continue;
      all.forEach((v) => this.used.add(v));
      return a;
    }
  }

  link(): { srcIp: string; dstIp: string } {
    for (;;) {
      const i = this.pair++;
      const third = Math.floor(i / 128);
      const base = 16 + Math.floor(third / 256);
      if (base > 31) throw new Error('The /31 link range is full.');
      const net = `172.${base}.${third % 256}`;
      const low = (i % 128) * 2;
      const [s, d] = [`${net}.${low}`, `${net}.${low + 1}`];
      if (this.used.has(s) || this.used.has(d)) continue;
      this.used.add(s).add(d);
      return { srcIp: `${s}/31`, dstIp: `${d}/31` };
    }
  }
}

const carriesUserPlane = (n: NetworkNode) =>
  !!n.ipConfig.userPlaneIp || n.category.includes('RAN') || n.type.includes('upf') || n.type.includes('pgw');

/**
 * Re-plans one canvas: unique management, loopback and signalling addresses plus /31 links.
 * Pass the project's other canvases so that drill-downs never reuse an address.
 */
export function runAutoIpam(graph: CanvasGraph, others: CanvasGraph[] = []): CanvasGraph {
  const pool = new AddressPool(usedAddresses(others));
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      const a = pool.node();
      return { ...n, ipConfig: { ...n.ipConfig, ...a, userPlaneIp: carriesUserPlane(n) ? a.userPlaneIp : '' } };
    }),
    links: graph.links.map((l) => ({ ...l, ...pool.link() })),
  };
}
