import {
  ArchitectureTemplate,
  CanvasGraph,
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  PortSide,
} from '../types/network';
import { tidyPorts } from '../engine/layout';
import { ELEMENT_MAP } from './library';
import { inferInterface, presetForName } from './interfaces';

let uidCounter = 1;
const nextId = (prefix: string) => `${prefix}-${uidCounter++}`;

function mkNode(
  id: string,
  type: string,
  name: string,
  x: number,
  y: number,
  overrides?: Partial<NetworkNode>
): NetworkNode {
  const nIdx = uidCounter++;
  const octet = (nIdx % 230) + 10;
  const sub = Math.floor(nIdx / 230) % 250;
  const def = ELEMENT_MAP[type] || ELEMENT_MAP['pe-router'];
  const n: NetworkNode = {
    id,
    type,
    category: def.category,
    name,
    vendor: overrides?.vendor ?? 'Vendor-Neutral',
    model: overrides?.model ?? def.shortCode,
    deployment: overrides?.deployment ?? def.defaultDeployment,
    cloudPlatform: overrides?.cloudPlatform ?? (def.defaultDeployment === 'CNF' ? 'Kubernetes Telco CaaS' : 'Hardware Chassis'),
    standardRef: def.standardRef,
    x,
    y,
    width: 112,
    height: 86,
    zoneId: overrides?.zoneId,
    drillDownCanvasId: overrides?.drillDownCanvasId,
    status: overrides?.status ?? 'Existing',
    ipConfig: {
      mgmtIp: `10.${10 + sub}.0.${octet}/24`,
      mgmtIpv6: `fd00:${10 + sub}::${octet}/64`,
      loopbackIp: `10.255.${sub}.${octet}/32`,
      signalingIp: `10.20.${1 + sub}.${octet}/24`,
      userPlaneIp: `10.30.${1 + sub}.${octet}/24`,
      asn: '64512',
      vrf: def.defaultPlane === 'SBA' ? 'VRF_5GC_SBA' : def.defaultPlane === 'IMS' ? 'VRF_IMS_VOICE' : def.defaultPlane === 'Sync' ? 'VRF_SYNC' : 'VRF_RAN_UP',
      vlans: def.defaultPlane === 'SBA' ? '210' : def.defaultPlane === 'IMS' ? '310' : '110',
      sliceSnssai: 'SST=1 (eMBB) / SD=000001',
      ...(overrides?.ipConfig ?? {}),
    },
    specs: {
      capacity: def.defaultSpecs?.capacity ?? '100 Gbps',
      subscribers: '500k',
      redundancy: def.defaultSpecs?.redundancy ?? '1+1',
      vcpu: def.defaultSpecs?.vcpu ?? (def.defaultDeployment === 'CNF' ? 24 : 0),
      ramGb: def.defaultSpecs?.ramGb ?? (def.defaultDeployment === 'CNF' ? 96 : 0),
      storageTb: def.defaultSpecs?.storageTb ?? 4,
      gpuSpec: def.defaultSpecs?.gpuSpec ?? '',
      l1Accel: def.defaultSpecs?.l1Accel ?? '',
      rtKernel: def.defaultSpecs?.rtKernel ?? false,
      sriovDpdk: def.defaultSpecs?.sriovDpdk ?? false,
      ptpSyncClass: def.defaultSpecs?.ptpSyncClass ?? 'G.8275.1',
      nic: '2x 100G QSFP28',
      swVersion: 'Rel-18.2',
      site: 'Region-1',
      dc: 'Core-DC-01',
      rackId: 'RACK-01',
      rackRu: ((nIdx * 4) % 34) + 2,
      rackHeightU: def.defaultSpecs?.rackHeightU ?? 2,
      unitCostUsd: def.defaultSpecs?.unitCostUsd ?? 18000,
      ...(overrides?.specs ?? {}),
    },
    notes: overrides?.notes ?? '',
    customFields: overrides?.customFields ?? [],
  };
  return n;
}

function mkZone(
  id: string,
  label: string,
  containerType: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  drillDownCanvasId?: string,
  metadata?: NetworkContainer['metadata']
): NetworkContainer {
  return {
    id,
    label,
    containerType,
    x,
    y,
    width,
    height,
    color,
    drillDownCanvasId,
    metadata: metadata ?? {},
  };
}

function mkLink(
  nodes: NetworkNode[],
  srcId: string,
  dstId: string,
  ifaceOverride?: string,
  sourcePort: PortSide = 'E',
  targetPort: PortSide = 'W',
  overrides?: Partial<NetworkLink>
): NetworkLink {
  const src = nodes.find((n) => n.id === srcId)!;
  const dst = nodes.find((n) => n.id === dstId)!;
  const preset = (ifaceOverride && presetForName(ifaceOverride)) || inferInterface(src, dst);
  return {
    id: nextId('lnk'),
    sourceId: srcId,
    sourcePort,
    targetId: dstId,
    targetPort,
    interfaceName: ifaceOverride ?? preset.name,
    plane: overrides?.plane ?? preset.plane,
    protocol: overrides?.protocol ?? preset.protocol,
    capacity: overrides?.capacity ?? preset.defaultCapacity,
    utilizationPct: overrides?.utilizationPct ?? 42,
    media: overrides?.media ?? 'SMF-28 Fiber',
    latencyMs: overrides?.latencyMs ?? preset.defaultLatencyMs,
    opticalBudgetDb: overrides?.opticalBudgetDb ?? 12.5,
    distanceKm: overrides?.distanceKm ?? 8,
    mtu: overrides?.mtu ?? preset.defaultMtu,
    qos: overrides?.qos ?? preset.qos,
    mefServiceType: overrides?.mefServiceType ?? 'E-Line',
    mefCirMbps: overrides?.mefCirMbps ?? 10000,
    mefEirMbps: overrides?.mefEirMbps ?? 10000,
    redundancy: overrides?.redundancy ?? '1+1 LACP',
    srcPortName: overrides?.srcPortName ?? 'et-0/0/1',
    srcIp: overrides?.srcIp ?? `172.16.${(uidCounter % 200) + 1}.1/31`,
    dstPortName: overrides?.dstPortName ?? 'et-0/0/2',
    dstIp: overrides?.dstIp ?? `172.16.${(uidCounter % 200) + 1}.0/31`,
    vlanId: overrides?.vlanId ?? '100',
    vrf: overrides?.vrf ?? dst.ipConfig.vrf,
    routing: overrides?.routing ?? 'orthogonal',
    arrow: overrides?.arrow ?? 'both',
    dashed: overrides?.dashed ?? preset.dashed,
    notes: overrides?.notes ?? '',
  };
}

