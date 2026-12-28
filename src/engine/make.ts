import { NetworkLink, NetworkNode, PortSide } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { inferInterface } from '../data/interfaces';
import { NodeAddresses } from './ipam';

let count = 0;
/** A new id. The counter keeps ids different when several elements are added in the same millisecond. */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(count++).toString(36)}`;

/** A new element with the library defaults of its type. */
export function makeNode(type: string, name: string, x: number, y: number, addresses: NodeAddresses, over: Partial<NetworkNode> = {}): NetworkNode {
  const def = ELEMENT_MAP[type] ?? ELEMENT_MAP['pe-router'];
  const d = def.defaultSpecs ?? {};
  const deployment = over.deployment ?? def.defaultDeployment;
  const hardware = deployment === 'PNF';
  return {
    id: newId('n'),
    type: def.id,
    category: def.category,
    name,
    vendor: 'Vendor-Neutral',
    model: def.shortCode,
    deployment,
    cloudPlatform: hardware ? 'Hardware Chassis' : 'Kubernetes Telco CaaS',
    standardRef: def.standardRef,
    x: Math.round(x),
    y: Math.round(y),
    width: 112,
    height: 86,
    status: 'New',
    notes: '',
    customFields: [],
    ...over,
    ipConfig: {
      ...addresses,
      userPlaneIp: '',
      asn: '64512',
      vrf: def.defaultPlane === 'SBA' ? 'VRF_5GC_SBA' : def.defaultPlane === 'IMS' ? 'VRF_IMS_VOICE' : def.defaultPlane === 'Sync' ? 'VRF_SYNC' : 'VRF_RAN_UP',
      vlans: def.defaultPlane === 'SBA' ? '210' : '110',
      sliceSnssai: 'SST=1/SD=000001',
      ...over.ipConfig,
    },
    specs: {
      capacity: '100 Gbps',
      subscribers: '500k',
      redundancy: '1+1',
      vcpu: hardware ? 0 : 16,
      ramGb: hardware ? 0 : 64,
      storageTb: 4,
      gpuSpec: '',
      l1Accel: '',
      rtKernel: false,
      sriovDpdk: false,
      ptpSyncClass: 'G.8275.1',
      nic: '2x 100G QSFP28',
      swVersion: 'Rel-18.2',
      site: 'Region-1',
      dc: 'Core-DC-01',
      rackId: 'RACK-01',
      rackRu: 1,
      rackHeightU: 2,
      unitCostUsd: 15000,
      ...d,
      ...over.specs,
    },
  };
}

/** A new link with the standard interface that joins the two element types. */
export function makeLink(
  src: NetworkNode,
  dst: NetworkNode,
  sides: [PortSide, PortSide],
  addresses: { srcIp: string; dstIp: string },
  over: Partial<NetworkLink> = {}
): NetworkLink {
  const preset = inferInterface(src, dst);
  return {
    id: newId('l'),
    sourceId: src.id,
    sourcePort: sides[0],
    targetId: dst.id,
    targetPort: sides[1],
    interfaceName: preset.name,
    plane: preset.plane,
    protocol: preset.protocol,
    capacity: preset.defaultCapacity,
    utilizationPct: 35,
    media: 'SMF-28 Fiber',
    latencyMs: preset.defaultLatencyMs,
    opticalBudgetDb: 12,
    distanceKm: 5,
    mtu: preset.defaultMtu,
    qos: preset.qos,
    mefServiceType: 'E-Line',
    mefCirMbps: 10000,
    mefEirMbps: 10000,
    redundancy: '1+1 LACP',
    srcPortName: 'et-0/0/1',
    dstPortName: 'et-0/0/2',
    vlanId: '100',
    vrf: dst.ipConfig.vrf,
    routing: 'orthogonal',
    arrow: 'both',
    dashed: preset.dashed,
    notes: '',
    ...addresses,
    ...over,
  };
}
