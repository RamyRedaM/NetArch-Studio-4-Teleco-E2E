import { parseGbps } from './capacity';
import { nextName } from './edit';
import { AddressPool, bare, usedAddresses } from './ipam';
import { makeLink, makeNode, newId } from './make';
import { findCutNodes } from './resilience';
import {
  CanvasGraph,
  NetworkLink,
  NetworkNode,
  ValidationFinding,
} from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { PRESET_MAP } from '../data/interfaces';
import { chooseOptimalPorts } from './router';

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
    const ip = n.ipConfig;
    // The same address with another mask is still the same address. Loopbacks have a rule of their own (IETF-04).
    for (const k of new Set([ip.mgmtIp, ip.mgmtIpv6, ip.signalingIp, ip.userPlaneIp].map(bare).filter(Boolean))) {
      ipMap.set(k, [...(ipMap.get(k) ?? []), n]);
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
        message: `IP address ${ip} is assigned to more than one node: ${list.map((n) => n.name).join(', ')}.`,
        remediationLabel: 'Re-run Auto-IPAM',
        fixType: 'fix-auto-ipam',
      });
    }
  }

  // The same address may be used again in another VRF, but not twice in one
  const linkIps = new Map<string, NetworkLink[]>();
  for (const l of links) {
    for (const ip of new Set([bare(l.srcIp), bare(l.dstIp)].filter(Boolean))) {
      const k = `${l.vrf.trim()}|${ip}`;
      linkIps.set(k, [...(linkIps.get(k) ?? []), l]);
    }
    if (l.srcIp.trim() && bare(l.srcIp) === bare(l.dstIp)) linkIps.set(`${l.id}|${bare(l.srcIp)}`, [l, l]);
  }
  for (const [k, list] of linkIps) {
    if (list.length < 2) continue;
    const ip = k.slice(k.lastIndexOf('|') + 1);
    findings.push({
      id: `dup-link-ip-${k}`,
      ruleId: 'IETF-06',
      sdo: 'IETF',
      specRef: 'IPv4 IPAM Uniqueness',
      severity: 'error',
      entityIds: [...new Set(list.map((l) => l.id))],
      message: `Link address ${ip} is used more than once: ${list.map((l) => l.interfaceName).join(', ')}.`,
      remediationLabel: 'Re-run Auto-IPAM',
      fixType: 'fix-auto-ipam',
    });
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
    if (validVlans(l.vlanId)) continue;
    findings.push({
      id: `ieee-vlan-${l.id}`,
      ruleId: 'IEEE-01',
      sdo: 'IEEE',
      specRef: 'IEEE 802.1Q',
      severity: 'error',
      entityIds: [l.id],
      message: `Link "${l.interfaceName}" has VLAN "${l.vlanId}". VLAN IDs must be numbers from 1 to 4094.`,
      remediationLabel: 'Reset VLAN 100',
      fixType: `fix-vlan:${l.id}`,
    });
  }
  for (const n of nodes) {
    if (validVlans(n.ipConfig.vlans)) continue;
    findings.push({
      id: `ieee-vlan-${n.id}`,
      ruleId: 'IEEE-01',
      sdo: 'IEEE',
      specRef: 'IEEE 802.1Q',
      severity: 'error',
      entityIds: [n.id],
      message: `"${n.name}" has VLAN "${n.ipConfig.vlans}". VLAN IDs must be numbers from 1 to 4094.`,
      remediationLabel: 'Reset VLAN 100',
      fixType: `fix-node-vlan:${n.id}`,
    });
  }

  // MEF: the committed rate must fit the line. CIR and EIR are independent of each other (MEF 10.4).
  for (const l of links) {
    if (!/\b(mef|uni|enni)\b/i.test(l.interfaceName)) continue;
    const line = (parseGbps(l.capacity) ?? 0) * 1000;
    if (!line || l.mefCirMbps <= line) continue;
    findings.push({
      id: `mef-cir-${l.id}`,
      ruleId: 'MEF-01',
      sdo: 'MEF',
      specRef: 'MEF 10.4',
      severity: 'error',
      entityIds: [l.id],
      message: `MEF link "${l.interfaceName}" commits ${l.mefCirMbps} Mbps (CIR), more than the ${l.capacity} of the link.`,
      remediationLabel: 'Set CIR to Link Rate',
      fixType: `fix-mef:${l.id}`,
    });
  }

  findings.push(...moreRules(graph));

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

