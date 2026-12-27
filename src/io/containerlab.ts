import { CanvasGraph, NetworkNode } from '../types/network';

/** Elements that become a Nokia SR Linux node. Everything else becomes a small Linux host. */
const ROUTERS = new Set(['l2-switch', 'l3-switch', 'spine-sw', 'leaf-sw', 'p-router', 'pe-router', 'csg-router', 'agg-router', 'asbr-router', 'rr-router', 'dcgw', 'bng', 'tsn-bridge', 'fhgw', 'mef-demarc', 'sdwan-edge']);
const RADIO = /^(nr-uu|lte-uu|uu|um|nr uu|pc5|ntn|rf)\b/i;

export interface LabResult {
  yaml: string;
  routers: number;
  hosts: number;
  links: number;
  skipped: number;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const V4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\/(?:3[0-2]|[12]?\d)$/;
const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** A topology file for Containerlab: one container per node, one cable per link, with the planned addresses. */
export function buildContainerlab(graph: CanvasGraph, title: string): LabResult {
  const names = new Map<string, string>();
  const taken = new Set<string>();
  for (const n of graph.nodes) {
    const base = slug(n.name).slice(0, 40) || slug(n.type) || 'node';
    let s = base;
    for (let i = 2; taken.has(s); i++) s = `${base}-${i}`;
    taken.add(s);
    names.set(n.id, s);
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const isRouter = (n: NetworkNode) => ROUTERS.has(n.type);
  const ports = new Map<string, Array<{ port: string; ip: string; mtu: number; to: string }>>(graph.nodes.map((n) => [n.id, []]));
  const cables: string[] = [];
  let skipped = 0;
  for (const l of graph.links) {
    const [a, b] = [byId.get(l.sourceId), byId.get(l.targetId)];
    if (!a || !b || a === b || RADIO.test(l.interfaceName)) {
      skipped++;
      continue;
    }
    const plug = (n: NetworkNode, ip: string, to: NetworkNode) => {
      const list = ports.get(n.id)!;
      const port = isRouter(n) ? `e1-${list.length + 1}` : `eth${list.length + 1}`;
      list.push({ port, ip: V4.test(ip) ? ip : '', mtu: l.mtu, to: names.get(to.id)! });
      return `${names.get(n.id)}:${port}`;
    };
    const ends = [plug(a, l.srcIp, b), plug(b, l.dstIp, a)];
    cables.push(`    - endpoints: [${ends.map(quote).join(', ')}] # ${l.interfaceName.replace(/[\r\n]+/g, ' ')}`);
  }

  const out: string[] = [
    `# ${title.replace(/[\r\n]+/g, ' ')}`,
    '# Made by NetArch Studio Pro for Containerlab (https://containerlab.dev)',
    '# Start:  sudo containerlab deploy -t <this file>',
    '# Routers and switches run Nokia SR Linux. All other elements are plain Linux hosts that stand in for them:',
    '# they have the planned addresses, but not the real network function. Routing protocols are not configured.',
    `name: ${slug(title).slice(0, 40) || 'netarch-lab'}`,
    'topology:',
    '  kinds:',
    '    nokia_srlinux:',
    '      image: ghcr.io/nokia/srlinux:latest',
    '    linux:',
    '      image: ghcr.io/srl-labs/network-multitool:latest',
    '  nodes:',
  ];
  let routers = 0;
  for (const n of graph.nodes) {
    const list = ports.get(n.id)!;
    const router = isRouter(n);
    if (router) routers++;
    out.push(`    ${names.get(n.id)}:`, `      kind: ${router ? 'nokia_srlinux' : 'linux'}`);
    const loop = V4.test(n.ipConfig.loopbackIp) ? n.ipConfig.loopbackIp : '';
    if (router) {
      const cfg: string[] = [];
      for (const p of list) {
        const name = `ethernet-1/${p.port.slice(3)}`;
        cfg.push(`set / interface ${name} admin-state enable`, `set / interface ${name} description "to ${p.to}"`);
        if (!p.ip) continue;
        cfg.push(`set / interface ${name} subinterface 0 ipv4 admin-state enable`, `set / interface ${name} subinterface 0 ipv4 address ${p.ip}`, `set / network-instance default interface ${name}.0`);
      }
      if (loop) cfg.push('set / interface system0 admin-state enable', `set / interface system0 subinterface 0 ipv4 address ${loop}`, 'set / network-instance default interface system0.0');
      if (cfg.length) out.push('      startup-config: |', ...cfg.map((c) => `        ${c}`));
    } else {
      const cmd = list.filter((p) => p.ip).map((p) => `ip addr add ${p.ip} dev ${p.port}`);
      if (loop) cmd.push(`ip addr add ${loop} dev lo`);
      if (cmd.length) out.push('      exec:', ...cmd.map((c) => `        - ${c}`));
    }
  }
  if (cables.length) out.push('  links:', ...cables);
  return { yaml: out.join('\n') + '\n', routers, hosts: graph.nodes.length - routers, links: cables.length, skipped };
}
