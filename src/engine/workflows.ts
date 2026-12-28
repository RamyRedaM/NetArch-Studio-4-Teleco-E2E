import { nextName } from './edit';
import { newId } from './make';
import { AddressPool, usedAddresses } from './ipam';
import { CanvasGraph, NetworkNode, NetworkLink } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { inferInterface } from '../data/interfaces';

/**
 * Auto-provisions standard telecom VRFs and clean 802.1Q VLAN blocks.
 */
export function runAutoVlanVrf(graph: CanvasGraph): CanvasGraph {
  const vrfByPlane: Record<string, { vrf: string; vlanBase: number }> = {
    Control: { vrf: 'VRF_RAN_CP', vlanBase: 100 },
    User: { vrf: 'VRF_RAN_UP', vlanBase: 200 },
    SBA: { vrf: 'VRF_5GC_SBA', vlanBase: 300 },
    IMS: { vrf: 'VRF_IMS_VOICE', vlanBase: 400 },
    'AI-Plane': { vrf: 'VRF_AI_PLANE', vlanBase: 500 },
    Mgmt: { vrf: 'VRF_OAM', vlanBase: 600 },
    Sync: { vrf: 'VRF_SYNC', vlanBase: 900 },
    Optical: { vrf: 'VRF_FRONTHAUL', vlanBase: 700 },
  };
  const counters: Record<string, number> = {};
  const nodes = graph.nodes.map((n) => {
    const def = ELEMENT_MAP[n.type];
    const plane = def?.defaultPlane ?? 'User';
    const spec = vrfByPlane[plane] ?? vrfByPlane.User;
    return {
      ...n,
      ipConfig: { ...n.ipConfig, vrf: spec.vrf, vlans: String(spec.vlanBase) },
    };
  });
  // Each plane has 99 numbers of its own. After that come free numbers from 1001 up, so no plane runs into another one.
  let extra = 1000;
  const links = graph.links.map((l) => {
    const spec = vrfByPlane[l.plane] ?? vrfByPlane.User;
    const i = (counters[l.plane] = (counters[l.plane] ?? 0) + 1);
    return { ...l, vrf: spec.vrf, vlanId: String(i < 100 ? spec.vlanBase + i : (extra = (extra % 4094) + 1)) };
  });
  return { ...graph, nodes, links };
}

/**
 * Clones selected node(s) into a Geo-HA 1+1 redundant peer in DC-2.
 */
export function runGeoHaDuplicate(graph: CanvasGraph, selectedNodeIds: string[], others: CanvasGraph[] = []): CanvasGraph {
  const pool = new AddressPool(usedAddresses([graph, ...others]));
  const targets =
    selectedNodeIds.length > 0
      ? graph.nodes.filter((n) => selectedNodeIds.includes(n.id))
      : graph.nodes.filter((n) => ['amf', 'smf', 'upf-psa', 'pe-router', 'mme'].includes(n.type)).slice(0, 2);
  if (targets.length === 0) return graph;

  const newNodes: NetworkNode[] = [];
  const newLinks: NetworkLink[] = [];
  const names = new Set(graph.nodes.map((n) => n.name.toLowerCase()));
  targets.forEach((n) => {
    const cloneId = newId(`${n.id}-ha`);
    const plain = `${n.name.replace(/-HA(-\d+)?$/, '')}-HA`;
    const name = names.has(plain.toLowerCase()) ? nextName(plain, names) : plain;
    names.add(name.toLowerCase());
    const addresses = pool.node();
    newNodes.push({
      ...n,
      id: cloneId,
      name,
      x: n.x + 160,
      y: n.y + 40,
      status: 'New',
      specs: { ...n.specs, redundancy: 'Geo-HA', dc: n.specs.dc === 'Core-DC-02' ? 'Core-DC-01' : 'Core-DC-02' },
      drillDownCanvasId: undefined,
      ipConfig: {
        ...n.ipConfig,
        ...addresses,
        userPlaneIp: n.ipConfig.userPlaneIp ? addresses.userPlaneIp : '',
      },
    });
    const preset = inferInterface(n, n);
    newLinks.push({
      id: newId('lnk-ha'),
      sourceId: n.id,
      sourcePort: 'E',
      targetId: cloneId,
      targetPort: 'W',
      interfaceName: 'Geo-HA Sync',
      plane: preset.plane,
      protocol: 'HTTP/2 / Sync',
      capacity: '100 Gbps',
      utilizationPct: 22,
      media: 'DWDM 400G',
      latencyMs: 2.5,
      opticalBudgetDb: 12,
      distanceKm: 40,
      mtu: 1600,
      qos: 'CS6',
      mefServiceType: 'E-Line',
      mefCirMbps: 10000,
      mefEirMbps: 10000,
      redundancy: 'Geo-HA',
      srcPortName: 'ha-0/0',
      ...pool.link(),
      dstPortName: 'ha-0/0',
      vlanId: '999',
      vrf: n.ipConfig.vrf,
      routing: 'orthogonal',
      arrow: 'both',
      dashed: true,
      notes: 'Geo-HA inter-DC state sync link.',
    });
  });

  const updatedExisting = graph.nodes.map((n) =>
    targets.some((t) => t.id === n.id) ? { ...n, specs: { ...n.specs, redundancy: 'Geo-HA' as const } } : n
  );

  return {
    ...graph,
    nodes: [...updatedExisting, ...newNodes],
    links: [...graph.links, ...newLinks],
  };
}