function build5GSA(): { graph: CanvasGraph; subCanvases: Record<string, CanvasGraph> } {
  const containers = [
    mkZone('z-ran', '5G NR Access & Cell Site', 'Cell Site', 40, 80, 220, 420, '#10b981', undefined, { region: 'Metro-West' }),
    mkZone('z-tx', 'SRv6 Transport & Sync', 'VRF / Security Zone', 300, 80, 200, 420, '#0ea5e9', undefined, { vrf: 'VRF_RAN_CP/UP' }),
    mkZone('z-5gc', '5GC SBA Core DC (Double-click for LLD)', 'Data Center', 540, 60, 560, 460, '#a855f7', 'sub-5gc-dc', { region: 'Region-1', vrf: 'VRF_5GC_SBA', snssai: 'SST=1/SD=000001' }),
    mkZone('z-dn', 'External Data Network', 'VRF / Security Zone', 1140, 140, 200, 280, '#f97316', undefined, { vrf: 'VRF_N6_INET' }),
  ];

  const nodes = [
    mkNode('ue1', 'ue-phone', '5G UE Pool', 94, 150, { zoneId: 'z-ran', specs: { ...mkNode('tmp', 'ue-phone', '', 0, 0).specs, site: 'Field' } }),
    mkNode('gnb1', 'gnb', 'gNB-01', 94, 280, { zoneId: 'z-ran', specs: { ...mkNode('tmp', 'gnb', '', 0, 0).specs, site: 'Site-101', dc: 'Cell-Site-101', ptpSyncClass: 'G.8275.1' } }),
    mkNode('ptp1', 'ptp-gm', 'PTP-GM-01', 344, 140, { zoneId: 'z-tx', specs: { ...mkNode('tmp', 'ptp-gm', '', 0, 0).specs, site: 'Metro-Hub', dc: 'Agg-Hub-01', ptpSyncClass: 'ePRTC-A' } }),
    mkNode('csg1', 'csg-router', 'CSG-01', 344, 280, { zoneId: 'z-tx', specs: { ...mkNode('tmp', 'csg-router', '', 0, 0).specs, site: 'Site-101', dc: 'Agg-Hub-01' } }),
    mkNode('pe1', 'pe-router', 'PE-01', 344, 405, { zoneId: 'z-tx', specs: { ...mkNode('tmp', 'pe-router', '', 0, 0).specs, site: 'Region-1', dc: 'Core-DC-01' } }),
    mkNode('nrf1', 'nrf', 'NRF-01', 590, 120, { zoneId: 'z-5gc', ipConfig: { mgmtIp: '10.10.2.10/24', mgmtIpv6: 'fd00:2::10/64', loopbackIp: '10.255.2.10/32', signalingIp: '10.20.2.10/24', userPlaneIp: '', asn: '64512', vrf: 'VRF_5GC_SBA', vlans: '210', sliceSnssai: 'SST=1/SD=000001' } }),
    mkNode('scp1', 'scp', 'SCP-01', 760, 120, { zoneId: 'z-5gc' }),
    mkNode('nssf1', 'nssf', 'NSSF-01', 930, 120, { zoneId: 'z-5gc' }),
    mkNode('amf1', 'amf', 'AMF-01', 590, 250, { zoneId: 'z-5gc', ipConfig: { mgmtIp: '10.10.2.20/24', mgmtIpv6: 'fd00:2::20/64', loopbackIp: '10.255.2.20/32', signalingIp: '10.20.2.20/24', userPlaneIp: '', asn: '64512', vrf: 'VRF_5GC_SBA', vlans: '210', sliceSnssai: 'SST=1/SD=000001' } }),
    mkNode('smf1', 'smf', 'SMF-01', 760, 250, { zoneId: 'z-5gc' }),
    mkNode('pcf1', 'pcf', 'PCF-01', 930, 250, { zoneId: 'z-5gc' }),
    mkNode('ausf1', 'ausf', 'AUSF-01', 590, 390, { zoneId: 'z-5gc' }),
    mkNode('udm1', 'udm', 'UDM-01', 760, 390, { zoneId: 'z-5gc' }),
    mkNode('upf1', 'upf-psa', 'UPF-PSA-01', 930, 390, { zoneId: 'z-5gc', ipConfig: { mgmtIp: '10.10.3.10/24', mgmtIpv6: 'fd00:3::10/64', loopbackIp: '10.255.3.10/32', signalingIp: '10.20.3.10/24', userPlaneIp: '10.30.3.10/24', asn: '64512', vrf: 'VRF_RAN_UP', vlans: '310', sliceSnssai: 'SST=1/SD=000001' } }),
    mkNode('n6fw', 'gi-fw', 'N6-FW-01', 1184, 210, { zoneId: 'z-dn' }),
    mkNode('asbr1', 'asbr-router', 'ASBR-01', 1184, 330, { zoneId: 'z-dn' }),
  ];

  const links = [
    mkLink(nodes, 'ue1', 'gnb1', 'NR-Uu', 'S', 'N'),
    mkLink(nodes, 'gnb1', 'csg1', '25G BH', 'E', 'W'),
    mkLink(nodes, 'ptp1', 'csg1', 'G.8275.1', 'S', 'N', { plane: 'Sync', dashed: true }),
    mkLink(nodes, 'csg1', 'pe1', '100G SRv6', 'S', 'N'),
    mkLink(nodes, 'gnb1', 'amf1', 'N2 NGAP', 'E', 'W', { plane: 'Control', dashed: true }),
    mkLink(nodes, 'pe1', 'upf1', 'N3 GTP-U', 'E', 'S', { plane: 'User', mtu: 1600, capacity: '100 Gbps' }),
    mkLink(nodes, 'amf1', 'smf1', 'N11', 'E', 'W', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'smf1', 'pcf1', 'N7', 'E', 'W', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'nrf1', 'scp1', 'Nnrf', 'E', 'W', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'scp1', 'nssf1', 'N22', 'E', 'W', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'amf1', 'nrf1', 'Nnrf', 'N', 'S', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'smf1', 'scp1', 'HTTP/2', 'N', 'S', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'amf1', 'ausf1', 'N12', 'S', 'N', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'ausf1', 'udm1', 'N13', 'E', 'W', { plane: 'SBA', dashed: false }),
    mkLink(nodes, 'smf1', 'upf1', 'N4 PFCP', 'S', 'N', { plane: 'Control', dashed: true }),
    mkLink(nodes, 'upf1', 'n6fw', 'N6', 'E', 'W', { plane: 'User', capacity: '400 Gbps' }),
    mkLink(nodes, 'n6fw', 'asbr1', 'N6 Egress', 'S', 'N', { plane: 'User', capacity: '400 Gbps' }),
  ];

  // Drill-down LLD sub-canvas inside the 5GC Core DC container
  const subNodes = [
    mkNode('sub-dcgw1', 'dcgw', 'DCGW-01', 120, 140),
    mkNode('sub-sp1', 'spine-sw', 'SPINE-01', 340, 140),
    mkNode('sub-lf1', 'leaf-sw', 'LEAF-01', 560, 100),
    mkNode('sub-lf2', 'leaf-sw', 'LEAF-02', 560, 260),
    mkNode('sub-k8s', 'k8s-caas', 'K8S-5GC-01', 780, 100),
    mkNode('sub-bm', 'baremetal', 'WORKER-01', 780, 260),
    mkNode('sub-stor', 'storage-node', 'CEPH-01', 980, 180),
  ];
  const subLinks = [
    mkLink(subNodes, 'sub-dcgw1', 'sub-sp1', '400G EVPN'),
    mkLink(subNodes, 'sub-sp1', 'sub-lf1', '400G Clos'),
    mkLink(subNodes, 'sub-sp1', 'sub-lf2', '400G Clos'),
    mkLink(subNodes, 'sub-lf1', 'sub-k8s', '100G Multus'),
    mkLink(subNodes, 'sub-lf2', 'sub-bm', '100G SR-IOV'),
    mkLink(subNodes, 'sub-k8s', 'sub-stor', '100G NVMe'),
  ];

  return {
    graph: {
      id: 'root',
      name: '5G SA E2E HLD',
      containers,
      nodes,
      links,
      annotations: [
        { id: 'ann-1', x: 540, y: 22, text: '3GPP Rel-17 Service-Based Architecture (HTTP/2 mTLS)', fontSize: 12 },
      ],
    },
    subCanvases: {
      'sub-5gc-dc': {
        id: 'sub-5gc-dc',
        name: 'Region-1 Core DC — Fabric & K8s LLD',
        containers: [
          mkZone('sub-z-fab', 'Clos EVPN Leaf-Spine Fabric', 'Data Center', 80, 50, 620, 340, '#0ea5e9'),
          mkZone('sub-z-cmp', 'Telco K8s CaaS & Storage', 'K8s Namespace', 740, 50, 400, 340, '#6366f1'),
        ],
        nodes: subNodes,
        links: subLinks,
        annotations: [
          { id: 'sub-ann', x: 80, y: 14, text: 'Drill-down LLD inside Region-1 5GC Core DC', fontSize: 12 },
        ],
      },
    },
  };
}

