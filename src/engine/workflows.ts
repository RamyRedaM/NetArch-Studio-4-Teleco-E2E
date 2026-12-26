import { CanvasGraph, NetworkContainer, NetworkNode, NetworkLink } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { inferInterface } from '../data/interfaces';

/**
 * Conflict-free Auto-IPAM assigning IPv4/IPv6 Mgmt, Loopback, Signaling,
 * User-Plane, and /31 point-to-point link addresses.
 */
export function runAutoIpam(graph: CanvasGraph): CanvasGraph {
  const nodes = graph.nodes.map((n, idx) => {
    const oct = (idx % 240) + 10;
    return {
      ...n,
      ipConfig: {
        ...n.ipConfig,
        mgmtIp: `10.10.0.${oct}/24`,
        mgmtIpv6: `fd00:10::${oct}/64`,
        loopbackIp: `10.255.0.${oct}/32`,
        signalingIp: `10.20.1.${oct}/24`,
        userPlaneIp: n.ipConfig.userPlaneIp || n.category.includes('RAN') || n.type.includes('upf') || n.type.includes('pgw') ? `10.30.1.${oct}/24` : '',
      },
    };
  });

  const links = graph.links.map((l, idx) => {
    const third = Math.floor((idx * 2) / 254) + 1;
    const fourth = (idx * 2) % 254;
    return {
      ...l,
      srcIp: `172.16.${third}.${fourth}/31`,
      dstIp: `172.16.${third}.${fourth + 1}/31`,
    };
  });

  return { ...graph, nodes, links };
}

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
  const links = graph.links.map((l) => {
    const spec = vrfByPlane[l.plane] ?? vrfByPlane.User;
    counters[l.plane] = (counters[l.plane] ?? 0) + 1;
    return {
      ...l,
      vrf: spec.vrf,
      vlanId: String(spec.vlanBase + counters[l.plane]),
    };
  });
  return { ...graph, nodes, links };
}

/**
 * Clones selected node(s) into a Geo-HA 1+1 redundant peer in DC-2.
 */
