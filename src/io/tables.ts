import { CanvasGraph, NetworkContainer, NetworkLink, NetworkNode } from '../types/network';

/** One table of a report. PDF, PowerPoint, Markdown and HTML all print the same ones. */
export interface ReportTable {
  title: string;
  cols: Array<{ h: string; w: number }>;
  rows: string[][];
}

type Column<T> = { h: string; w: number; v: (o: T) => string | number | undefined };
const custom = (n: NetworkNode) => n.customFields.filter((f) => f.key || f.value).map((f) => `${f.key}: ${f.value}`).join('; ');
const both = (...v: Array<string | false>) => v.filter(Boolean).join(', ');

function table<T>(title: string, cols: Array<Column<T>>, items: T[]): ReportTable {
  return { title, cols: cols.map(({ h, w }) => ({ h, w })), rows: items.map((o) => cols.map((c) => String(c.v(o) ?? '').trim() || '-')) };
}

/** Every field of the design, in tables that fit an A4 landscape page. */
export function reportTables(graph: CanvasGraph): ReportTable[] {
  const { nodes, links, containers } = graph;
  const names = new Map(nodes.map((n) => [n.id, n.name]));
  const zones = new Map(containers.map((c) => [c.id, c.label]));
  const a = (l: NetworkLink) => names.get(l.sourceId);
  const b = (l: NetworkLink) => names.get(l.targetId);
  const cost = nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);
  const out = [
    table<NetworkNode>(`IP plan and element inventory · ${nodes.length} nodes · BOM estimate $${cost.toLocaleString('en-US')}`, [
      { h: 'Hostname', w: 17, v: (n) => n.name },
      { h: 'Type', w: 12, v: (n) => n.type },
      { h: 'Standard', w: 21, v: (n) => n.standardRef },
      { h: 'Deploy', w: 7, v: (n) => n.deployment },
      { h: 'Mgmt IP', w: 14, v: (n) => n.ipConfig.mgmtIp },
      { h: 'Loopback', w: 14, v: (n) => n.ipConfig.loopbackIp },
      { h: 'VRF', w: 14, v: (n) => n.ipConfig.vrf },
      { h: 'Redundancy', w: 10, v: (n) => n.specs.redundancy },
    ], nodes),
    table<NetworkNode>('Addressing details', [
      { h: 'Hostname', w: 17, v: (n) => n.name },
      { h: 'Mgmt IPv6', w: 17, v: (n) => n.ipConfig.mgmtIpv6 },
      { h: 'Signalling IP', w: 15, v: (n) => n.ipConfig.signalingIp },
      { h: 'User-plane IP', w: 15, v: (n) => n.ipConfig.userPlaneIp },
      { h: 'BGP ASN', w: 9, v: (n) => n.ipConfig.asn },
      { h: 'VLANs', w: 12, v: (n) => n.ipConfig.vlans },
      { h: 'S-NSSAI', w: 17, v: (n) => n.ipConfig.sliceSnssai },
    ], nodes),
    table<NetworkNode>('Hardware and sizing', [
      { h: 'Hostname', w: 15, v: (n) => n.name },
      { h: 'Vendor / Model', w: 18, v: (n) => [n.vendor, n.model].filter(Boolean).join(' / ') },
      { h: 'Status', w: 8, v: (n) => n.status },
      { h: 'Capacity', w: 11, v: (n) => n.specs.capacity },
      { h: 'Subs', w: 7, v: (n) => n.specs.subscribers },
      { h: 'vCPU', w: 6, v: (n) => n.specs.vcpu },
      { h: 'RAM GB', w: 7, v: (n) => n.specs.ramGb },
      { h: 'Disk TB', w: 7, v: (n) => n.specs.storageTb },
      { h: 'Acceleration', w: 17, v: (n) => both(n.specs.gpuSpec, n.specs.l1Accel, n.specs.rtKernel && 'PREEMPT_RT', n.specs.sriovDpdk && 'SR-IOV') },
      { h: 'NIC', w: 13, v: (n) => n.specs.nic },
      { h: 'Software', w: 10, v: (n) => n.specs.swVersion },
    ], nodes),
    table<NetworkNode>('Sites, racks and notes', [
      { h: 'Hostname', w: 15, v: (n) => n.name },
      { h: 'Zone', w: 15, v: (n) => zones.get(n.zoneId ?? '') },
      { h: 'Platform', w: 15, v: (n) => n.cloudPlatform },
      { h: 'Site / DC', w: 16, v: (n) => [n.specs.site, n.specs.dc].filter(Boolean).join(' / ') },
      { h: 'Rack', w: 14, v: (n) => n.specs.rackId && `${n.specs.rackId} U${n.specs.rackRu} (${n.specs.rackHeightU}U)` },
      { h: 'Sync class', w: 10, v: (n) => n.specs.ptpSyncClass },
      { h: 'Cost $', w: 9, v: (n) => (n.specs.unitCostUsd || 0).toLocaleString('en-US') },
      { h: 'Notes', w: 26, v: (n) => [n.notes, custom(n)].filter(Boolean).join('; ').replace(/\s+/g, ' ') },
    ], nodes),
    table<NetworkLink>(`Interface and link matrix · ${links.length} links`, [
      { h: 'Source', w: 16, v: a },
      { h: 'Interface', w: 15, v: (l) => l.interfaceName },
      { h: 'Target', w: 16, v: b },
      { h: 'Plane', w: 9, v: (l) => l.plane },
      { h: 'Protocol', w: 17, v: (l) => l.protocol },
      { h: 'Capacity', w: 11, v: (l) => l.capacity },
      { h: 'MTU', w: 7, v: (l) => l.mtu },
      { h: 'Latency ms', w: 9, v: (l) => l.latencyMs },
      { h: 'VLAN', w: 7, v: (l) => l.vlanId },
    ], links),
    table<NetworkLink>('Ports, addresses and media', [
      { h: 'Interface', w: 14, v: (l) => l.interfaceName },
      { h: 'Source port', w: 21, v: (l) => [a(l), l.srcPortName].filter(Boolean).join(' ') },
      { h: 'Source IP', w: 14, v: (l) => l.srcIp },
      { h: 'Target port', w: 21, v: (l) => [b(l), l.dstPortName].filter(Boolean).join(' ') },
      { h: 'Target IP', w: 14, v: (l) => l.dstIp },
      { h: 'VRF', w: 13, v: (l) => l.vrf },
      { h: 'Media', w: 11, v: (l) => l.media },
      { h: 'km', w: 6, v: (l) => l.distanceKm },
      { h: 'Budget dB', w: 7, v: (l) => l.opticalBudgetDb },
    ], links),
    table<NetworkLink>('Service levels and notes', [
      { h: 'Source', w: 15, v: a },
      { h: 'Interface', w: 14, v: (l) => l.interfaceName },
      { h: 'Target', w: 15, v: b },
      { h: 'Load %', w: 7, v: (l) => l.utilizationPct },
      { h: 'QoS', w: 11, v: (l) => l.qos },
      { h: 'Redundancy', w: 11, v: (l) => l.redundancy },
      { h: 'MEF service', w: 9, v: (l) => l.mefServiceType },
      { h: 'CIR Mbps', w: 8, v: (l) => l.mefCirMbps },
      { h: 'EIR Mbps', w: 8, v: (l) => l.mefEirMbps },
      { h: 'Notes', w: 20, v: (l) => l.notes.replace(/\s+/g, ' ') },
    ], links),
    table<NetworkContainer>('Zones', [
      { h: 'Zone', w: 20, v: (c) => c.label },
      { h: 'Type', w: 16, v: (c) => c.containerType },
      { h: 'Nodes', w: 6, v: (c) => nodes.filter((n) => n.zoneId === c.id).length },
      { h: 'Region', w: 12, v: (c) => c.metadata.region },
      { h: 'VRF', w: 13, v: (c) => c.metadata.vrf },
      { h: 'S-NSSAI', w: 14, v: (c) => c.metadata.snssai },
      { h: 'Cloud', w: 12, v: (c) => c.metadata.cloudVendor },
      { h: 'Compliance', w: 14, v: (c) => c.metadata.complianceProfile },
    ], containers),
  ];
  return out.filter((t) => t.rows.length);
}

