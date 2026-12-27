import { ELEMENT_MAP } from '../data/library';
import { buildLinkFromImport, buildNodeFromImport } from '../io/importModel';
import { CanvasGraph, NetworkContainer, NetworkNode } from '../types/network';
import { runAutoIpam } from './ipam';
import { autoLayout } from './layout';
import { runAutoVlanVrf } from './workflows';

export type Technology = '5g-sa' | 'open-ran' | '4g' | 'private-5g' | 'ip-mpls';

export interface WizardAnswers {
  technology: Technology;
  /** Radio sites, or edge sites for an IP network. 1 to 12. */
  sites: number;
  /** Two transport paths, and 1+1 network functions. */
  redundant: boolean;
  /** 1, or 2 for a geo-redundant core. */
  coreSites: 1 | 2;
  voice: boolean;
  vendor: string;
}

export const TECHNOLOGIES: Array<{ id: Technology; label: string; hint: string; siteWord: string; core: boolean; voice: boolean }> = [
  { id: '5g-sa', label: '5G standalone', hint: 'gNodeB sites, transport and a 5G core', siteWord: 'Radio sites', core: true, voice: true },
  { id: 'open-ran', label: 'Open RAN 5G', hint: 'O-RU, O-DU, O-CU and RIC with a 5G core', siteWord: 'Radio sites', core: true, voice: true },
  { id: '4g', label: '4G LTE', hint: 'eNodeB sites, transport and EPC', siteWord: 'Radio sites', core: true, voice: true },
  { id: 'private-5g', label: 'Private 5G', hint: 'Indoor cells with a compact core on site', siteWord: 'Small cells', core: false, voice: false },
  { id: 'ip-mpls', label: 'IP/MPLS network', hint: 'Edge sites over a provider core', siteWord: 'Edge sites', core: false, voice: false },
];

const COLORS = { ran: '#10b981', transport: '#0ea5e9', core: '#a855f7', core2: '#7c3aed', ims: '#f59e0b', out: '#f97316', mgmt: '#64748b' };
const two = (i: number) => String(i).padStart(2, '0');

class Draft {
  graph: CanvasGraph;
  private seq = 0;
  constructor(name: string, private a: WizardAnswers) {
    this.graph = { id: 'root', name, nodes: [], links: [], containers: [], annotations: [] };
  }
  zone(id: string, label: string, color: string): string {
    const zone: NetworkContainer = { id, label, containerType: 'Domain Swimlane', x: this.graph.containers.length * 400, y: 0, width: 300, height: 400, color, metadata: {} };
    this.graph.containers.push(zone);
    return id;
  }
  node(zoneId: string, type: string, name: string, site: string, pair = this.a.redundant): NetworkNode {
    const n = buildNodeFromImport(`w${++this.seq}`, name, 0, this.seq * 10, type);
    const def = ELEMENT_MAP[type];
    n.zoneId = zoneId;
    n.vendor = this.a.vendor.trim() || 'Vendor-Neutral';
    n.notes = '';
    Object.assign(n.specs, { redundancy: pair ? '1+1' : 'Single', site, dc: site, swVersion: '', vcpu: def.defaultSpecs?.vcpu ?? (n.deployment === 'CNF' ? 16 : 0), ramGb: def.defaultSpecs?.ramGb ?? (n.deployment === 'CNF' ? 64 : 0) });
    this.graph.nodes.push(n);
    return n;
  }
  link(a: NetworkNode, b: NetworkNode, name: string, more: Record<string, unknown> = {}) {
    this.graph.links.push(buildLinkFromImport(`wl${++this.seq}`, a, b, { interfaceName: name, redundancy: this.a.redundant ? '1+1' : 'Single', ...more }));
  }
  finish(): CanvasGraph {
    return autoLayout(runAutoIpam(runAutoVlanVrf(this.graph)));
  }
}

const IP = { plane: 'User', protocol: 'IP/MPLS', capacity: '100 Gbps', mtu: 9000, dashed: false };

