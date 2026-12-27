import { findCutNodes } from './resilience';
import {
  CanvasGraph,
  NetworkLink,
  NetworkNode,
  ValidationFinding,
} from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { PRESET_MAP } from '../data/interfaces';

function hasLinkBetween(links: NetworkLink[], idA: string, idB: string): boolean {
  return links.some(
    (l) =>
      (l.sourceId === idA && l.targetId === idB) ||
      (l.sourceId === idB && l.targetId === idA)
  );
}

function linkedTypes(nodeId: string, nodes: NetworkNode[], links: NetworkLink[]): string[] {
  const map = new Map(nodes.map((n) => [n.id, n.type]));
  const types: string[] = [];
  for (const l of links) {
    if (l.sourceId === nodeId && map.has(l.targetId)) types.push(map.get(l.targetId)!);
    if (l.targetId === nodeId && map.has(l.sourceId)) types.push(map.get(l.sourceId)!);
  }
  return types;
}

const CRITICAL_CATEGORIES = new Set(['5G NR / 5GC', '4G LTE / EPC', 'VoLTE / VoNR IMS']);

/**
 * True only for user-plane tunnels (GTP-U). GTPv2-C control links (S11, S5/S8-C, N26) and
 * HTTP/2 interfaces whose name merely starts with the same digits (N32, N33) are excluded.
 */
export function carriesGtpU(l: NetworkLink): boolean {
  if (/gtp(v1)?-u|gtpv2-c\/u/i.test(l.protocol)) return true;
  const name = l.interfaceName;
  if (/\bs5(\/s8)?-c\b/i.test(name)) return false;
  return /\b(n3|n9|s1-u|s5|s8|s5-u|s8-u|f1-u|x2-u|xn-u|iu-ps)\b/i.test(name);
}