function makeSimpleE2E(
  id: string,
  name: string,
  cols: Array<{ zone: string; color: string; items: Array<[string, string, string]> }>,
  edges: Array<[string, string, string?, PortSide?, PortSide?]>
): CanvasGraph {
  const containers: NetworkContainer[] = [];
  const nodes: NetworkNode[] = [];
  let cx = 40;
  cols.forEach((col, cIdx) => {
    const colWidth = 200;
    const colHeight = Math.max(240, col.items.length * 135 + 80);
    const zoneId = `${id}-z-${cIdx}`;
    containers.push(mkZone(zoneId, col.zone, 'Domain Swimlane', cx, 60, colWidth, colHeight, col.color));
    col.items.forEach(([nid, type, label], rIdx) => {
      nodes.push(mkNode(nid, type, label, cx + 44, 110 + rIdx * 135, { zoneId }));
    });
    cx += colWidth + 56;
  });
  const links: NetworkLink[] = edges
    .filter(([a, b]) => nodes.some((n) => n.id === a) && nodes.some((n) => n.id === b))
    .map(([a, b, iface, sp, tp]) => mkLink(nodes, a, b, iface, sp ?? 'E', tp ?? 'W'));

  return { id: 'root', name, containers, nodes, links, annotations: [] };
}

function withDemoFaults(graph: CanvasGraph, faults: Record<string, Partial<NetworkLink>>): CanvasGraph {
  return { ...graph, links: graph.links.map((l) => ({ ...l, ...(faults[l.interfaceName] ?? {}) })) };
}

/** The ready designs, with any link that would run behind another node moved to clear ports. */
export function createTemplates(): ArchitectureTemplate[] {
  return rawTemplates().map((t) => ({
    ...t,
    graph: tidyPorts(t.graph, true),
    subCanvases: t.subCanvases && Object.fromEntries(Object.entries(t.subCanvases).map(([k, g]) => [k, tidyPorts(g, true)])),
  }));
}