/* ----------------------------------- CSV ---------------------------------- */

type Path = readonly ['' | 'ipConfig' | 'specs', string];
/** Column titles and the field each one holds. Export and import use the same list. */
export const NODE_CSV: Array<[string, Path]> = [
  ['Hostname', ['', 'name']], ['Type', ['', 'type']], ['Category', ['', 'category']], ['Standard', ['', 'standardRef']], ['Deployment', ['', 'deployment']], ['Vendor', ['', 'vendor']],
  ['Mgmt IP', ['ipConfig', 'mgmtIp']], ['Loopback IP', ['ipConfig', 'loopbackIp']], ['VRF', ['ipConfig', 'vrf']], ['VLAN', ['ipConfig', 'vlans']], ['Slice', ['ipConfig', 'sliceSnssai']],
  ['Capacity', ['specs', 'capacity']], ['Redundancy', ['specs', 'redundancy']], ['vCPU', ['specs', 'vcpu']], ['RAM GB', ['specs', 'ramGb']], ['Cost USD', ['specs', 'unitCostUsd']],
  ['Model', ['', 'model']], ['Status', ['', 'status']], ['Platform', ['', 'cloudPlatform']], ['Mgmt IPv6', ['ipConfig', 'mgmtIpv6']], ['Signaling IP', ['ipConfig', 'signalingIp']], ['User Plane IP', ['ipConfig', 'userPlaneIp']], ['ASN', ['ipConfig', 'asn']],
  ['Subscribers', ['specs', 'subscribers']], ['Storage TB', ['specs', 'storageTb']], ['GPU', ['specs', 'gpuSpec']], ['L1 Acceleration', ['specs', 'l1Accel']], ['RT Kernel', ['specs', 'rtKernel']], ['SR-IOV', ['specs', 'sriovDpdk']],
  ['PTP Class', ['specs', 'ptpSyncClass']], ['NIC', ['specs', 'nic']], ['Software', ['specs', 'swVersion']], ['Site', ['specs', 'site']], ['Data Center', ['specs', 'dc']], ['Rack', ['specs', 'rackId']], ['Start RU', ['specs', 'rackRu']], ['Height U', ['specs', 'rackHeightU']],
  ['Notes', ['', 'notes']],
];
export const LINK_CSV: Array<[string, keyof NetworkLink]> = [
  ['Interface', 'interfaceName'], ['Plane', 'plane'], ['Protocol', 'protocol'], ['Capacity', 'capacity'], ['Utilization %', 'utilizationPct'], ['MTU', 'mtu'], ['Latency ms', 'latencyMs'], ['Distance km', 'distanceKm'],
  ['Optical Budget dB', 'opticalBudgetDb'], ['Media', 'media'], ['QoS', 'qos'], ['Source Port', 'srcPortName'], ['Source IP', 'srcIp'], ['Target Port', 'dstPortName'], ['Target IP', 'dstIp'], ['VLAN', 'vlanId'], ['VRF', 'vrf'],
  ['Redundancy', 'redundancy'], ['MEF Type', 'mefServiceType'], ['CIR Mbps', 'mefCirMbps'], ['EIR Mbps', 'mefEirMbps'], ['Notes', 'notes'],
];

/** A leading = + or @ would run as a formula in a spreadsheet, so it gets an apostrophe, which the import removes. */
const cell = (v: unknown) => {
  const s = String(v ?? '');
  return `"${(/^[=+@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const sheet = (rows: unknown[][]) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');

export function nodesCsv(graph: CanvasGraph): string {
  const zones = new Map(graph.containers.map((c) => [c.id, c.label]));
  const get = (n: NetworkNode, [part, key]: Path) => ((part ? n[part] : n) as unknown as Record<string, unknown>)[key];
  return sheet([[...NODE_CSV.map(([h]) => h), 'Zone', 'Custom Fields'], ...graph.nodes.map((n) => [...NODE_CSV.map(([, p]) => get(n, p)), zones.get(n.zoneId ?? ''), custom(n)])]);
}

export function linksCsv(graph: CanvasGraph): string {
  const names = new Map(graph.nodes.map((n) => [n.id, n.name]));
  return sheet([['Source', 'Target', ...LINK_CSV.map(([h]) => h)], ...graph.links.map((l) => [names.get(l.sourceId), names.get(l.targetId), ...LINK_CSV.map(([, k]) => l[k])])]);
}