/** Aggregation and provider edge. Returns the routers that face the core. */
function transport(d: Draft, a: WizardAnswers, access: NetworkNode[], clocked: NetworkNode[]): NetworkNode[] {
  const z = d.zone('w-transport', 'Transport and Sync', COLORS.transport);
  const copies = a.redundant ? [1, 2] : [1];
  const agg = copies.map((i) => d.node(z, 'agg-router', `AGG-${two(i)}`, 'Transport'));
  const pe = copies.map((i) => d.node(z, 'pe-router', `PE-${two(i)}`, 'Transport'));
  access.forEach((n) => agg.forEach((g) => d.link(n, g, '25G BH', { ...IP, capacity: '25 Gbps' })));
  agg.forEach((g, i) => d.link(g, pe[i], '100G SRv6', { ...IP, protocol: 'SRv6' }));
  if (a.redundant) {
    d.link(agg[0], agg[1], '100G Ring', IP);
    d.link(pe[0], pe[1], '100G Ring', IP);
  }
  if (clocked.length) {
    const gm = copies.map((i) => d.node(z, 'ptp-gm', `PTP-GM-${two(i)}`, 'Transport'));
    gm.forEach((g, i) => d.link(g, agg[i], 'G.8275.1', { plane: 'Sync', protocol: 'IEEE 1588v2', capacity: '1 Gbps' }));
  }
  return pe;
}

function egress(d: Draft, a: WizardAnswers, from: NetworkNode[], iface: string) {
  const z = d.zone('w-out', 'External Networks', COLORS.out);
  const copies = a.redundant ? [1, 2] : [1];
  const fw = copies.map((i) => d.node(z, 'gi-fw', `N6-FW-${two(i)}`, 'Core-Site-01'));
  const br = copies.map((i) => d.node(z, 'asbr-router', `ASBR-${two(i)}`, 'Core-Site-01'));
  from.forEach((n) => fw.forEach((f) => d.link(n, f, iface, { capacity: '100 Gbps' })));
  fw.forEach((f, i) => d.link(f, br[i], 'Internet', { ...IP, protocol: 'IP', mtu: 1500 }));
  if (a.redundant) d.link(br[0], br[1], 'iBGP', { ...IP, protocol: 'iBGP' });
}

function core5g(d: Draft, a: WizardAnswers, pe: NetworkNode[]) {
  const amf: NetworkNode[] = [];
  const smf: NetworkNode[] = [];
  const upf: NetworkNode[] = [];
  const udm: NetworkNode[] = [];
  for (let s = 1; s <= a.coreSites; s++) {
    const z = d.zone(`w-core${s}`, a.coreSites > 1 ? `5G Core, site ${s}` : '5G Core', s > 1 ? COLORS.core2 : COLORS.core);
    const site = `Core-Site-${two(s)}`;
    const nf = (type: string, name: string) => d.node(z, type, `${name}-${two(s)}`, site);
    const [nrf, scp, nssf, m, f, pcf, ausf, u, p] = [nf('nrf', 'NRF'), nf('scp', 'SCP'), nf('nssf', 'NSSF'), nf('amf', 'AMF'), nf('smf', 'SMF'), nf('pcf', 'PCF'), nf('ausf', 'AUSF'), nf('udm', 'UDM'), nf('upf-psa', 'UPF')];
    d.link(scp, nrf, 'Nnrf');
    d.link(m, scp, 'HTTP/2', { plane: 'SBA', protocol: 'HTTP/2' });
    d.link(m, f, 'N11');
    d.link(m, ausf, 'N12');
    d.link(m, nssf, 'N22');
    d.link(ausf, u, 'N13');
    d.link(f, pcf, 'N7');
    d.link(f, p, 'N4 PFCP');
    d.link(f, u, 'N10');
    pe.forEach((r) => {
      d.link(r, m, 'N2 NGAP');
      d.link(r, p, 'N3 GTP-U');
    });
    amf.push(m);
    smf.push(f);
    upf.push(p);
    udm.push(u);
  }
  if (a.coreSites > 1) for (const [x, y] of [amf, smf, udm]) d.link(x, y, 'Geo sync', { plane: 'SBA', protocol: 'HTTP/2', redundancy: 'Geo-HA', dashed: true });
  return { amf, smf, upf, udm };
}

function ims(d: Draft, subscriberData: NetworkNode, policy: NetworkNode, iface: string) {
  const z = d.zone('w-ims', 'IMS Voice', COLORS.ims);
  const s = 'Core-Site-01';
  const [p, i, c, t] = [d.node(z, 'p-cscf', 'P-CSCF-01', s), d.node(z, 'i-cscf', 'I-CSCF-01', s), d.node(z, 's-cscf', 'S-CSCF-01', s), d.node(z, 'tas', 'TAS-01', s)];
  d.link(policy, p, iface, { plane: 'IMS', protocol: 'SIP' });
  d.link(p, i, 'Mw');
  d.link(i, c, 'Mw');
  d.link(c, t, 'ISC');
  d.link(c, subscriberData, 'Cx', { plane: 'IMS', protocol: 'Diameter' });
}