export function validateGraph(graph: CanvasGraph): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const { nodes, links } = graph;
  if (nodes.length === 0) return findings;

  // Duplicate Hostnames / Management IPs
  const nameMap = new Map<string, NetworkNode[]>();
  const ipMap = new Map<string, NetworkNode[]>();
  for (const n of nodes) {
    const key = n.name.trim().toLowerCase();
    nameMap.set(key, [...(nameMap.get(key) ?? []), n]);
    if (n.ipConfig.mgmtIp) {
      const ipk = n.ipConfig.mgmtIp.trim();
      ipMap.set(ipk, [...(ipMap.get(ipk) ?? []), n]);
    }
  }
  for (const [name, list] of nameMap) {
    if (list.length > 1) {
      findings.push({
        id: `dup-name-${name}`,
        ruleId: 'IETF-01',
        sdo: 'IETF',
        specRef: 'RFC 1035 / Naming',
        severity: 'error',
        entityIds: list.map((x) => x.id),
        message: `Duplicate hostname "${list[0].name}" across ${list.length} nodes.`,
        remediationLabel: 'Auto-Number Names',
        fixType: 'fix-dup-names',
      });
    }
  }
  for (const [ip, list] of ipMap) {
    if (list.length > 1) {
      findings.push({
        id: `dup-ip-${ip}`,
        ruleId: 'IETF-02',
        sdo: 'IETF',
        specRef: 'IPv4 IPAM Uniqueness',
        severity: 'error',
        entityIds: list.map((x) => x.id),
        message: `Duplicate Management IP ${ip} assigned to ${list.map((n) => n.name).join(', ')}.`,
        remediationLabel: 'Re-run Auto-IPAM',
        fixType: 'fix-auto-ipam',
      });
    }
  }

  // 3GPP: GTP-U / Tunnel MTU >= 1550B
  for (const l of links) {
    const isGtp = carriesGtpU(l);
    if (isGtp && l.mtu < 1550) {
      findings.push({
        id: `mtu-${l.id}`,
        ruleId: '3GPP-02',
        sdo: '3GPP',
        specRef: 'TS 29.281 (GTP-U)',
        severity: 'error',
        entityIds: [l.id],
        message: `Link "${l.interfaceName}" carries GTP-U with MTU ${l.mtu}B (< 1550B recommended to avoid fragmentation).`,
        remediationLabel: 'Set MTU 1600B',
        fixType: `fix-mtu:${l.id}`,
      });
    }
  }

  // 3GPP: 5GC SBA requires NRF
  const fiveGcTypes = new Set(['amf', 'smf', 'udm', 'pcf', 'ausf', 'nssf', 'nef']);
  const has5gc = nodes.some((n) => fiveGcTypes.has(n.type));
  const hasNrf = nodes.some((n) => n.type === 'nrf');
  if (has5gc && !hasNrf) {
    findings.push({
      id: '3gpp-missing-nrf',
      ruleId: '3GPP-01',
      sdo: '3GPP',
      specRef: 'TS 23.501 / TS 29.510',
      severity: 'error',
      entityIds: nodes.filter((n) => fiveGcTypes.has(n.type)).map((n) => n.id),
      message: '5GC Service-Based Architecture detected without an NRF service discovery registry.',
      remediationLabel: 'Insert NRF-01 & Link',
      fixType: 'fix-add-nrf',
    });
  }

  // 3GPP: SMF requires N4 PFCP link to UPF
  const smfs = nodes.filter((n) => n.type === 'smf');
  const upfs = nodes.filter((n) => n.type === 'upf-psa' || n.type === 'upf-edge');
  if (smfs.length > 0 && upfs.length > 0) {
    const connected = smfs.some((s) => upfs.some((u) => hasLinkBetween(links, s.id, u.id)));
    if (!connected) {
      findings.push({
        id: '3gpp-missing-n4',
        ruleId: '3GPP-01',
        sdo: '3GPP',
        specRef: 'TS 29.244 (PFCP N4)',
        severity: 'error',
        entityIds: [smfs[0].id, upfs[0].id],
        message: 'SMF and UPF are present without an N4 (PFCP) session control link.',
        remediationLabel: 'Wire N4 PFCP Link',
        fixType: `fix-link:${smfs[0].id}:${upfs[0].id}:n4`,
      });
    }
  }

  // 3GPP: gNodeB -> AMF (N2)
  const gnbs = nodes.filter((n) => ['gnb', 'o-cu-cp', 'vcu'].includes(n.type));
  const amfs = nodes.filter((n) => n.type === 'amf');
  if (gnbs.length > 0 && amfs.length > 0) {
    // N2 may be drawn directly, or as the N2 link that reaches the AMF through the transport network
    const amfIds = new Set(amfs.map((a) => a.id));
    const hasN2 = links.some((l) => (amfIds.has(l.sourceId) || amfIds.has(l.targetId)) && (/\bN2\b|NGAP/i.test(`${l.interfaceName} ${l.protocol}`) || gnbs.some((g) => g.id === l.sourceId || g.id === l.targetId)));
    if (!hasN2) {
      findings.push({
        id: '3gpp-missing-n2',
        ruleId: '3GPP-01',
        sdo: '3GPP',
        specRef: 'TS 38.413 (NGAP N2)',
        severity: 'error',
        entityIds: [gnbs[0].id, amfs[0].id],
        message: '5G RAN node detected without an N2 (NGAP) control-plane link to AMF.',
        remediationLabel: 'Wire N2 Link',
        fixType: `fix-link:${gnbs[0].id}:${amfs[0].id}:n2`,
      });
    }
  }

  // 3GPP: VoLTE / VoNR P-CSCF policy link (Rx / N5)
  const pcscfs = nodes.filter((n) => n.type === 'p-cscf');
  for (const p of pcscfs) {
    const peers = linkedTypes(p.id, nodes, links);
    if (!peers.includes('pcf') && !peers.includes('pcrf')) {
      const target = nodes.find((n) => n.type === 'pcf' || n.type === 'pcrf');
      if (target) {
        findings.push({
          id: `ims-policy-${p.id}`,
          ruleId: '3GPP-02',
          sdo: '3GPP',
          specRef: 'TS 23.228 / TS 29.514',
          severity: 'warning',
          entityIds: [p.id, target.id],
          message: `IMS P-CSCF "${p.name}" is missing an Rx / N5 policy interface to ${target.name}.`,
          remediationLabel: target.type === 'pcf' ? 'Wire N5 Policy' : 'Wire Rx Policy',
          fixType: `fix-link:${p.id}:${target.id}:${target.type === 'pcf' ? 'n5' : 'rx'}`,
        });
      }
    }
  }

  // 6G aNB -> APF AI-Plane
  const anbs = nodes.filter((n) => n.type === 'anb');
  const apfs = nodes.filter((n) => n.type === 'apf');
  if (anbs.length > 0 && apfs.length > 0) {
    if (!hasLinkBetween(links, anbs[0].id, apfs[0].id)) {
      findings.push({
        id: '6g-missing-nai',
        ruleId: '3GPP-03',
        sdo: '3GPP',
        specRef: 'Rel-20 / ITU IMT-2030',
        severity: 'warning',
        entityIds: [anbs[0].id, apfs[0].id],
        message: '6G aNB and APF exist without an Nai AI-Plane interface.',
        remediationLabel: 'Wire Nai AI-Plane',
        fixType: `fix-link:${anbs[0].id}:${apfs[0].id}:nai`,
      });
    }
  }

  // O-RAN: Open-FH 7.2x latency <= 250 us
  for (const l of links) {
    if (l.interfaceName.toLowerCase().includes('open-fh') || l.interfaceName.toLowerCase().includes('ecpri')) {
      if (l.latencyMs > 0.25) {
        findings.push({
          id: `oran-lat-${l.id}`,
          ruleId: 'ORAN-01',
          sdo: 'O-RAN',
          specRef: 'O-RAN.WG4.CUS',
          severity: 'error',
          entityIds: [l.id],
          message: `Open-FH link "${l.interfaceName}" latency ${l.latencyMs}ms exceeds 0.25ms (250µs) limit.`,
          remediationLabel: 'Set 0.08ms Budget',
          fixType: `fix-lat:${l.id}:0.08`,
        });
      } else if (l.latencyMs > 0.1) {
        findings.push({
          id: `oran-latw-${l.id}`,
          ruleId: 'ORAN-01',
          sdo: 'O-RAN',
          specRef: 'O-RAN.WG4.CUS',
          severity: 'warning',
          entityIds: [l.id],
          message: `Open-FH link "${l.interfaceName}" latency ${l.latencyMs}ms exceeds 100µs optimal target.`,
          remediationLabel: 'Optimize to 0.08ms',
          fixType: `fix-lat:${l.id}:0.08`,
        });
      }
    }
  }

  // Cloud-RAN: fiber distance <= 20 km
  const hasCran = nodes.some((n) => n.type === 'cran-pool');
  if (hasCran) {
    for (const l of links) {
      if (
        (l.interfaceName.toLowerCase().includes('ecpri') || l.interfaceName.toLowerCase().includes('open-fh')) &&
        l.distanceKm > 20
      ) {
        findings.push({
          id: `cran-dist-${l.id}`,
          ruleId: 'CRAN-01',
          sdo: 'Cloud-RAN',
          specRef: '3GPP TR 38.801',
          severity: 'warning',
          entityIds: [l.id],
          message: `Cloud-RAN fronthaul span ${l.distanceKm} km exceeds recommended 20 km reach.`,
        });
      }
    }
  }

  // AI-RAN: Shared GPU MIG isolation
  for (const n of nodes.filter((x) => x.type === 'ai-shared-gpu' || x.type === 'gpu-node')) {
    if (!n.specs.gpuSpec.toLowerCase().includes('mig') && !n.specs.sriovDpdk) {
      findings.push({
        id: `airan-mig-${n.id}`,
        ruleId: 'AIRAN-01',
        sdo: 'AI-RAN',
        specRef: 'AI-RAN Alliance WG2',
        severity: 'warning',
        entityIds: [n.id],
        message: `Shared GPU node "${n.name}" lacks MIG / SR-IOV workload isolation metadata.`,
        remediationLabel: 'Apply MIG + SR-IOV',
        fixType: `fix-gpu:${n.id}`,
      });
    }
  }

  // vRAN: PREEMPT_RT + SR-IOV + Inline FEC
  for (const n of nodes.filter((x) => x.type === 'vdu' || x.type === 'o-du')) {
    if (!n.specs.rtKernel || !n.specs.sriovDpdk || !n.specs.l1Accel) {
      findings.push({
        id: `vran-rt-${n.id}`,
        ruleId: 'VRAN-01',
        sdo: 'vRAN',
        specRef: 'vRAN Real-Time Profile',
        severity: 'warning',
        entityIds: [n.id],
        message: `"${n.name}" is missing PREEMPT_RT, SR-IOV/DPDK, or Inline L1 FEC acceleration spec.`,
        remediationLabel: 'Apply RT COTS Profile',
        fixType: `fix-vran:${n.id}`,
      });
    }
  }

  // AnyRAN: portability check
  for (const n of nodes.filter((x) => x.type === 'anyran-adapter')) {
    const peers = linkedTypes(n.id, nodes, links);
    if (!peers.includes('public-cloud') && !peers.includes('private-cloud') && !peers.includes('o-cloud')) {
      findings.push({
        id: `anyran-cloud-${n.id}`,
        ruleId: 'ANYRAN-01',
        sdo: 'AnyRAN',
        specRef: 'O-RAN O2 / AnyRAN',
        severity: 'info',
        entityIds: [n.id],
        message: `AnyRAN Adapter "${n.name}" has no linked cloud target (OpenShift / AWS / Azure / O-Cloud).`,
      });
    }
  }

  // ITU-T: 5G TDD / Open RAN requires PTP Grandmaster
  const hasRadio5g = nodes.some((n) => ['gnb', 'o-ru', 'o-du', 'anb'].includes(n.type));
  const hasPtp = nodes.some((n) => n.type === 'ptp-gm');
  if (hasRadio5g && !hasPtp) {
    findings.push({
      id: 'itu-missing-ptp',
      ruleId: 'ITU-01',
      sdo: 'ITU',
      specRef: 'G.8271.1 / G.8275.1',
      severity: 'warning',
      entityIds: nodes.filter((n) => ['gnb', 'o-ru', 'o-du', 'anb'].includes(n.type)).slice(0, 2).map((n) => n.id),
      message: '5G/6G TDD or Open RAN topology is missing an ePRTC/PTP Grandmaster (±1.5µs phase sync).',
      remediationLabel: 'Insert PTP Grandmaster',
      fixType: 'fix-add-ptp',
    });
  }

  // ETSI NFV/MEC: Edge MEC without Local UPF
  for (const m of nodes.filter((n) => n.type === 'mec-host')) {
    const peers = linkedTypes(m.id, nodes, links);
    if (!peers.includes('upf-edge') && !peers.includes('upf-psa')) {
      findings.push({
        id: `etsi-mec-${m.id}`,
        ruleId: 'ETSI-01',
        sdo: 'ETSI',
        specRef: 'GS MEC 003',
        severity: 'warning',
        entityIds: [m.id],
        message: `Edge MEC Host "${m.name}" is not connected to a Local UPF (N6-MEC breakout).`,
      });
    }
  }

  // IEEE: VLAN 1–4094 validation
  for (const l of links) {
    const v = Number(l.vlanId);
    if (l.vlanId && !Number.isNaN(v) && (v < 1 || v > 4094)) {
      findings.push({
        id: `ieee-vlan-${l.id}`,
        ruleId: 'IEEE-01',
        sdo: 'IEEE',
        specRef: 'IEEE 802.1Q',
        severity: 'error',
        entityIds: [l.id],
        message: `Link "${l.interfaceName}" specifies out-of-range VLAN ID ${l.vlanId} (must be 1–4094).`,
        remediationLabel: 'Reset VLAN 100',
        fixType: `fix-vlan:${l.id}`,
      });
    }
  }

  // MEF 3.0: CIR <= EIR
  for (const l of links) {
    if (l.interfaceName.toUpperCase().includes('MEF') && l.mefCirMbps > l.mefEirMbps) {
      findings.push({
        id: `mef-cir-${l.id}`,
        ruleId: 'MEF-01',
        sdo: 'MEF',
        specRef: 'MEF 10.4',
        severity: 'error',
        entityIds: [l.id],
        message: `MEF link "${l.interfaceName}" CIR (${l.mefCirMbps} Mbps) exceeds EIR (${l.mefEirMbps} Mbps).`,
        remediationLabel: 'Set EIR = CIR',
        fixType: `fix-mef:${l.id}`,
      });
    }
  }

  // Single points of failure, judged from the links that are drawn. A node marked 1+1, N+1,
  // Geo-HA or Active-Active stands for a protected pair, so only "Single" nodes can qualify.
  const critical = (n: NetworkNode) => CRITICAL_CATEGORIES.has(n.category) || ['pe-router', 'p-router'].includes(n.type);
  const cutNodes = findCutNodes(graph);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    if (n.specs.redundancy !== 'Single') continue;
    const lost = (cutNodes.get(n.id) ?? []).map((id) => nodeById.get(id)!);
    const splits = lost.length > 0 && (critical(n) || lost.some(critical) || lost.length > 2);
    const only = critical(n) && !nodes.some((o) => o.id !== n.id && o.type === n.type);
    if (!splits && !only) continue;
    const names = lost.slice(0, 3).map((x) => x.name).join(', ') + (lost.length > 3 ? ` and ${lost.length - 3} more` : '');
    findings.push({
      id: `spof-${n.id}`,
      ruleId: 'RES-01',
      sdo: 'ETSI',
      specRef: 'Five-Nines Resilience',
      severity: 'warning',
      entityIds: [n.id],
      message: splits
        ? `"${n.name}" is a single point of failure: there is no other path to ${names}. Add a second path or a redundant peer.`
        : `"${n.name}" is a single point of failure: it is the only ${ELEMENT_MAP[n.type]?.shortCode ?? n.type} and has no redundancy.`,
      remediationLabel: 'Set 1+1 Redundancy',
      fixType: `fix-ha:${n.id}`,
    });
  }

  return findings;
}