function rawTemplates(): ArchitectureTemplate[] {
  const sa5g = build5GSA();

  return [
    {
      id: 'tpl-2g',
      name: '2G GSM / GPRS / EDGE E2E',
      domain: 'Legacy Mobile',
      description: 'Classic GSM circuit-switched voice and GPRS/EDGE packet architecture.',
      standards: ['3GPP Rel-99'],
      graph: makeSimpleE2E(
        't2g',
        '2G GSM/GPRS E2E',
        [
          { zone: 'Access & BSS', color: '#94a3b8', items: [['t2-ue', 'ue-phone', 'GSM MS'], ['t2-bts', 'bts', 'BTS-01'], ['t2-bsc', 'bsc', 'BSC-01']] },
          { zone: 'CS Voice Core', color: '#a78bfa', items: [['t2-msc', 'msc-s', 'MSC-S/VLR'], ['t2-mgw', 'mgw', 'CS-MGW'], ['t2-gmsc', 'gmsc', 'GMSC-01']] },
          { zone: 'PS Data & HLR', color: '#38bdf8', items: [['t2-sgsn', 'sgsn', 'SGSN-01'], ['t2-ggsn', 'ggsn', 'GGSN-01'], ['t2-hlr', 'hlr', 'HLR/AuC']] },
        ],
        [
          ['t2-ue', 't2-bts', 'Um', 'S', 'N'],
          ['t2-bts', 't2-bsc', 'Abis', 'S', 'N'],
          ['t2-bsc', 't2-msc', 'A'],
          ['t2-msc', 't2-mgw', 'Mc', 'S', 'N'],
          ['t2-mgw', 't2-gmsc', 'Nb', 'S', 'N'],
          ['t2-bsc', 't2-sgsn', 'Gb'],
          ['t2-sgsn', 't2-ggsn', 'Gn', 'S', 'N'],
          ['t2-sgsn', 't2-hlr', 'Gr', 'S', 'N'],
          ['t2-msc', 't2-hlr', 'MAP'],
        ]
      ),
    },
    {
      id: 'tpl-3g',
      name: '3G UMTS / HSPA+ E2E',
      domain: 'Legacy Mobile',
      description: 'UMTS radio access with RNC soft-handover and converged CS/PS core.',
      standards: ['3GPP Rel-8'],
      graph: makeSimpleE2E(
        't3g',
        '3G UMTS E2E',
        [
          { zone: 'UTRAN Access', color: '#94a3b8', items: [['t3-ue', 'ue-phone', 'UMTS UE'], ['t3-nb', 'nodeb', 'NodeB-01'], ['t3-rnc', 'rnc', 'RNC-01']] },
          { zone: 'CS Core', color: '#a78bfa', items: [['t3-msc', 'msc-s', 'MSC-S-01'], ['t3-mgw', 'mgw', 'MGW-01']] },
          { zone: 'PS Core', color: '#38bdf8', items: [['t3-sgsn', 'sgsn', 'SGSN-01'], ['t3-ggsn', 'ggsn', 'GGSN-01'], ['t3-hlr', 'hlr', 'HLR-01']] },
        ],
        [
          ['t3-ue', 't3-nb', 'Uu', 'S', 'N'],
          ['t3-nb', 't3-rnc', 'Iub', 'S', 'N'],
          ['t3-rnc', 't3-msc', 'Iu-CS'],
          ['t3-msc', 't3-mgw', 'Mc', 'S', 'N'],
          ['t3-rnc', 't3-sgsn', 'Iu-PS'],
          ['t3-sgsn', 't3-ggsn', 'Gn', 'S', 'N'],
          ['t3-sgsn', 't3-hlr', 'Gr', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-4g',
      name: '4G LTE / EPC E2E Network',
      domain: '4G Mobile',
      description: 'CUPS-enabled 4G EPC with eNodeB, MME, SGW/PGW split, HSS, PCRF, and Gi-FW.',
      standards: ['3GPP Rel-14', 'IETF'],
      graph: makeSimpleE2E(
        't4g',
        '4G LTE EPC E2E',
        [
          { zone: 'E-UTRAN', color: '#38bdf8', items: [['t4-ue', 'ue-phone', 'LTE UE'], ['t4-enb', 'enb', 'eNB-01'], ['t4-das', 'ibs-das', 'IBS/DAS-01']] },
          { zone: 'Transport', color: '#0ea5e9', items: [['t4-csg', 'csg-router', 'CSG-01'], ['t4-pe', 'pe-router', 'PE-01']] },
          { zone: 'EPC Control', color: '#8b5cf6', items: [['t4-mme', 'mme', 'MME-01'], ['t4-hss', 'hss', 'HSS-01'], ['t4-pcrf', 'pcrf', 'PCRF-01']] },
          { zone: 'EPC CUPS', color: '#10b981', items: [['t4-sgwc', 'sgw-c', 'SGW-C-01'], ['t4-sgwu', 'sgw-u', 'SGW-U-01'], ['t4-pgwc', 'pgw-c', 'PGW-C-01'], ['t4-pgwu', 'pgw-u', 'PGW-U-01']] },
          { zone: 'SGi Egress', color: '#f97316', items: [['t4-fw', 'gi-fw', 'Gi-FW-01']] },
        ],
        [
          ['t4-ue', 't4-enb', 'LTE-Uu', 'S', 'N'],
          ['t4-enb', 't4-csg', 'S1 BH'],
          ['t4-csg', 't4-pe', '100G SR', 'S', 'N'],
          ['t4-enb', 't4-mme', 'S1-MME'],
          ['t4-mme', 't4-hss', 'S6a', 'S', 'N'],
          ['t4-mme', 't4-sgwc', 'S11'],
          ['t4-sgwc', 't4-sgwu', 'Sxa', 'S', 'N'],
          ['t4-pe', 't4-sgwu', 'S1-U'],
          ['t4-sgwc', 't4-pgwc', 'S5-C'],
          ['t4-sgwu', 't4-pgwu', 'S5-U'],
          ['t4-pgwc', 't4-pgwu', 'Sxb', 'S', 'N'],
          ['t4-pcrf', 't4-pgwc', 'Gx'],
          ['t4-pgwu', 't4-fw', 'SGi'],
        ]
      ),
    },
    {
      id: 'tpl-5g-nsa',
      name: '5G NSA (Option 3x EN-DC)',
      domain: '5G Transition',
      description: 'Dual-connectivity EN-DC with Master eNB, Secondary gNB, X2-U split, and EPC.',
      standards: ['3GPP Rel-15'],
      graph: makeSimpleE2E(
        'tnsa',
        '5G NSA Option 3x',
        [
          { zone: 'EN-DC Access', color: '#10b981', items: [['tn-ue', 'ue-phone', '5G UE'], ['tn-enb', 'enb', 'MeNB-01'], ['tn-gnb', 'gnb', 'SgNB-01']] },
          { zone: 'Transport', color: '#0ea5e9', items: [['tn-ptp', 'ptp-gm', 'PTP-GM-01'], ['tn-csg', 'csg-router', 'CSG-01']] },
          { zone: '4G EPC Core', color: '#8b5cf6', items: [['tn-mme', 'mme', 'MME-01'], ['tn-hss', 'hss', 'HSS-01'], ['tn-sgwu', 'sgw-u', 'SGW-U-01'], ['tn-pgwu', 'pgw-u', 'PGW-U-01']] },
        ],
        [
          ['tn-ue', 'tn-enb', 'LTE-Uu', 'S', 'N'],
          ['tn-enb', 'tn-gnb', 'X2-C/U', 'S', 'N'],
          ['tn-ptp', 'tn-csg', 'G.8275.1', 'S', 'N'],
          ['tn-gnb', 'tn-csg', '25G Backhaul'],
          ['tn-enb', 'tn-mme', 'S1-MME'],
          ['tn-mme', 'tn-hss', 'S6a', 'S', 'N'],
          ['tn-gnb', 'tn-sgwu', 'S1-U Split'],
          ['tn-sgwu', 'tn-pgwu', 'S5-U', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-5g-sa',
      name: '5G SA (3GPP SBA) E2E',
      domain: '5G Core & RAN',
      description: 'Full standalone 5G SBA core with NRF, SCP, NSSF, AMF/SMF/PCF/UDM, UPF, and drill-down DC LLD.',
      standards: ['3GPP Rel-17', 'ITU G.8275.1', 'IETF SRv6'],
      graph: sa5g.graph,
      subCanvases: sa5g.subCanvases,
    },
    {
      id: 'tpl-5g-adv',
      name: '5G-Advanced Slicing & Edge MEC',
      domain: '5G-Advanced',
      description: 'Multi-slice eMBB/URLLC/mMTC architecture with Local UL-CL UPF and ETSI Edge MEC.',
      standards: ['3GPP Rel-18', 'ETSI MEC'],
      graph: makeSimpleE2E(
        't5adv',
        '5G-Adv Slicing + MEC',
        [
          { zone: 'Verticals & RAN', color: '#10b981', items: [['ta-agv', 'agv', 'Factory AGV'], ['ta-xr', 'xr-glasses', 'XR Headset'], ['ta-gnb', 'gnb', 'gNB-Adv-01']] },
          { zone: 'Edge MEC Zone', color: '#059669', items: [['ta-upfe', 'upf-edge', 'UPF-Edge'], ['ta-mec', 'mec-host', 'MEC-Host'], ['ta-mep', 'mec-mep', 'MEP-01']] },
          { zone: '5GC Slicing', color: '#a855f7', items: [['ta-amf', 'amf', 'AMF-01'], ['ta-smf', 'smf', 'SMF-01'], ['ta-nssf', 'nssf', 'NSSF-01'], ['ta-nwdaf', 'nwdaf', 'NWDAF-01'], ['ta-nrf', 'nrf', 'NRF-01']] },
          { zone: 'PSA Core', color: '#0ea5e9', items: [['ta-upf', 'upf-psa', 'UPF-PSA'], ['ta-nef', 'nef', 'NEF-01'], ['ta-ptp', 'ptp-gm', 'PTP-GM-01']] },
        ],
        [
          ['ta-agv', 'ta-gnb', 'NR-Uu', 'S', 'N'],
          ['ta-gnb', 'ta-upfe', 'N3'],
          ['ta-upfe', 'ta-mec', 'N6-MEC', 'S', 'N'],
          ['ta-mec', 'ta-mep', 'Mp2', 'S', 'N'],
          ['ta-gnb', 'ta-amf', 'N2'],
          ['ta-amf', 'ta-smf', 'N11', 'S', 'N'],
          ['ta-amf', 'ta-nssf', 'N22', 'S', 'N'],
          ['ta-nssf', 'ta-nwdaf', 'Nnwdaf', 'S', 'N'],
          ['ta-smf', 'ta-upfe', 'N4'],
          ['ta-upfe', 'ta-upf', 'N9'],
          ['ta-mep', 'ta-nef', 'N33'],
          ['ta-amf', 'ta-nrf', 'Nnrf'],
          ['ta-ptp', 'ta-gnb', 'G.8275.1'],
        ]
      ),
    },
    {
      id: 'tpl-6g',
      name: '6G AI-Native, ISAC & NTN',
      domain: '6G IMT-2030',
      description: 'Future 6G architecture combining aNB, APF AI-Plane, ISAC sensing, RIS, LEO NTN, and Digital Twin.',
      standards: ['ITU IMT-2030', '3GPP Rel-20', 'AI-RAN'],
      graph: makeSimpleE2E(
        't6g',
        '6G AI-Native E2E',
        [
          { zone: 'NTN & Verticals', color: '#22d3ee', items: [['t6-leo', 'ntn-leo', 'LEO-Sat-01'], ['t6-ue', 'xr-glasses', '6G XR'], ['t6-ris', 'ris-panel', 'RIS-Panel']] },
          { zone: '6G AI-Native RAN', color: '#ec4899', items: [['t6-anb', 'anb', 'aNB-01'], ['t6-isac', 'isac-node', 'ISAC-01'], ['t6-dapp', 'dapp', 'dApp-RT']] },
          { zone: '6G AI Core', color: '#a21caf', items: [['t6-apf', 'apf', 'APF-01'], ['t6-sem', 'semantic-gw', 'SEM-GW'], ['t6-dtnc', 'dtnc', 'DTNC-01']] },
          { zone: 'AI-RAN Orch', color: '#db2777', items: [['t6-orch', 'ai-ran-orch', 'AI-ORCH'], ['t6-gpu', 'ai-shared-gpu', 'AI-GPU-01']] },
        ],
        [
          ['t6-leo', 't6-anb', 'NTN-SRI'],
          ['t6-ue', 't6-anb', '6G-Uu'],
          ['t6-ris', 't6-anb', 'RIS-Ctrl'],
          ['t6-anb', 't6-isac', 'ISAC-Ref', 'S', 'N'],
          ['t6-anb', 't6-apf', 'Nai'],
          ['t6-apf', 't6-sem', 'Semantic', 'S', 'N'],
          ['t6-apf', 't6-dtnc', 'DT-Sync', 'S', 'N'],
          ['t6-dapp', 't6-gpu', 'dApp-RT'],
          ['t6-dtnc', 't6-orch', 'DT-Sync'],
          ['t6-orch', 't6-gpu', 'AI-Tensor-Sync', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-4g-oran',
      name: '4G Open RAN (Split 7.2x)',
      domain: 'Open RAN',
      description: '4G Open Fronthaul 7.2x with FHGW, PTP Grandmaster, O-eNB, SMO/RIC, and EPC.',
      standards: ['O-RAN', 'IEEE 802.1CM', 'ITU G.8275.1'],
      graph: makeSimpleE2E(
        't4o',
        '4G Open RAN',
        [
          { zone: 'Open Radio Site', color: '#14b8a6', items: [['o4-ru', 'o-ru', 'O-RU-01'], ['o4-fh', 'fhgw', 'FHGW-01'], ['o4-ptp', 'ptp-gm', 'PTP-GM-01']] },
          { zone: 'O-Cloud / O-eNB', color: '#0d9488', items: [['o4-enb', 'o-enb', 'O-eNB-01'], ['o4-ric', 'near-rt-ric', 'nRT-RIC'], ['o4-smo', 'smo', 'SMO-01']] },
          { zone: '4G EPC', color: '#6366f1', items: [['o4-mme', 'mme', 'MME-01'], ['o4-sgwu', 'sgw-u', 'SGW-U-01'], ['o4-hss', 'hss', 'HSS-01']] },
        ],
        [
          ['o4-ru', 'o4-fh', 'Open-FH 7.2x', 'S', 'N'],
          ['o4-ptp', 'o4-fh', 'G.8275.1', 'N', 'S'],
          ['o4-fh', 'o4-enb', '25G eCPRI'],
          ['o4-enb', 'o4-ric', 'E2', 'S', 'N'],
          ['o4-ric', 'o4-smo', 'A1', 'S', 'N'],
          ['o4-enb', 'o4-mme', 'S1-MME'],
          ['o4-enb', 'o4-sgwu', 'S1-U'],
          ['o4-mme', 'o4-hss', 'S6a', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-5g-oran',
      name: '5G Open RAN (Disaggregated)',
      domain: 'Open RAN',
      description: 'Full O-RAN Alliance 5G stack: O-RU, TSN 802.1CM, O-DU/CU-CP/CU-UP, Near-RT/Non-RT RIC, SMO & 5GC.',
      standards: ['O-RAN', '3GPP', 'IEEE 802.1CM', 'ITU G.8275.1'],
      graph: makeSimpleE2E(
        't5o',
        '5G Open RAN E2E',
        [
          { zone: 'Cell Site (O-RU)', color: '#14b8a6', items: [['o5-ru', 'o-ru', 'O-RU-01'], ['o5-tsn', 'tsn-bridge', 'TSN-SW-01'], ['o5-ptp', 'ptp-gm', 'PTP-GM-01']] },
          { zone: 'O-Cloud RAN', color: '#0ea5e9', items: [['o5-du', 'o-du', 'O-DU-01'], ['o5-cucp', 'o-cu-cp', 'O-CU-CP'], ['o5-cuup', 'o-cu-up', 'O-CU-UP'], ['o5-ocl', 'o-cloud', 'O-Cloud-01']] },
          { zone: 'RIC & SMO', color: '#10b981', items: [['o5-nrt', 'near-rt-ric', 'nRT-RIC'], ['o5-non', 'non-rt-ric', 'NonRT-RIC'], ['o5-smo', 'smo', 'SMO-01']] },
          { zone: '5GC Anchor', color: '#a855f7', items: [['o5-amf', 'amf', 'AMF-01'], ['o5-smf', 'smf', 'SMF-01'], ['o5-upf', 'upf-psa', 'UPF-01'], ['o5-nrf', 'nrf', 'NRF-01']] },
        ],
        [
          ['o5-ru', 'o5-tsn', 'Open-FH 7.2x', 'S', 'N'],
          ['o5-ptp', 'o5-tsn', 'G.8275.1', 'N', 'S'],
          ['o5-tsn', 'o5-du', 'Open-FH 7.2x'],
          ['o5-du', 'o5-cucp', 'F1-C', 'S', 'N'],
          ['o5-du', 'o5-cuup', 'F1-U', 'S', 'N'],
          ['o5-du', 'o5-nrt', 'E2'],
          ['o5-nrt', 'o5-non', 'A1', 'S', 'N'],
          ['o5-non', 'o5-smo', 'R1', 'S', 'N'],
          ['o5-smo', 'o5-ocl', 'O2-IMS'],
          ['o5-cucp', 'o5-cuup', 'E1', 'S', 'N'],
          ['o5-cucp', 'o5-amf', 'N2'],
          ['o5-cuup', 'o5-upf', 'N3'],
          ['o5-amf', 'o5-smf', 'N11', 'S', 'N'],
          ['o5-smf', 'o5-upf', 'N4', 'S', 'N'],
          ['o5-amf', 'o5-nrf', 'Nnrf'],
        ]
      ),
    },
    {
      id: 'tpl-volte',
      name: 'VoLTE E2E Voice Architecture',
      domain: 'Voice / IMS',
      description: 'GSMA IR.92 VoLTE architecture uniting 4G EPC, A-SBC, P/I/S-CSCF, TAS, MRFP, and PSTN breakout.',
      standards: ['3GPP TS 23.228', 'GSMA IR.92'],
      graph: makeSimpleE2E(
        'tvl',
        'VoLTE E2E IMS',
        [
          { zone: 'LTE / EPC', color: '#38bdf8', items: [['vl-enb', 'enb', 'eNB-01'], ['vl-mme', 'mme', 'MME-01'], ['vl-pgw', 'pgw-c', 'PGW-C'], ['vl-pcrf', 'pcrf', 'PCRF-01']] },
          { zone: 'IMS Edge & CSCF', color: '#f59e0b', items: [['vl-asbc', 'a-sbc', 'A-SBC-01'], ['vl-p', 'p-cscf', 'P-CSCF'], ['vl-i', 'i-cscf', 'I-CSCF'], ['vl-s', 's-cscf', 'S-CSCF']] },
          { zone: 'Services & DB', color: '#d97706', items: [['vl-tas', 'tas', 'TAS-MMTel'], ['vl-scc', 'scc-as', 'SCC-AS'], ['vl-hss', 'hss', 'HSS-01']] },
          { zone: 'Interconnect', color: '#ea580c', items: [['vl-bgcf', 'bgcf', 'BGCF-01'], ['vl-mgcf', 'mgcf', 'MGCF-01'], ['vl-ibcf', 'ibcf', 'IBCF-01']] },
        ],
        [
          ['vl-enb', 'vl-mme', 'S1-MME', 'S', 'N'],
          ['vl-mme', 'vl-hss', 'S6a'],
          ['vl-pcrf', 'vl-pgw', 'Gx', 'N', 'S'],
          ['vl-asbc', 'vl-p', 'Gm', 'S', 'N'],
          ['vl-p', 'vl-pcrf', 'Rx'],
          ['vl-p', 'vl-s', 'Mw', 'S', 'N'],
          ['vl-i', 'vl-s', 'Mw', 'S', 'N'],
          ['vl-s', 'vl-tas', 'ISC'],
          ['vl-s', 'vl-scc', 'ISC'],
          ['vl-s', 'vl-hss', 'Cx'],
          ['vl-tas', 'vl-hss', 'Sh', 'S', 'N'],
          ['vl-s', 'vl-bgcf', 'Mi'],
          ['vl-bgcf', 'vl-mgcf', 'Mj', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-vonr',
      name: 'VoNR E2E + N26 EPS Fallback',
      domain: 'Voice / IMS',
      description: 'Native 5G SA voice over NR with PCF N5 policy, N26 EPS fallback to MME, and full IMS core.',
      standards: ['3GPP Rel-16+', 'GSMA NG.114'],
      graph: makeSimpleE2E(
        'tvn',
        'VoNR E2E + N26',
        [
          { zone: '5G SA & Fallback', color: '#10b981', items: [['vn-gnb', 'gnb', 'gNB-01'], ['vn-amf', 'amf', 'AMF-01'], ['vn-mme', 'mme', 'MME-FB'], ['vn-smf', 'smf', 'SMF-01'], ['vn-upf', 'upf-psa', 'UPF-01'], ['vn-ptp', 'ptp-gm', 'PTP-GM-01']] },
          { zone: 'Policy & SBA', color: '#a855f7', items: [['vn-pcf', 'pcf', 'PCF-01'], ['vn-nrf', 'nrf', 'NRF-01'], ['vn-udm', 'udm', 'UDM/HSS']] },
          { zone: 'IMS Voice Core', color: '#f59e0b', items: [['vn-p', 'p-cscf', 'P-CSCF'], ['vn-s', 's-cscf', 'S-CSCF'], ['vn-tas', 'tas', 'TAS-01'], ['vn-enum', 'enum-li', 'ENUM/LI']] },
          { zone: 'Peer Interconnect', color: '#ea580c', items: [['vn-isbc', 'i-sbc', 'I-SBC-01']] },
        ],
        [
          ['vn-ptp', 'vn-gnb', 'G.8275.1', 'W', 'W'],
          ['vn-gnb', 'vn-amf', 'N2', 'S', 'N'],
          ['vn-amf', 'vn-mme', 'N26', 'S', 'N'],
          ['vn-amf', 'vn-smf', 'N11', 'S', 'N'],
          ['vn-smf', 'vn-upf', 'N4', 'S', 'N'],
          ['vn-gnb', 'vn-upf', 'N3'],
          ['vn-amf', 'vn-nrf', 'Nnrf'],
          ['vn-smf', 'vn-pcf', 'N7'],
          ['vn-p', 'vn-pcf', 'N5'],
          ['vn-p', 'vn-s', 'Mw', 'S', 'N'],
          ['vn-s', 'vn-tas', 'ISC', 'S', 'N'],
          ['vn-s', 'vn-enum', 'ENUM', 'S', 'N'],
          ['vn-s', 'vn-udm', 'Cx'],
          ['vn-s', 'vn-isbc', 'Mx'],
        ]
      ),
    },
    {
      id: 'tpl-ip-mpls',
      name: 'IP/MPLS & SRv6 Transport',
      domain: 'IP / Optical',
      description: 'End-to-end carrier mobile backhaul and backbone with CSG, AGG, PE, Core P, RR, 400G DWDM, and DCGW.',
      standards: ['IETF SRv6', 'ITU G.709', 'MEF 3.0'],
      graph: makeSimpleE2E(
        'tip',
        'IP/MPLS & SRv6',
        [
          { zone: 'Access Ring', color: '#38bdf8', items: [['ip-csg', 'csg-router', 'CSG-01'], ['ip-ptp', 'ptp-gm', 'PTP-GM-01'], ['ip-agg', 'agg-router', 'AGG-01']] },
          { zone: 'Metro & Core P', color: '#0284c7', items: [['ip-pe', 'pe-router', 'PE-01'], ['ip-p', 'p-router', 'P-CORE-01'], ['ip-rr', 'rr-router', 'RR-01']] },
          { zone: 'Optical DWDM', color: '#f97316', items: [['ip-dw', 'dwdm', 'DWDM-01'], ['ip-rd', 'roadm', 'ROADM-01']] },
          { zone: 'DC Fabric', color: '#6366f1', items: [['ip-dcgw', 'dcgw', 'DCGW-01'], ['ip-sp', 'spine-sw', 'SPINE-01'], ['ip-lf', 'leaf-sw', 'LEAF-01']] },
        ],
        [
          ['ip-ptp', 'ip-csg', 'G.8275.1', 'N', 'S'],
          ['ip-csg', 'ip-agg', '25G SRv6', 'S', 'N'],
          ['ip-agg', 'ip-pe', '100G SRv6'],
          ['ip-pe', 'ip-p', '400G SRv6', 'S', 'N'],
          ['ip-pe', 'ip-rr', 'iBGP RR'],
          ['ip-p', 'ip-dw', '400G Client'],
          ['ip-dw', 'ip-rd', 'DWDM 400G λ', 'S', 'N'],
          ['ip-rd', 'ip-dcgw', '400G SRv6'],
          ['ip-dcgw', 'ip-sp', '400G EVPN', 'S', 'N'],
          ['ip-sp', 'ip-lf', '400G Clos', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-telco-cloud',
      name: 'Telco Cloud NFV & K8s CNF',
      domain: 'Telco Cloud',
      description: 'ETSI NFV MANO coupled with Kubernetes CaaS, SR-IOV/DPDK bare-metal, Ceph storage, and GitOps.',
      standards: ['ETSI NFV', 'CNCF', 'O-RAN O2'],
      graph: makeSimpleE2E(
        'tcld',
        'Telco Cloud NFV/K8s',
        [
          { zone: 'OSS & MANO', color: '#8b5cf6', items: [['tc-oss', 'oss-bss', 'OSS/BSS'], ['tc-nfvo', 'nfvo', 'NFVO-01'], ['tc-vnfm', 'vnfm', 'VNFM-01'], ['tc-vim', 'vim', 'VIM-01']] },
          { zone: 'CaaS & GitOps', color: '#3b82f6', items: [['tc-k8s', 'k8s-caas', 'K8S-CaaS'], ['tc-cnf', 'cnf-pod', 'CNF-Pod'], ['tc-git', 'gitops-obs', 'GitOps/Obs']] },
          { zone: 'HW Infrastructure', color: '#64748b', items: [['tc-bm', 'baremetal', 'BM-SRV-01'], ['tc-sto', 'storage-node', 'CEPH-01'], ['tc-lf', 'leaf-sw', 'LEAF-01']] },
        ],
        [
          ['tc-oss', 'tc-nfvo', 'Os-Ma-nfvo', 'S', 'N'],
          ['tc-nfvo', 'tc-vnfm', 'Or-Vnfm', 'S', 'N'],
          ['tc-nfvo', 'tc-vim', 'Or-Vi', 'S', 'N'],
          ['tc-vnfm', 'tc-cnf', 'Ve-Vnfm'],
          ['tc-k8s', 'tc-cnf', 'O2-DMS', 'S', 'N'],
          ['tc-git', 'tc-k8s', 'GitOps', 'N', 'S'],
          ['tc-vim', 'tc-bm', 'Nf-Vi'],
          ['tc-bm', 'tc-sto', 'NVMe-oF', 'S', 'N'],
          ['tc-bm', 'tc-lf', '25G SR-IOV', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-private-5g',
      name: 'Private 5G Campus + DAS',
      domain: 'Enterprise 5G',
      description: 'Dedicated NPN 5G campus serving AGVs and sensors via IBS/DAS, compact 5GC, Edge MEC, and SD-WAN.',
      standards: ['3GPP NPN', 'ETSI MEC', 'MEF 70.1'],
      graph: makeSimpleE2E(
        'tp5',
        'Private 5G Campus',
        [
          { zone: 'Campus Floor', color: '#22c55e', items: [['p5-agv', 'agv', 'Factory AGV'], ['p5-iot', 'iot-sensor', 'RedCap'], ['p5-ant', 'das-ant', 'DAS Ant']] },
          { zone: 'Indoor Radio', color: '#0ea5e9', items: [['p5-das', 'ibs-das', 'IBS/DAS'], ['p5-sc', 'small-cell', '5G SmallCell'], ['p5-sw', 'l3-switch', 'Campus L3']] },
          { zone: 'Compact 5GC + MEC', color: '#10b981', items: [['p5-amf', 'amf', 'AMF/SMF'], ['p5-upf', 'upf-edge', 'Local UPF'], ['p5-mec', 'mec-host', 'Edge MEC'], ['p5-nrf', 'nrf', 'NRF-01']] },
          { zone: 'Enterprise IT', color: '#0d9488', items: [['p5-fw', 'ngfw', 'NGFW-01'], ['p5-sdw', 'sdwan-edge', 'SD-WAN'], ['p5-cld', 'public-cloud', 'Public Cloud']] },
        ],
        [
          ['p5-agv', 'p5-sc', 'NR-Uu'],
          ['p5-ant', 'p5-das', 'Coax/RF'],
          ['p5-sc', 'p5-sw', '10G PoE++', 'S', 'N'],
          ['p5-sw', 'p5-upf', 'N3'],
          ['p5-upf', 'p5-mec', 'N6-MEC', 'S', 'N'],
          ['p5-amf', 'p5-upf', 'N4', 'S', 'N'],
          ['p5-amf', 'p5-nrf', 'Nnrf', 'E', 'E'],
          ['p5-mec', 'p5-fw', '10G LAN'],
          ['p5-fw', 'p5-sdw', 'IPsec', 'S', 'N'],
          ['p5-sdw', 'p5-cld', 'MEF 70.1', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-ai-ran',
      name: 'AI-RAN & Cloud-RAN Shared GPU',
      domain: 'AI-RAN / C-RAN',
      description: 'MIG/SR-IOV shared GPU nodes running AI-for-RAN dApps, L1 PHY, and AI-on-RAN Edge LLM alongside C-RAN pool.',
      standards: ['AI-RAN Alliance', 'O-RAN', 'Cloud-RAN'],
      graph: makeSimpleE2E(
        'tair',
        'AI-RAN Shared GPU',
        [
          { zone: 'Cell Site', color: '#14b8a6', items: [['ar-ru', 'o-ru', 'O-RU-01'], ['ar-fh', 'tsn-bridge', 'TSN-SW-01'], ['ar-ptp', 'ptp-gm', 'PTP-GM-01']] },
          { zone: 'AI-and-RAN Pool', color: '#ec4899', items: [['ar-gpu', 'ai-shared-gpu', 'AI-GPU-01'], ['ar-dapp', 'dapp', 'dApp-RT'], ['ar-cran', 'cran-pool', 'C-RAN Pool']] },
          { zone: 'Orchestration', color: '#db2777', items: [['ar-orch', 'ai-ran-orch', 'AI-ORCH'], ['ar-ric', 'near-rt-ric', 'nRT-RIC'], ['ar-mec', 'mec-host', 'AI-on-RAN']] },
        ],
        [
          ['ar-ru', 'ar-fh', 'Open-FH 7.2x', 'S', 'N'],
          ['ar-ptp', 'ar-fh', 'G.8275.1', 'N', 'S'],
          ['ar-fh', 'ar-gpu', '25G eCPRI'],
          ['ar-gpu', 'ar-dapp', 'dApp-RT', 'S', 'N'],
          ['ar-gpu', 'ar-cran', '400G RoCE', 'S', 'N'],
          ['ar-dapp', 'ar-ric', 'E2'],
          ['ar-gpu', 'ar-orch', 'AI-Tensor-Sync'],
          ['ar-orch', 'ar-mec', 'O2 / LLM', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-vran-anyran',
      name: 'vRAN & AnyRAN Multi-Cloud',
      domain: 'vRAN / AnyRAN',
      description: 'Hardware-accelerated vDU (PREEMPT_RT + Inline FEC) with portable vCU across OpenShift, AWS/Azure, and Classic RAN.',
      standards: ['vRAN', 'AnyRAN', 'O-RAN O2'],
      graph: makeSimpleE2E(
        'tvr',
        'vRAN & AnyRAN',
        [
          { zone: 'Radio Units', color: '#0ea5e9', items: [['vr-ru', 'o-ru', 'O-RU-01'], ['vr-gnb', 'gnb', 'Classic gNB'], ['vr-ptp', 'ptp-gm', 'PTP-GM-01']] },
          { zone: 'vRAN COTS RT', color: '#0284c7', items: [['vr-vdu', 'vdu', 'vDU-RT-01'], ['vr-vcu', 'vcu', 'vCU-01']] },
          { zone: 'AnyRAN Clouds', color: '#2563eb', items: [['vr-ad', 'anyran-adapter', 'AnyRAN'], ['vr-prv', 'private-cloud', 'OpenShift'], ['vr-pub', 'public-cloud', 'AWS/Azure']] },
          { zone: '5GC Core', color: '#a855f7', items: [['vr-amf', 'amf', 'AMF-01'], ['vr-upf', 'upf-psa', 'UPF-01'], ['vr-nrf', 'nrf', 'NRF-01']] },
        ],
        [
          ['vr-ru', 'vr-vdu', 'Open-FH 7.2x'],
          ['vr-vdu', 'vr-vcu', 'F1-C/U', 'S', 'N'],
          ['vr-gnb', 'vr-vcu', 'Xn-C/U'],
          ['vr-vcu', 'vr-ad', 'AnyRAN-CaaS'],
          ['vr-ad', 'vr-prv', 'O2-IMS', 'S', 'N'],
          ['vr-ad', 'vr-pub', 'O2 Cloud', 'S', 'N'],
          ['vr-ptp', 'vr-vdu', 'G.8275.1'],
          ['vr-gnb', 'vr-amf', 'N2'],
          ['vr-amf', 'vr-nrf', 'Nnrf', 'E', 'E'],
          ['vr-vcu', 'vr-amf', 'N2'],
          ['vr-vcu', 'vr-upf', 'N3'],
        ]
      ),
    },
    {
      id: 'tpl-mef-tsn',
      name: 'MEF 3.0 + IEEE 802.1CM TSN',
      domain: 'Transport & Sync',
      description: 'Carrier Ethernet UNI/ENNI E-Line SLAs combined with IEEE 802.1CM/Qbu fronthaul and ITU G.8275.1 timing chain.',
      standards: ['MEF 3.0', 'IEEE 802.1CM', 'ITU G.8275.1'],
      graph: makeSimpleE2E(
        'tmef',
        'MEF 3.0 + TSN + Sync',
        [
          { zone: 'Enterprise & RU', color: '#14b8a6', items: [['mf-cpe', 'sdwan-cpe', 'Branch CPE'], ['mf-uni', 'mef-demarc', 'MEF UNI'], ['mf-ru', 'o-ru', 'O-RU-01']] },
          { zone: 'TSN & Sync', color: '#f43f5e', items: [['mf-ptp', 'ptp-gm', 'ePRTC GM'], ['mf-tsn', 'tsn-bridge', 'TSN 802.1CM'], ['mf-du', 'o-du', 'O-DU-01']] },
          { zone: 'MEF Core & LSO', color: '#0d9488', items: [['mf-enni', 'mef-demarc', 'MEF ENNI'], ['mf-pe', 'pe-router', 'PE-SRv6'], ['mf-sdn', 'sdn-ctrl', 'LSO / SDN']] },
        ],
        [
          ['mf-cpe', 'mf-uni', 'MEF E-Line', 'S', 'N'],
          ['mf-uni', 'mf-enni', 'E-Line CIR/EIR'],
          ['mf-enni', 'mf-pe', 'MEF ENNI', 'S', 'N'],
          ['mf-pe', 'mf-sdn', 'PCEP / gNMI', 'S', 'N'],
          ['mf-ru', 'mf-tsn', '802.1CM TSN'],
          ['mf-ptp', 'mf-tsn', 'G.8275.1', 'S', 'N'],
          ['mf-tsn', 'mf-du', 'Open-FH 7.2x', 'S', 'N'],
        ]
      ),
    },
    {
      id: 'tpl-mega-core',
      name: 'Converged 2G–6G + IMS Mega-Core',
      domain: 'Converged E2E',
      description: 'Unified operator reference blueprint spanning multi-RAT 2G–6G, SRv6 transport, converged EPC/5GC/6G Core, IMS, and SMO.',
      standards: ['3GPP', 'O-RAN', 'AI-RAN', 'ITU', 'ETSI', 'IEEE', 'IETF', 'MEF'],
      // Deliberate faults: this template demonstrates the live validator and Auto-Fix (see README, scenario 10).
      graph: withDemoFaults(makeSimpleE2E(
        'tmega',
        'Converged 2G-6G Mega-Core',
        [
          { zone: 'Multi-RAT Access', color: '#10b981', items: [['mg-23', 'nodeb', '2G/3G RAN'], ['mg-4', 'enb', '4G eNB'], ['mg-5', 'o-ru', '5G O-RU'], ['mg-6', 'anb', '6G aNB']] },
          { zone: 'Unified SRv6 + Sync', color: '#0ea5e9', items: [['mg-ptp', 'ptp-gm', 'ePRTC GM'], ['mg-csg', 'csg-router', 'CSG/TSN'], ['mg-pe', 'pe-router', 'PE-SRv6'], ['mg-dw', 'dwdm', '400G DWDM']] },
          { zone: 'Combo Core', color: '#a855f7', items: [['mg-mme', 'mme', 'MME/SGSN'], ['mg-amf', 'amf', 'AMF-01'], ['mg-smf', 'smf', 'SMF/PGW-C'], ['mg-apf', 'apf', '6G APF']] },
          { zone: 'UP, IMS & SMO', color: '#f59e0b', items: [['mg-upf', 'upf-psa', 'UPF/PGW-U'], ['mg-ims', 's-cscf', 'IMS Core'], ['mg-smo', 'smo', 'SMO / AI-ORCH'], ['mg-fw', 'gi-fw', 'N6/Gi-FW']] },
        ],
        [
          ['mg-23', 'mg-csg', 'Abis/Iub'],
          ['mg-4', 'mg-csg', 'S1 BH'],
          ['mg-5', 'mg-csg', 'Open-FH 7.2x'],
          ['mg-6', 'mg-apf', 'Nai'],
          ['mg-ptp', 'mg-csg', 'G.8275.1', 'S', 'N'],
          ['mg-csg', 'mg-pe', '100G SRv6', 'S', 'N'],
          ['mg-pe', 'mg-dw', '400G λ', 'S', 'N'],
          ['mg-4', 'mg-mme', 'S1-MME'],
          ['mg-amf', 'mg-mme', 'N26', 'N', 'S'],
          ['mg-amf', 'mg-smf', 'N11', 'S', 'N'],
          ['mg-smf', 'mg-upf', 'N4'],
          ['mg-pe', 'mg-upf', 'N3/S1-U'],
          ['mg-upf', 'mg-fw', 'N6/SGi'],
          ['mg-smf', 'mg-ims', 'N5/Rx'],
          ['mg-smo', 'mg-5', 'O1/E2'],
        ]
      ), { 'N3/S1-U': { mtu: 1500 }, 'Open-FH 7.2x': { latencyMs: 2 } }),
    },
  ];
}