/** One VLAN, a list, a range or a stacked pair such as 100, 110-120 or 200.30. Words such as "untagged" and an empty field are fine. */
export function validVlans(text: string): boolean {
  const s = text.trim();
  if (!s || /^(untagged|native|none|trunk|all|n\/a|-)$/i.test(s)) return true;
  return s.split(/[\s,;/.+-]+/).filter(Boolean).every((x) => /^\d+$/.test(x) && Number(x) >= 1 && Number(x) <= 4094);
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\/(?:3[0-2]|[12]?\d))?$/;
const IPV6 = /^(?=.*:)(?!.*:::)(?!.*::.*::)[0-9a-f:]{2,39}(?:\/(?:12[0-8]|1[01]\d|\d?\d))?$/i;
const toNumber = (ip: string) => ip.split('/')[0].split('.').reduce((a, o) => a * 256 + Number(o), 0);

/** S-NSSAI: slice type 0 to 255, and an optional differentiator of six hexadecimal digits (3GPP TS 23.003, 28.4.2). */
export function validSnssai(text: string): boolean {
  const sst = text.match(/SST\s*=\s*(\w+)/i);
  const sd = text.match(/SD\s*=\s*(\w+)/i);
  if (sst && !(/^\d{1,3}$/.test(sst[1]) && Number(sst[1]) <= 255)) return false;
  return !sd || /^[0-9a-f]{6}$/i.test(sd[1]);
}