export function applyValidationFix(
  graph: CanvasGraph,
  fixType: string,
  runAutoIpam: (g: CanvasGraph) => CanvasGraph
): CanvasGraph {
  const next: CanvasGraph = {
    ...graph,
    nodes: graph.nodes.map((n) => ({ ...n, ipConfig: { ...n.ipConfig }, specs: { ...n.specs } })),
    links: graph.links.map((l) => ({ ...l })),
    containers: graph.containers.map((c) => ({ ...c })),
    annotations: [...graph.annotations],
  };

  if (fixType === 'fix-dup-names') {
    const seen = new Map<string, number>();
    next.nodes = next.nodes.map((n) => {
      const k = n.name.toLowerCase();
      const count = (seen.get(k) ?? 0) + 1;
      seen.set(k, count);
      return count > 1 ? { ...n, name: `${n.name}-${count}` } : n;
    });
    return next;
  }

  if (fixType === 'fix-auto-ipam') {
    return runAutoIpam(next);
  }

  if (fixType.startsWith('fix-mtu:')) {
    const id = fixType.slice('fix-mtu:'.length);
    next.links = next.links.map((l) => (l.id === id ? { ...l, mtu: 1600 } : l));
    return next;
  }

  if (fixType.startsWith('fix-lat:')) {
    const [, id, val] = fixType.split(':');
    next.links = next.links.map((l) => (l.id === id ? { ...l, latencyMs: Number(val) } : l));
    return next;
  }

  if (fixType.startsWith('fix-vlan:')) {
    const id = fixType.slice('fix-vlan:'.length);
    next.links = next.links.map((l) => (l.id === id ? { ...l, vlanId: '100' } : l));
    return next;
  }

  if (fixType.startsWith('fix-mef:')) {
    const id = fixType.slice('fix-mef:'.length);
    next.links = next.links.map((l) => (l.id === id ? { ...l, mefEirMbps: l.mefCirMbps } : l));
    return next;
  }

  if (fixType.startsWith('fix-ha:')) {
    const id = fixType.slice('fix-ha:'.length);
    next.nodes = next.nodes.map((n) =>
      n.id === id ? { ...n, specs: { ...n.specs, redundancy: '1+1' } } : n
    );
    return next;
  }

  if (fixType.startsWith('fix-gpu:')) {
    const id = fixType.slice('fix-gpu:'.length);
    next.nodes = next.nodes.map((n) =>
      n.id === id
        ? {
            ...n,
            specs: {
              ...n.specs,
              gpuSpec: n.specs.gpuSpec || '4x GH200 MIG',
              sriovDpdk: true,
            },
          }
        : n
    );
    return next;
  }

  if (fixType.startsWith('fix-vran:')) {
    const id = fixType.slice('fix-vran:'.length);
    next.nodes = next.nodes.map((n) =>
      n.id === id
        ? {
            ...n,
            specs: {
              ...n.specs,
              rtKernel: true,
              sriovDpdk: true,
              l1Accel: n.specs.l1Accel || 'Inline FEC',
            },
          }
        : n
    );
    return next;
  }

  if (fixType === 'fix-add-nrf') {
    const anchor = next.nodes.find((n) => n.type === 'amf') ?? next.nodes[0];
    const nrfDef = ELEMENT_MAP['nrf'];
    const nrfId = `nrf-fix-${Date.now()}`;
    next.nodes.push({
      id: nrfId,
      type: 'nrf',
      category: nrfDef.category,
      name: 'NRF-01',
      vendor: 'Vendor-Neutral',
      model: 'NRF',
      deployment: 'CNF',
      cloudPlatform: 'Kubernetes Telco CaaS',
      standardRef: nrfDef.standardRef,
      x: anchor ? anchor.x : 560,
      y: anchor ? Math.max(40, anchor.y - 130) : 120,
      width: 112,
      height: 86,
      zoneId: anchor?.zoneId,
      status: 'New',
      ipConfig: {
        mgmtIp: '10.10.2.250/24',
        mgmtIpv6: 'fd00:2::250/64',
        loopbackIp: '10.255.2.250/32',
        signalingIp: '10.20.2.250/24',
        userPlaneIp: '',
        asn: '64512',
        vrf: 'VRF_5GC_SBA',
        vlans: '210',
        sliceSnssai: 'SST=1/SD=000001',
      },
      specs: {
        capacity: '100k Reg/s',
        subscribers: '2M',
        redundancy: '1+1',
        vcpu: 8,
        ramGb: 32,
        storageTb: 2,
        gpuSpec: '',
        l1Accel: '',
        rtKernel: false,
        sriovDpdk: false,
        ptpSyncClass: 'G.8275.1',
        nic: '2x 25G',
        swVersion: 'Rel-18',
        site: 'Region-1',
        dc: 'Core-DC-01',
        rackId: 'RACK-01',
        rackRu: 6,
        rackHeightU: 2,
        unitCostUsd: 12000,
      },
      notes: 'Auto-inserted by 3GPP TS 23.501 validator.',
      customFields: [],
    });
    if (anchor) {
      next.links.push({
        id: `lnk-nrf-${Date.now()}`,
        sourceId: anchor.id,
        sourcePort: 'N',
        targetId: nrfId,
        targetPort: 'S',
        interfaceName: 'Nnrf',
        plane: 'SBA',
        protocol: 'HTTP/2 mTLS',
        capacity: '25 Gbps',
        utilizationPct: 20,
        media: 'DC Fabric',
        latencyMs: 1,
        opticalBudgetDb: 0,
        distanceKm: 0.1,
        mtu: 1500,
        qos: 'CS6',
        mefServiceType: 'E-Line',
        mefCirMbps: 10000,
        mefEirMbps: 10000,
        redundancy: '1+1',
        srcPortName: 'eth0',
        srcIp: '10.20.2.20/24',
        dstPortName: 'eth0',
        dstIp: '10.20.2.250/24',
        vlanId: '210',
        vrf: 'VRF_5GC_SBA',
        routing: 'orthogonal',
        arrow: 'both',
        dashed: false,
        notes: '',
      });
    }
    return next;
  }

  if (fixType === 'fix-add-ptp') {
    const anchor = next.nodes.find((n) => ['gnb', 'o-ru', 'o-du', 'anb'].includes(n.type)) ?? next.nodes[0];
    const ptpDef = ELEMENT_MAP['ptp-gm'];
    const ptpId = `ptp-fix-${Date.now()}`;
    next.nodes.push({
      id: ptpId,
      type: 'ptp-gm',
      category: ptpDef.category,
      name: 'PTP-GM-01',
      vendor: 'Vendor-Neutral',
      model: 'ePRTC',
      deployment: 'PNF',
      cloudPlatform: 'Hardware Chassis',
      standardRef: ptpDef.standardRef,
      x: anchor ? anchor.x + 170 : 320,
      y: anchor ? Math.max(40, anchor.y - 120) : 100,
      width: 112,
      height: 86,
      status: 'New',
      ipConfig: {
        mgmtIp: '10.10.9.10/24',
        mgmtIpv6: 'fd00:9::10/64',
        loopbackIp: '10.255.9.10/32',
        signalingIp: '',
        userPlaneIp: '',
        asn: '64512',
        vrf: 'VRF_SYNC',
        vlans: '900',
        sliceSnssai: '',
      },
      specs: {
        capacity: '±30 ns ePRTC',
        subscribers: '',
        redundancy: '1+1',
        vcpu: 0,
        ramGb: 0,
        storageTb: 0,
        gpuSpec: '',
        l1Accel: '',
        rtKernel: false,
        sriovDpdk: false,
        ptpSyncClass: 'ePRTC-A',
        nic: '4x 10G SFP+',
        swVersion: 'G.8275.1',
        site: 'Metro-Hub',
        dc: 'Agg-Hub-01',
        rackId: 'RACK-01',
        rackRu: 40,
        rackHeightU: 1,
        unitCostUsd: 18500,
      },
      notes: 'Auto-inserted by ITU-T G.8271.1 sync validator.',
      customFields: [],
    });
    if (anchor) {
      next.links.push({
        id: `lnk-ptp-${Date.now()}`,
        sourceId: ptpId,
        sourcePort: 'S',
        targetId: anchor.id,
        targetPort: 'N',
        interfaceName: 'G.8275.1',
        plane: 'Sync',
        protocol: 'IEEE 1588v2',
        capacity: '1 Gbps',
        utilizationPct: 5,
        media: 'SMF-28',
        latencyMs: 0.05,
        opticalBudgetDb: 8,
        distanceKm: 5,
        mtu: 1500,
        qos: 'Class C',
        mefServiceType: 'E-Line',
        mefCirMbps: 1000,
        mefEirMbps: 1000,
        redundancy: '1+1',
        srcPortName: 'ptp0',
        srcIp: '10.10.9.10/24',
        dstPortName: 'ptp0',
        dstIp: '10.10.9.11/24',
        vlanId: '900',
        vrf: 'VRF_SYNC',
        routing: 'orthogonal',
        arrow: 'forward',
        dashed: true,
        notes: '',
      });
    }
    return next;
  }

  if (fixType.startsWith('fix-link:')) {
    const [, srcId, dstId, presetKey] = fixType.split(':');
    const preset = PRESET_MAP[presetKey] ?? PRESET_MAP['n4'];
    next.links.push({
      id: `lnk-fix-${Date.now()}`,
      sourceId: srcId,
      sourcePort: 'E',
      targetId: dstId,
      targetPort: 'W',
      interfaceName: preset.name,
      plane: preset.plane,
      protocol: preset.protocol,
      capacity: preset.defaultCapacity,
      utilizationPct: 25,
      media: 'SMF-28 / DC',
      latencyMs: preset.defaultLatencyMs,
      opticalBudgetDb: 0,
      distanceKm: 1,
      mtu: preset.defaultMtu,
      qos: preset.qos,
      mefServiceType: 'E-Line',
      mefCirMbps: 10000,
      mefEirMbps: 10000,
      redundancy: '1+1',
      srcPortName: 'et-0/0/1',
      srcIp: '172.16.99.1/31',
      dstPortName: 'et-0/0/2',
      dstIp: '172.16.99.0/31',
      vlanId: '200',
      vrf: 'VRF_5GC_SBA',
      routing: 'orthogonal',
      arrow: 'both',
      dashed: preset.dashed,
      notes: 'Auto-wired by SDO validator.',
    });
    return next;
  }

  return next;
}