export function runGeoHaDuplicate(graph: CanvasGraph, selectedNodeIds: string[]): CanvasGraph {
  const targets =
    selectedNodeIds.length > 0
      ? graph.nodes.filter((n) => selectedNodeIds.includes(n.id))
      : graph.nodes.filter((n) => ['amf', 'smf', 'upf-psa', 'pe-router', 'mme'].includes(n.type)).slice(0, 2);
  if (targets.length === 0) return graph;

  const newNodes: NetworkNode[] = [];
  const newLinks: NetworkLink[] = [];
  const ts = Date.now();
  targets.forEach((n, i) => {
    const cloneId = `${n.id}-ha-${ts}-${i}`;
    newNodes.push({
      ...n,
      id: cloneId,
      name: `${n.name}-HA`,
      x: n.x + 160,
      y: n.y + 40,
      status: 'New',
      specs: { ...n.specs, redundancy: 'Geo-HA', dc: 'Core-DC-02' },
      ipConfig: {
        ...n.ipConfig,
        mgmtIp: `10.11.0.${((i + 20) % 240) + 1}/24`,
        loopbackIp: `10.255.1.${((i + 20) % 240) + 1}/32`,
      },
    });
    const preset = inferInterface(n, n);
    newLinks.push({
      id: `lnk-ha-${ts}-${i}`,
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
      srcIp: `172.17.${i + 1}.0/31`,
      dstPortName: 'ha-0/0',
      dstIp: `172.17.${i + 1}.1/31`,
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

/**
 * 6-Column E2E Telecom Auto-Layout Engine.
 */
export function autoLayoutByDomain(graph: CanvasGraph): CanvasGraph {
  const columns: Array<{ title: string; color: string; match: (n: NetworkNode) => boolean }> = [
    {
      title: '1. Endpoints & NTN',
      color: '#22d3ee',
      match: (n) => n.category === 'Endpoints & Verticals' || n.type.startsWith('ntn-') || n.type === 'haps',
    },
    {
      title: '2. Access & RAN / 6G',
      color: '#10b981',
      match: (n) =>
        ELEMENT_MAP[n.type]?.domainGroup === 'RAN / 6G' ||
        ['bts', 'bsc', 'nodeb', 'rnc', 'enb', 'gnb', 'anb', 'o-ru', 'o-du', 'o-cu-cp', 'o-cu-up', 'o-enb', 'vdu', 'vcu', 'cran-pool', 'isac-node', 'ris-panel', 'dapp', 'bbu', 'rru', 'small-cell', 'ibs-das', 'fhgw', 'near-rt-ric'].includes(n.type),
    },
    {
      title: '3. Transport, Optical & Sync',
      color: '#0ea5e9',
      match: (n) => n.category === 'IP / Optical / MEF' && !['gi-fw', 'asbr-router', 'ddos'].includes(n.type),
    },
    {
      title: '4. Core Control & User Plane',
      color: '#a855f7',
      match: (n) =>
        ['5G NR / 5GC', '4G LTE / EPC', '2G / 3G Legacy', '6G / AI-Native / NTN'].includes(n.category),
    },
    {
      title: '5. IMS, MEC & Cloud Orch',
      color: '#f59e0b',
      match: (n) => n.category === 'VoLTE / VoNR IMS' || n.category === 'Cloud / NFV / AI' || ['non-rt-ric', 'smo', 'o-cloud', 'anyran-adapter'].includes(n.type),
    },
    {
      title: '6. Egress & Interconnect',
      color: '#f97316',
      match: (n) => ['gi-fw', 'asbr-router', 'ddos'].includes(n.type),
    },
  ];

  const buckets: NetworkNode[][] = columns.map(() => []);
  for (const n of graph.nodes) {
    const idx = columns.findIndex((c) => {
      try {
        return c.match(n);
      } catch {
        return false;
      }
    });
    buckets[idx >= 0 ? idx : 3].push(n);
  }

  const newContainers: NetworkContainer[] = [];
  const newNodes: NetworkNode[] = [];
  let cx = 40;
  buckets.forEach((list, cIdx) => {
    if (list.length === 0) return;
    const width = 200;
    const height = Math.max(220, list.length * 126 + 80);
    const zoneId = `auto-z-${cIdx}`;
    newContainers.push({
      id: zoneId,
      label: columns[cIdx].title,
      containerType: 'Domain Swimlane',
      x: cx,
      y: 60,
      width,
      height,
      color: columns[cIdx].color,
      metadata: {},
    });
    list.forEach((n, rIdx) => {
      newNodes.push({
        ...n,
        zoneId,
        x: cx + 44,
        y: 112 + rIdx * 126,
      });
    });
    cx += width + 56;
  });

  return { ...graph, containers: newContainers, nodes: newNodes };
}

/**
 * Generates clean bi-directional Architecture DSL from the active graph.
 */
export function graphToDsl(graph: CanvasGraph): string {
  const lines: string[] = [
    `# NetArch DSL — ${graph.name}`,
    `# Edit nodes or links below and click "Apply to Canvas"`,
    '',
  ];
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const grouped = new Map<string, NetworkNode[]>();
  const ungrouped: NetworkNode[] = [];

  for (const n of graph.nodes) {
    if (n.zoneId) {
      grouped.set(n.zoneId, [...(grouped.get(n.zoneId) ?? []), n]);
    } else {
      ungrouped.push(n);
    }
  }

  for (const c of graph.containers) {
    const members = grouped.get(c.id) ?? [];
    lines.push(`zone "${c.label}" {`);
    for (const m of members) {
      lines.push(`  ${m.name} [${m.type}, ip=${m.ipConfig.mgmtIp}, ${m.deployment}]`);
    }
    lines.push('}');
  }
  if (ungrouped.length > 0) {
    lines.push('');
    for (const m of ungrouped) {
      lines.push(`${m.name} [${m.type}, ip=${m.ipConfig.mgmtIp}, ${m.deployment}]`);
    }
  }

  lines.push('', '# Interfaces & Links');
  for (const l of graph.links) {
    const s = nodeById.get(l.sourceId);
    const d = nodeById.get(l.targetId);
    if (!s || !d) continue;
    lines.push(`${s.name} --(${l.interfaceName}, ${l.capacity}, ${l.plane}, mtu=${l.mtu})--> ${d.name}`);
  }
  return lines.join('\n');
}

/**
 * Parses NetArch DSL text back into an updated CanvasGraph while preserving existing node positions.
 */
export function applyDslToGraph(dsl: string, current: CanvasGraph): CanvasGraph {
  const existingByName = new Map(current.nodes.map((n) => [n.name.toLowerCase(), n]));
  const nextNodes: NetworkNode[] = [];
  const nextContainers = [...current.containers];
  const nextLinks: NetworkLink[] = [];
  let activeZoneId: string | undefined;
  let colX = 120;
  let rowY = 120;

  const lines = dsl.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const zMatch = line.match(/^zone\s+"([^"]+)"\s*\{/i);
    if (zMatch) {
      const label = zMatch[1];
      let found = nextContainers.find((c) => c.label.toLowerCase() === label.toLowerCase());
      if (!found) {
        found = {
          id: `dsl-z-${Date.now()}-${nextContainers.length}`,
          label,
          containerType: 'Domain Swimlane',
          x: colX,
          y: 70,
          width: 240,
          height: 360,
          color: '#38bdf8',
          metadata: {},
        };
        nextContainers.push(found);
      }
      activeZoneId = found.id;
      continue;
    }
    if (line === '}') {
      activeZoneId = undefined;
      continue;
    }

    const linkMatch = line.match(/^(.+?)\s+--\(([^)]*)\)-->\s+(.+)$/);
    if (linkMatch) {
      const sName = linkMatch[1].trim();
      const meta = linkMatch[2].split(',').map((x) => x.trim());
      const dName = linkMatch[3].trim();
      const sNode = nextNodes.find((n) => n.name.toLowerCase() === sName.toLowerCase());
      const dNode = nextNodes.find((n) => n.name.toLowerCase() === dName.toLowerCase());
      if (sNode && dNode) {
        const iface = meta[0] || inferInterface(sNode, dNode).name;
        const cap = meta[1] || '100 Gbps';
        const plane = (meta[2] as NetworkLink['plane']) || inferInterface(sNode, dNode).plane;
        const mtuPart = meta.find((m) => m.startsWith('mtu='));
        const mtu = mtuPart ? Number(mtuPart.slice(4)) || 1500 : 1500;
        const existingLink = current.links.find(
          (l) => l.sourceId === sNode.id && l.targetId === dNode.id && l.interfaceName === iface
        );
        nextLinks.push(
          existingLink
            ? { ...existingLink, capacity: cap, plane, mtu }
            : {
                id: `dsl-l-${Date.now()}-${nextLinks.length}`,
                sourceId: sNode.id,
                sourcePort: 'E',
                targetId: dNode.id,
                targetPort: 'W',
                interfaceName: iface,
                plane,
                protocol: inferInterface(sNode, dNode).protocol,
                capacity: cap,
                utilizationPct: 35,
                media: 'SMF-28',
                latencyMs: inferInterface(sNode, dNode).defaultLatencyMs,
                opticalBudgetDb: 10,
                distanceKm: 5,
                mtu,
                qos: 'AF31',
                mefServiceType: 'E-Line',
                mefCirMbps: 10000,
                mefEirMbps: 10000,
                redundancy: '1+1',
                srcPortName: 'et-0/0/1',
                srcIp: '172.16.1.0/31',
                dstPortName: 'et-0/0/2',
                dstIp: '172.16.1.1/31',
                vlanId: '100',
                vrf: dNode.ipConfig.vrf,
                routing: 'orthogonal',
                arrow: 'both',
                dashed: plane === 'Control' || plane === 'Mgmt' || plane === 'IMS',
                notes: '',
              }
        );
      }
      continue;
    }

    const nodeMatch = line.match(/^([^\[]+)\[([^\]]*)\]/);
    if (nodeMatch) {
      const name = nodeMatch[1].trim();
      const parts = nodeMatch[2].split(',').map((x) => x.trim());
      const type = parts[0] && ELEMENT_MAP[parts[0]] ? parts[0] : 'pe-router';
      const ipPart = parts.find((p) => p.startsWith('ip='));
      const depPart = parts.find((p) => ['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'].includes(p));
      const existing = existingByName.get(name.toLowerCase());
      if (existing) {
        nextNodes.push({
          ...existing,
          type,
          zoneId: activeZoneId ?? existing.zoneId,
          deployment: (depPart as NetworkNode['deployment']) ?? existing.deployment,
          ipConfig: {
            ...existing.ipConfig,
            mgmtIp: ipPart ? ipPart.slice(3) : existing.ipConfig.mgmtIp,
          },
        });
      } else {
        const def = ELEMENT_MAP[type];
        nextNodes.push({
          id: `dsl-n-${Date.now()}-${nextNodes.length}`,
          type,
          category: def.category,
          name,
          vendor: 'Vendor-Neutral',
          model: def.shortCode,
          deployment: (depPart as NetworkNode['deployment']) ?? def.defaultDeployment,
          cloudPlatform: def.defaultDeployment === 'CNF' ? 'Kubernetes Telco CaaS' : 'Hardware Chassis',
          standardRef: def.standardRef,
          x: colX,
          y: rowY,
          width: 112,
          height: 86,
          zoneId: activeZoneId,
          status: 'New',
          ipConfig: {
            mgmtIp: ipPart ? ipPart.slice(3) : `10.10.0.${nextNodes.length + 10}/24`,
            mgmtIpv6: `fd00:10::${nextNodes.length + 10}/64`,
            loopbackIp: `10.255.0.${nextNodes.length + 10}/32`,
            signalingIp: '',
            userPlaneIp: '',
            asn: '64512',
            vrf: 'VRF_RAN_UP',
            vlans: '100',
            sliceSnssai: 'SST=1/SD=000001',
          },
          specs: {
            capacity: def.defaultSpecs?.capacity ?? '100 Gbps',
            subscribers: '500k',
            redundancy: '1+1',
            vcpu: def.defaultSpecs?.vcpu ?? 16,
            ramGb: def.defaultSpecs?.ramGb ?? 64,
            storageTb: 4,
            gpuSpec: def.defaultSpecs?.gpuSpec ?? '',
            l1Accel: def.defaultSpecs?.l1Accel ?? '',
            rtKernel: def.defaultSpecs?.rtKernel ?? false,
            sriovDpdk: def.defaultSpecs?.sriovDpdk ?? false,
            ptpSyncClass: 'G.8275.1',
            nic: '2x 100G',
            swVersion: 'Rel-18',
            site: 'Region-1',
            dc: 'Core-DC-01',
            rackId: 'RACK-01',
            rackRu: 4,
            rackHeightU: 2,
            unitCostUsd: def.defaultSpecs?.unitCostUsd ?? 15000,
          },
          notes: '',
          customFields: [],
        });
        rowY += 130;
        if (rowY > 520) {
          rowY = 120;
          colX += 190;
        }
      }
    }
  }

  if (nextNodes.length === 0) return current;
  return { ...current, containers: nextContainers, nodes: nextNodes, links: nextLinks };
}