/** Rules added in v1.3. Each one names the document it comes from. */
function moreRules(graph: CanvasGraph): ValidationFinding[] {
  const { nodes, links } = graph;
  const out: ValidationFinding[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const of = (...types: string[]) => nodes.filter((n) => types.includes(n.type));
  const joined = (a: NetworkNode[], b: NetworkNode[]) => a.some((x) => b.some((y) => hasLinkBetween(links, x.id, y.id)));
  const near = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const l of links) {
    near.get(l.sourceId)?.push(l.targetId);
    near.get(l.targetId)?.push(l.sourceId);
  }
  /** Hops from any of the start nodes to every node they reach. */
  const hops = (start: NetworkNode[]) => {
    const d = new Map(start.map((n) => [n.id, 0]));
    const queue = start.map((n) => n.id);
    for (const id of queue) for (const o of near.get(id) ?? []) if (!d.has(o)) {
      d.set(o, d.get(id)! + 1);
      queue.push(o);
    }
    return d;
  };
  const pair = (id: string, ruleId: string, sdo: ValidationFinding['sdo'], specRef: string, a: NetworkNode[], b: NetworkNode[], message: string, label: string, preset: string, severity: ValidationFinding['severity'] = 'warning') => {
    if (!a.length || !b.length || joined(a, b)) return;
    out.push({ id, ruleId, sdo, specRef, severity, entityIds: [a[0].id, b[0].id], message, remediationLabel: label, fixType: `fix-link:${a[0].id}:${b[0].id}:${preset}` });
  };

  // 3GPP
  const cp = of('gnb-cu-cp', 'o-cu-cp');
  const up = of('gnb-cu-up', 'o-cu-up');
  pair('cu-e1', '3GPP-04', '3GPP', 'TS 38.401 / TS 38.460', cp, up, 'CU-CP and CU-UP are both present without an E1 link between them.', 'Wire E1 Link', 'e1');
  pair('mme-s6a', '3GPP-05', '3GPP', 'TS 23.401 / TS 29.272', of('mme'), of('hss'), 'MME and HSS are both present without an S6a link for authentication and subscription data.', 'Wire S6a Link', 's6a');
  const reachAmf = hops(of('amf'));
  for (const s of of('smf')) {
    if (of('amf').length && !reachAmf.has(s.id)) {
      out.push({ id: `amf-smf-${s.id}`, ruleId: '3GPP-06', sdo: '3GPP', specRef: 'TS 23.501 (N11)', severity: 'error', entityIds: [s.id, of('amf')[0].id], message: `SMF "${s.name}" has no path to any AMF, so no PDU session can be set up.`, remediationLabel: 'Wire N11 Link', fixType: `fix-link:${of('amf')[0].id}:${s.id}:n11` });
    }
  }
  for (const n of nodes) {
    if (n.ipConfig.sliceSnssai && !validSnssai(n.ipConfig.sliceSnssai)) {
      out.push({ id: `snssai-${n.id}`, ruleId: '3GPP-07', sdo: '3GPP', specRef: 'TS 23.003, 28.4.2', severity: 'warning', entityIds: [n.id], message: `"${n.name}" has an S-NSSAI outside the format: SST must be 0 to 255 and SD six hexadecimal digits.`, remediationLabel: 'Set SST=1/SD=000001', fixType: `fix-snssai:${n.id}` });
    }
  }
  for (const l of links) {
    if (/\bN32\b/i.test(l.interfaceName) && ![l.sourceId, l.targetId].some((id) => byId.get(id)?.type === 'sepp')) {
      out.push({ id: `sepp-${l.id}`, ruleId: '3GPP-08', sdo: '3GPP', specRef: 'TS 33.501 (N32)', severity: 'error', entityIds: [l.id], message: `Roaming link "${l.interfaceName}" does not end at a SEPP.` });
    }
  }

  // O-RAN Alliance
  const dus = of('o-du', 'vdu', 'gnb-du');
  // Some designs draw the DU inside another element, so without any O-DU only an unconnected O-RU is reported
  const reachDu = hops(dus);
  for (const r of of('o-ru')) {
    if (dus.length ? !reachDu.has(r.id) : !near.get(r.id)!.length) {
      out.push({ id: `oru-${r.id}`, ruleId: 'ORAN-02', sdo: 'O-RAN', specRef: 'O-RAN.WG4.CUS', severity: 'error', entityIds: [r.id], message: `"${r.name}" has no path to an O-DU, so it has no Open Fronthaul.`, ...(dus[0] ? { remediationLabel: 'Wire Open-FH Link', fixType: `fix-link:${r.id}:${dus[0].id}:open-fh` } : {}) });
    }
  }
  const nrt = of('near-rt-ric');
  pair('ric-e2', 'ORAN-03', 'O-RAN', 'O-RAN.WG3.E2GAP', nrt, [...cp, ...up, ...dus], 'The Near-RT RIC has no E2 link to an O-CU or O-DU, so it controls nothing.', 'Wire E2 Link', 'e2');
  pair('ric-a1', 'ORAN-04', 'O-RAN', 'O-RAN.WG2.A1GAP', of('non-rt-ric'), nrt, 'Non-RT RIC and Near-RT RIC are both present without an A1 policy link.', 'Wire A1 Link', 'a1');

  // ITU-T timing
  const gms = of('ptp-gm');
  if (gms.length) {
    const d = hops(gms);
    for (const n of of('gnb', 'anb', 'o-ru', 'o-du')) {
      const h = d.get(n.id);
      if (h === undefined) out.push({ id: `ptp-reach-${n.id}`, ruleId: 'ITU-02', sdo: 'ITU', specRef: 'G.8271.1 / G.8275.1', severity: 'warning', entityIds: [n.id], message: `"${n.name}" has no path to the PTP Grandmaster, so it gets no phase sync over the network.` });
      else if (h > 11) out.push({ id: `ptp-hops-${n.id}`, ruleId: 'ITU-03', sdo: 'ITU', specRef: 'G.8271.1', severity: 'warning', entityIds: [n.id], message: `"${n.name}" is ${h} hops from the PTP Grandmaster. The reference chain has 10 boundary clocks: check the time error budget.` });
    }
  }
  for (const l of links) {
    // About 4.9 microseconds per km of fibre (group index 1.468, ITU-T G.652 fibre)
    const floor = l.distanceKm * 0.0049;
    if (l.latencyMs > 0 && floor > l.latencyMs * 1.02) {
      out.push({ id: `light-${l.id}`, ruleId: 'ITU-04', sdo: 'ITU', specRef: 'G.652', severity: 'warning', entityIds: [l.id], message: `Link "${l.interfaceName}" states ${l.latencyMs} ms for ${l.distanceKm} km, but light in fibre needs ${floor.toFixed(2)} ms.`, remediationLabel: 'Set Fibre Delay', fixType: `fix-lat:${l.id}:${(floor * 1.05).toFixed(3)}` });
    }
    if (/open-fh|ecpri|cpri|pon/i.test(l.interfaceName) && l.opticalBudgetDb > 0) {
      const loss = l.distanceKm * 0.35 + 1;
      if (loss > l.opticalBudgetDb) out.push({ id: `loss-${l.id}`, ruleId: 'ITU-05', sdo: 'ITU', specRef: 'G.652', severity: 'warning', entityIds: [l.id], message: `Link "${l.interfaceName}" loses about ${loss.toFixed(1)} dB over ${l.distanceKm} km (0.35 dB/km plus connectors), more than its optical budget of ${l.opticalBudgetDb} dB.` });
    }
  }

  // IETF addressing
  const loops = new Map<string, NetworkNode[]>();
  for (const n of nodes) {
    const ip = n.ipConfig;
    const k = ip.loopbackIp.trim().split('/')[0];
    if (k) loops.set(k, [...(loops.get(k) ?? []), n]);
    const bad = [ip.mgmtIp, ip.loopbackIp, ip.signalingIp, ip.userPlaneIp].map((x) => x.trim()).find((x) => x && !IPV4.test(x) && !IPV6.test(x)) ?? (ip.mgmtIpv6.trim() && !IPV6.test(ip.mgmtIpv6.trim()) ? ip.mgmtIpv6 : undefined);
    if (bad) out.push({ id: `ip-form-${n.id}`, ruleId: 'IETF-03', sdo: 'IETF', specRef: 'RFC 791 / RFC 4291', severity: 'error', entityIds: [n.id], message: `"${n.name}" has "${bad}", which is not a valid IP address.`, remediationLabel: 'Re-run Auto-IPAM', fixType: 'fix-auto-ipam' });
  }
  for (const [ip, list] of loops) {
    if (list.length > 1) out.push({ id: `loop-${ip}`, ruleId: 'IETF-04', sdo: 'IETF', specRef: 'RFC 6286 / RFC 2328', severity: 'error', entityIds: list.map((n) => n.id), message: `Loopback ${ip} is used by ${list.map((n) => n.name).join(', ')}. Router IDs must be unique.`, remediationLabel: 'Re-run Auto-IPAM', fixType: 'fix-auto-ipam' });
  }
  for (const l of links) {
    const [a, b] = [l.srcIp.trim(), l.dstIp.trim()];
    if (!IPV4.test(a) || !IPV4.test(b) || !a.includes('/') || !b.includes('/')) continue;
    const [pa, pb] = [Number(a.split('/')[1]), Number(b.split('/')[1])];
    const net = (ip: string) => Math.floor(toNumber(ip) / 2 ** (32 - pa));
    if (pa !== pb || net(a) !== net(b)) out.push({ id: `p2p-${l.id}`, ruleId: 'IETF-05', sdo: 'IETF', specRef: 'RFC 3021', severity: 'error', entityIds: [l.id], message: `The two ends of "${l.interfaceName}" (${a} and ${b}) are not in the same subnet.`, remediationLabel: 'Re-run Auto-IPAM', fixType: 'fix-auto-ipam' });
  }

  // ETSI NFV
  pair('nfv-vnfm', 'ETSI-02', 'ETSI', 'GS NFV-MAN 001 (Or-Vnfm)', of('nfvo'), of('vnfm'), 'NFVO and VNFM are both present without an Or-Vnfm link.', 'Wire Or-Vnfm Link', 'or-vnfm');
  pair('nfv-vim', 'ETSI-03', 'ETSI', 'GS NFV-MAN 001 (Or-Vi)', of('nfvo'), of('vim'), 'NFVO and VIM are both present without an Or-Vi link.', 'Wire Or-Vi Link', 'or-vi');
  return out;
}