export function designName(a: WizardAnswers): string {
  const t = TECHNOLOGIES.find((x) => x.id === a.technology)!;
  return `${t.label}, ${a.sites} ${(a.sites === 1 ? t.siteWord.replace(/s$/, '') : t.siteWord).toLowerCase()}`;
}

/** Turns the answers into a complete, addressed and arranged first design. */
export function buildDesign(raw: WizardAnswers): CanvasGraph {
  const t = TECHNOLOGIES.find((x) => x.id === raw.technology)!;
  const a: WizardAnswers = { ...raw, sites: Math.max(1, Math.min(12, Math.round(raw.sites) || 1)), coreSites: t.core && raw.coreSites === 2 ? 2 : 1, voice: t.voice && raw.voice };
  const d = new Draft(designName(a), a);
  const sites = Array.from({ length: a.sites }, (_, i) => i + 1);
  const siteId = (i: number) => `Site-${two(i)}`;

  if (a.technology === 'ip-mpls') {
    const edge = d.zone('w-edge', 'Customer Edge', COLORS.ran);
    const access = d.zone('w-pe', 'Provider Edge', COLORS.transport);
    const middle = d.zone('w-p', 'Provider Core', COLORS.core);
    const p = (a.redundant ? [1, 2] : [1]).map((i) => d.node(middle, 'p-router', `P-${two(i)}`, `Core-Site-${two(i)}`));
    const rr = d.node(middle, 'rr-router', 'RR-01', 'Core-Site-01');
    if (a.redundant) d.link(p[0], p[1], '400G Core', { ...IP, capacity: '400 Gbps' });
    p.forEach((x) => d.link(x, rr, 'iBGP', { ...IP, plane: 'Control', protocol: 'MP-BGP', capacity: '10 Gbps', dashed: true }));
    for (const i of sites) {
      const pe = d.node(access, 'pe-router', `PE-${two(i)}`, siteId(i));
      const ce = d.node(edge, 'sdwan-edge', `CE-${two(i)}`, siteId(i), false);
      d.link(ce, pe, 'eBGP', { ...IP, protocol: 'eBGP', capacity: '10 Gbps', mtu: 1500 });
      p.forEach((x) => d.link(pe, x, '100G SRv6', { ...IP, protocol: 'SRv6' }));
    }
    return d.finish();
  }

  if (a.technology === 'private-5g') {
    const cells = d.zone('w-ran', 'Indoor Radio', COLORS.ran);
    const lan = d.zone('w-lan', 'Campus Network', COLORS.transport);
    const core = d.zone('w-core1', 'On-site 5G Core', COLORS.core);
    const sw = (a.redundant ? [1, 2] : [1]).map((i) => d.node(lan, 'l3-switch', `L3SW-${two(i)}`, 'Campus'));
    const gm = d.node(lan, 'ptp-gm', 'PTP-GM-01', 'Campus');
    sw.forEach((s) => d.link(gm, s, 'G.8275.1', { plane: 'Sync', protocol: 'IEEE 1588v2', capacity: '1 Gbps' }));
    if (a.redundant) d.link(sw[0], sw[1], 'LAG', { ...IP, protocol: 'LACP' });
    for (const i of sites) {
      const c = d.node(cells, 'gnb', `gNB-${two(i)}`, 'Campus', false);
      sw.forEach((s) => d.link(c, s, '10G LAN', { ...IP, protocol: 'Ethernet', capacity: '10 Gbps' }));
    }
    const nf = (type: string, name: string) => d.node(core, type, `${name}-01`, 'Campus');
    const [m, f, p, u, au, r, mec] = [nf('amf', 'AMF'), nf('smf', 'SMF'), nf('upf-edge', 'UPF-E'), nf('udm', 'UDM'), nf('ausf', 'AUSF'), nf('nrf', 'NRF'), nf('mec-host', 'MEC')];
    sw.forEach((s) => {
      d.link(s, m, 'N2 NGAP');
      d.link(s, p, 'N3 GTP-U');
    });
    d.link(m, f, 'N11');
    d.link(m, r, 'Nnrf');
    d.link(m, au, 'N12');
    d.link(au, u, 'N13');
    d.link(f, p, 'N4 PFCP');
    d.link(p, mec, 'N6');
    egress(d, a, [p], 'N6');
    return d.finish();
  }

  const ran = d.zone('w-ran', a.technology === 'open-ran' ? 'Open RAN Sites' : 'Radio Sites', COLORS.ran);
  const gateways: NetworkNode[] = [];
  const radios: NetworkNode[] = [];
  for (const i of sites) {
    const csg = d.node(ran, 'csg-router', `CSG-${two(i)}`, siteId(i), false);
    if (a.technology === 'open-ran') {
      const ru = d.node(ran, 'o-ru', `O-RU-${two(i)}`, siteId(i), false);
      const du = d.node(ran, 'o-du', `O-DU-${two(i)}`, siteId(i), false);
      d.link(ru, du, 'Open-FH 7.2x', { latencyMs: 0.08 });
      d.link(du, csg, 'Midhaul', { ...IP, capacity: '25 Gbps' });
      radios.push(du);
    } else {
      const bs = d.node(ran, a.technology === '4g' ? 'enb' : 'gnb', `${a.technology === '4g' ? 'eNB' : 'gNB'}-${two(i)}`, siteId(i), false);
      d.link(bs, csg, '25G BH', { ...IP, capacity: '25 Gbps' });
      radios.push(bs);
    }
    gateways.push(csg);
  }
  const pe = transport(d, a, gateways, a.technology === '4g' ? [] : radios);

  if (a.technology === '4g') {
    const users: NetworkNode[] = [];
    let first: { hss: NetworkNode; pcrf: NetworkNode } | null = null;
    const mmes: NetworkNode[] = [];
    for (let s = 1; s <= a.coreSites; s++) {
      const z = d.zone(`w-core${s}`, a.coreSites > 1 ? `EPC, site ${s}` : 'Evolved Packet Core', s > 1 ? COLORS.core2 : COLORS.core);
      const nf = (type: string, name: string) => d.node(z, type, `${name}-${two(s)}`, `Core-Site-${two(s)}`);
      const [m, h, sg, pg, pc] = [nf('mme', 'MME'), nf('hss', 'HSS'), nf('sgw', 'SGW'), nf('pgw', 'PGW'), nf('pcrf', 'PCRF')];
      pe.forEach((r) => {
        d.link(r, m, 'S1-MME');
        d.link(r, sg, 'S1-U');
      });
      d.link(m, h, 'S6a');
      d.link(m, sg, 'S11');
      d.link(sg, pg, 'S5/S8', { mtu: 1600 });
      d.link(pg, pc, 'Gx');
      users.push(pg);
      mmes.push(m);
      first ??= { hss: h, pcrf: pc };
    }
    if (a.coreSites > 1) d.link(mmes[0], mmes[1], 'S10');
    if (a.voice) ims(d, first!.hss, first!.pcrf, 'Rx');
    egress(d, a, users, 'SGi');
    return d.finish();
  }

  let attach = pe;
  if (a.technology === 'open-ran') {
    const z = d.zone('w-cu', 'O-CU and RIC', COLORS.mgmt);
    const nf = (type: string, name: string) => d.node(z, type, `${name}-01`, 'Core-Site-01');
    const [cp, up, near, non, smo] = [nf('o-cu-cp', 'O-CU-CP'), nf('o-cu-up', 'O-CU-UP'), nf('near-rt-ric', 'nRT-RIC'), nf('non-rt-ric', 'NonRT-RIC'), nf('smo', 'SMO')];
    pe.forEach((r) => {
      d.link(r, cp, 'F1-C');
      d.link(r, up, 'F1-U');
    });
    d.link(cp, up, 'E1');
    d.link(near, cp, 'E2');
    d.link(near, up, 'E2');
    d.link(non, near, 'A1');
    d.link(smo, non, 'O1');
    attach = [];
    const c = core5g(d, a, []);
    c.amf.forEach((m) => d.link(cp, m, 'N2 NGAP'));
    c.upf.forEach((p) => d.link(up, p, 'N3 GTP-U'));
    if (a.voice) ims(d, c.udm[0], d.graph.nodes.find((n) => n.type === 'pcf')!, 'N5');
    egress(d, a, c.upf, 'N6');
  } else {
    const c = core5g(d, a, attach);
    if (a.voice) ims(d, c.udm[0], d.graph.nodes.find((n) => n.type === 'pcf')!, 'N5');
    egress(d, a, c.upf, 'N6');
  }
  return d.finish();
}