export function applyValidationFix(
  graph: CanvasGraph,
  fixType: string,
  runAutoIpam: (g: CanvasGraph) => CanvasGraph,
  /** The project's other canvases, whose addresses must not be reused. */
  others: CanvasGraph[] = []
): CanvasGraph {
  const next: CanvasGraph = {
    ...graph,
    nodes: graph.nodes.map((n) => ({ ...n, ipConfig: { ...n.ipConfig }, specs: { ...n.specs } })),
    links: graph.links.map((l) => ({ ...l })),
    containers: graph.containers.map((c) => ({ ...c })),
    annotations: [...graph.annotations],
  };

  if (fixType === 'fix-dup-names') {
    const seen = new Set<string>();
    const used = new Set(next.nodes.map((n) => n.name.trim().toLowerCase()));
    next.nodes = next.nodes.map((n) => {
      const k = n.name.trim().toLowerCase();
      if (!seen.has(k)) return seen.add(k), n;
      const name = nextName(n.name.trim(), used);
      used.add(name.toLowerCase());
      return { ...n, name };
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

  if (fixType.startsWith('fix-node-vlan:')) {
    const id = fixType.slice('fix-node-vlan:'.length);
    next.nodes = next.nodes.map((n) => (n.id === id ? { ...n, ipConfig: { ...n.ipConfig, vlans: '100' } } : n));
    return next;
  }

  if (fixType.startsWith('fix-mef:')) {
    const id = fixType.slice('fix-mef:'.length);
    next.links = next.links.map((l) => (l.id === id ? { ...l, mefCirMbps: Math.round((parseGbps(l.capacity) ?? 0) * 1000) } : l));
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

  const names = new Set(next.nodes.map((n) => n.name.trim().toLowerCase()));
  const nameFor = (name: string) => (names.has(name.toLowerCase()) ? nextName(name, names) : name);
  const pool = () => new AddressPool(usedAddresses([next, ...others]));

  if (fixType === 'fix-add-nrf') {
    const anchor = next.nodes.find((n) => n.type === 'amf') ?? next.nodes[0];
    const free = pool();
    const nrf = makeNode('nrf', nameFor('NRF-01'), anchor.x, Math.max(40, anchor.y - 130), free.node(), {
      zoneId: anchor.zoneId,
      notes: 'Auto-inserted by 3GPP TS 23.501 validator.',
      specs: { ...anchor.specs, capacity: '100k Reg/s', vcpu: 8, ramGb: 32, storageTb: 2, gpuSpec: '', l1Accel: '', rtKernel: false, sriovDpdk: false, unitCostUsd: 12000 },
    });
    next.nodes.push(nrf);
    next.links.push(makeLink(anchor, nrf, ['N', 'S'], free.link(), { interfaceName: 'Nnrf', plane: 'SBA', protocol: 'HTTP/2 mTLS', capacity: '25 Gbps', media: 'DC Fabric', latencyMs: 1, opticalBudgetDb: 0, distanceKm: 0.1, mtu: 1500, vlanId: '210', dashed: false }));
    return next;
  }

  if (fixType === 'fix-add-ptp') {
    const anchor = next.nodes.find((n) => ['gnb', 'o-ru', 'o-du', 'anb'].includes(n.type)) ?? next.nodes[0];
    const free = pool();
    const gm = makeNode('ptp-gm', nameFor('PTP-GM-01'), anchor.x + 170, Math.max(40, anchor.y - 120), free.node(), { notes: 'Auto-inserted by ITU-T G.8271.1 sync validator.' });
    next.nodes.push(gm);
    next.links.push(makeLink(gm, anchor, ['S', 'N'], free.link(), { interfaceName: 'G.8275.1', plane: 'Sync', protocol: 'IEEE 1588v2', capacity: '1 Gbps', utilizationPct: 5, latencyMs: 0.05, mtu: 1500, vlanId: '900', vrf: 'VRF_SYNC', arrow: 'forward', dashed: true }));
    return next;
  }

  if (fixType.startsWith('fix-snssai:')) {
    const id = fixType.slice('fix-snssai:'.length);
    next.nodes = next.nodes.map((n) => (n.id === id ? { ...n, ipConfig: { ...n.ipConfig, sliceSnssai: 'SST=1/SD=000001' } } : n));
  }
  if (fixType.startsWith('fix-link:')) {
    const [, srcId, dstId, presetKey] = fixType.split(':');
    const preset = PRESET_MAP[presetKey] ?? PRESET_MAP['n4'];
    const [src, dst] = [srcId, dstId].map((id) => next.nodes.find((n) => n.id === id));
    if (!src || !dst) return next;
    next.links.push(
      makeLink(src, dst, chooseOptimalPorts(src, dst), pool().link(), {
        id: newId('lnk-fix'),
        interfaceName: preset.name,
        plane: preset.plane,
        protocol: preset.protocol,
        capacity: preset.defaultCapacity,
        latencyMs: preset.defaultLatencyMs,
        distanceKm: 1,
        mtu: preset.defaultMtu,
        qos: preset.qos,
        dashed: preset.dashed,
        notes: 'Auto-wired by SDO validator.',
      })
    );
    return next;
  }

  return next;
}
