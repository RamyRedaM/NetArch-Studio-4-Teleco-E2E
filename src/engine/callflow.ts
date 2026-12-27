import { CanvasGraph, NetworkNode } from '../types/network';

export type Role = 'UE' | 'gNB' | 'Target gNB' | 'AMF' | 'SMF' | 'UPF' | 'AUSF' | 'UDM' | 'PCF' | 'P-CSCF' | 'S-CSCF' | 'TAS' | 'eNB' | 'MME' | 'HSS' | 'SGW' | 'PGW' | 'PCRF';

export interface FlowMessage {
  from: Role;
  to: Role;
  text: string;
  /** Reference point or service interface that carries it. */
  via: string;
}

export interface Procedure {
  id: string;
  title: string;
  spec: string;
  roles: Role[];
  messages: FlowMessage[];
}

const m = (from: Role, to: Role, via: string, text: string): FlowMessage => ({ from, to, via, text });

/** Main messages of each procedure, in order. Optional and conditional steps are left out. */
export const PROCEDURES: Procedure[] = [
  {
    id: 'registration',
    title: '5G registration',
    spec: '3GPP TS 23.502, 4.2.2.2 and TS 33.501, 6.1',
    roles: ['UE', 'gNB', 'AMF', 'AUSF', 'UDM', 'PCF'],
    messages: [
      m('UE', 'gNB', 'NR-Uu', 'RRC setup, Registration Request'),
      m('gNB', 'AMF', 'N2', 'Initial UE Message (Registration Request)'),
      m('AMF', 'AUSF', 'N12', 'Nausf_UEAuthentication_Authenticate Request'),
      m('AUSF', 'UDM', 'N13', 'Nudm_UEAuthentication_Get Request'),
      m('UDM', 'AUSF', 'N13', 'Authentication vector'),
      m('AUSF', 'AMF', 'N12', 'Authentication challenge'),
      m('AMF', 'UE', 'N1', 'Authentication Request'),
      m('UE', 'AMF', 'N1', 'Authentication Response'),
      m('AMF', 'AUSF', 'N12', 'Confirm authentication result'),
      m('AMF', 'UE', 'N1', 'Security Mode Command'),
      m('UE', 'AMF', 'N1', 'Security Mode Complete'),
      m('AMF', 'UDM', 'N8', 'Nudm_UECM_Registration'),
      m('AMF', 'UDM', 'N8', 'Nudm_SDM_Get (subscription data)'),
      m('AMF', 'PCF', 'N15', 'Npcf_AMPolicyControl_Create'),
      m('AMF', 'gNB', 'N2', 'Initial Context Setup Request (Registration Accept)'),
      m('gNB', 'UE', 'NR-Uu', 'Registration Accept'),
      m('UE', 'AMF', 'N1', 'Registration Complete'),
    ],
  },
  {
    id: 'pdu-session',
    title: 'PDU session',
    spec: '3GPP TS 23.502, 4.3.2.2.1',
    roles: ['UE', 'gNB', 'AMF', 'SMF', 'UDM', 'PCF', 'UPF'],
    messages: [
      m('UE', 'AMF', 'N1', 'PDU Session Establishment Request'),
      m('AMF', 'SMF', 'N11', 'Nsmf_PDUSession_CreateSMContext Request'),
      m('SMF', 'UDM', 'N10', 'Nudm_SDM_Get (session subscription)'),
      m('SMF', 'AMF', 'N11', 'CreateSMContext Response'),
      m('SMF', 'PCF', 'N7', 'Npcf_SMPolicyControl_Create'),
      m('SMF', 'UPF', 'N4', 'N4 Session Establishment Request'),
      m('UPF', 'SMF', 'N4', 'N4 Session Establishment Response'),
      m('SMF', 'AMF', 'N11', 'Namf_Communication_N1N2MessageTransfer'),
      m('AMF', 'gNB', 'N2', 'PDU Session Resource Setup Request'),
      m('gNB', 'UE', 'NR-Uu', 'RRC Reconfiguration (Establishment Accept)'),
      m('gNB', 'AMF', 'N2', 'PDU Session Resource Setup Response'),
      m('gNB', 'UPF', 'N3', 'First uplink data'),
      m('AMF', 'SMF', 'N11', 'Nsmf_PDUSession_UpdateSMContext Request'),
      m('SMF', 'UPF', 'N4', 'N4 Session Modification Request'),
      m('UPF', 'gNB', 'N3', 'First downlink data'),
    ],
  },
  {
    id: 'handover',
    title: 'Xn handover',
    spec: '3GPP TS 23.502, 4.9.1.2.2 and TS 38.300, 9.2.3.2',
    roles: ['UE', 'gNB', 'Target gNB', 'AMF', 'SMF', 'UPF'],
    messages: [
      m('UE', 'gNB', 'NR-Uu', 'Measurement Report'),
      m('gNB', 'Target gNB', 'Xn', 'Handover Request'),
      m('Target gNB', 'gNB', 'Xn', 'Handover Request Acknowledge'),
      m('gNB', 'UE', 'NR-Uu', 'RRC Reconfiguration (handover command)'),
      m('gNB', 'Target gNB', 'Xn', 'SN Status Transfer, data forwarding'),
      m('UE', 'Target gNB', 'NR-Uu', 'RRC Reconfiguration Complete'),
      m('Target gNB', 'AMF', 'N2', 'Path Switch Request'),
      m('AMF', 'SMF', 'N11', 'Nsmf_PDUSession_UpdateSMContext Request'),
      m('SMF', 'UPF', 'N4', 'N4 Session Modification Request'),
      m('UPF', 'SMF', 'N4', 'N4 Session Modification Response'),
      m('SMF', 'AMF', 'N11', 'UpdateSMContext Response'),
      m('AMF', 'Target gNB', 'N2', 'Path Switch Request Acknowledge'),
      m('Target gNB', 'gNB', 'Xn', 'UE Context Release'),
    ],
  },
  {
    id: 'vonr',
    title: 'VoNR call',
    spec: '3GPP TS 23.228, TS 24.229 and GSMA NG.114',
    roles: ['UE', 'gNB', 'AMF', 'SMF', 'UPF', 'PCF', 'P-CSCF', 'S-CSCF', 'TAS'],
    messages: [
      m('UE', 'P-CSCF', 'Gm', 'SIP INVITE (SDP offer)'),
      m('P-CSCF', 'S-CSCF', 'Mw', 'SIP INVITE'),
      m('S-CSCF', 'TAS', 'ISC', 'SIP INVITE (service logic)'),
      m('TAS', 'S-CSCF', 'ISC', 'SIP INVITE (towards the called party)'),
      m('S-CSCF', 'P-CSCF', 'Mw', '183 Session Progress (SDP answer)'),
      m('P-CSCF', 'PCF', 'N5', 'Npcf_PolicyAuthorization_Create'),
      m('PCF', 'SMF', 'N7', 'Npcf_SMPolicyControl_UpdateNotify (5QI 1)'),
      m('SMF', 'UPF', 'N4', 'N4 Session Modification Request'),
      m('SMF', 'AMF', 'N11', 'Namf_Communication_N1N2MessageTransfer'),
      m('AMF', 'gNB', 'N2', 'PDU Session Resource Modify Request'),
      m('gNB', 'UE', 'NR-Uu', 'RRC Reconfiguration (voice QoS flow)'),
      m('P-CSCF', 'UE', 'Gm', '183 Session Progress, 180 Ringing'),
      m('P-CSCF', 'UE', 'Gm', '200 OK (call answered)'),
      m('UE', 'P-CSCF', 'Gm', 'ACK'),
      m('UE', 'UPF', 'N3', 'RTP voice (EVS or AMR-WB)'),
    ],
  },
  {
    id: 'lte-attach',
    title: '4G attach',
    spec: '3GPP TS 23.401, 5.3.2.1',
    roles: ['UE', 'eNB', 'MME', 'HSS', 'SGW', 'PGW', 'PCRF'],
    messages: [
      m('UE', 'eNB', 'LTE-Uu', 'RRC setup, Attach Request'),
      m('eNB', 'MME', 'S1-MME', 'Initial UE Message (Attach Request)'),
      m('MME', 'HSS', 'S6a', 'Authentication Information Request'),
      m('HSS', 'MME', 'S6a', 'Authentication Information Answer'),
      m('MME', 'UE', 'NAS', 'Authentication Request'),
      m('UE', 'MME', 'NAS', 'Authentication Response'),
      m('MME', 'UE', 'NAS', 'Security Mode Command'),
      m('UE', 'MME', 'NAS', 'Security Mode Complete'),
      m('MME', 'HSS', 'S6a', 'Update Location Request'),
      m('HSS', 'MME', 'S6a', 'Update Location Answer'),
      m('MME', 'SGW', 'S11', 'Create Session Request'),
      m('SGW', 'PGW', 'S5/S8', 'Create Session Request'),
      m('PGW', 'PCRF', 'Gx', 'Credit Control Request (policy)'),
      m('PGW', 'SGW', 'S5/S8', 'Create Session Response'),
      m('SGW', 'MME', 'S11', 'Create Session Response'),
      m('MME', 'eNB', 'S1-MME', 'Initial Context Setup Request (Attach Accept)'),
      m('eNB', 'UE', 'LTE-Uu', 'RRC Reconfiguration (Attach Accept)'),
      m('eNB', 'MME', 'S1-MME', 'Initial Context Setup Response'),
      m('UE', 'MME', 'NAS', 'Attach Complete'),
      m('MME', 'SGW', 'S11', 'Modify Bearer Request'),
    ],
  },
];

const TYPES: Record<Role, string[]> = {
  UE: ['ue-phone', 'fwa-cpe', 'xr-glasses', 'iot-sensor', 'agv', 'cv2x', 'drone'],
  gNB: ['gnb', 'o-cu-cp', 'gnb-cu-cp', 'vcu', 'small-cell', 'anb'],
  'Target gNB': ['gnb', 'o-cu-cp', 'gnb-cu-cp', 'vcu', 'small-cell', 'anb'],
  AMF: ['amf'],
  SMF: ['smf'],
  UPF: ['upf-psa', 'upf-edge'],
  AUSF: ['ausf'],
  UDM: ['udm'],
  PCF: ['pcf'],
  'P-CSCF': ['p-cscf'],
  'S-CSCF': ['s-cscf'],
  TAS: ['tas'],
  eNB: ['enb', 'o-enb'],
  MME: ['mme'],
  HSS: ['hss'],
  SGW: ['sgw', 'sgw-c'],
  PGW: ['pgw', 'pgw-c'],
  PCRF: ['pcrf'],
};

/** A combined element, such as "AMF/SMF" or "UDM/HSS", plays every role in its name. */
function plays(n: NetworkNode, role: Role): boolean {
  if (TYPES[role].includes(n.type)) return true;
  if (role === 'UE' || role === 'gNB' || role === 'Target gNB') return false;
  return n.name.toUpperCase().split(/[^A-Z0-9-]+/).some((w) => w === role.toUpperCase());
}

export interface CheckedMessage extends FlowMessage {
  status: 'ok' | 'no-path' | 'missing';
  /** Nodes on the way, both ends included. */
  path: string[];
  links: string[];
}

export interface CheckedFlow {
  procedure: Procedure;
  actors: Partial<Record<Role, NetworkNode>>;
  missing: Role[];
  messages: CheckedMessage[];
}

/** Follows each message of a procedure over the links that are drawn. A UE that is not drawn is assumed at the radio node. */
export function checkFlow(graph: CanvasGraph, procedure: Procedure): CheckedFlow {
  const near = new Map<string, Array<{ to: string; link: string }>>(graph.nodes.map((n) => [n.id, []]));
  for (const l of graph.links) {
    near.get(l.sourceId)?.push({ to: l.targetId, link: l.id });
    near.get(l.targetId)?.push({ to: l.sourceId, link: l.id });
  }
  const route = (a: string, b: string): { path: string[]; links: string[] } | null => {
    if (a === b) return { path: [a], links: [] };
    const from = new Map<string, { id: string; link: string } | null>([[a, null]]);
    const queue = [a];
    for (const id of queue) {
      for (const n of near.get(id) ?? []) {
        if (from.has(n.to)) continue;
        from.set(n.to, { id, link: n.link });
        if (n.to === b) {
          const path = [b];
          const links: string[] = [];
          for (let p = from.get(b); p; p = from.get(p.id)) {
            path.unshift(p.id);
            links.unshift(p.link);
          }
          return { path, links };
        }
        queue.push(n.to);
      }
    }
    return null;
  };

  const actors: CheckedFlow['actors'] = {};
  for (const role of procedure.roles) {
    const all = graph.nodes.filter((n) => plays(n, role));
    // The exact type wins over a name that only mentions the role
    all.sort((a, b) => Number(TYPES[role].includes(b.type)) - Number(TYPES[role].includes(a.type)));
    const pick = role === 'Target gNB' ? all.filter((n) => n.id !== actors.gNB?.id)[0] : all[0];
    if (pick) actors[role] = pick;
  }
  const radio = procedure.roles.includes('gNB') ? 'gNB' : 'eNB';
  const missing = procedure.roles.filter((r) => !actors[r] && r !== 'UE');
  // Without a drawn UE, its messages start at the radio node they pass through
  const at = (r: Role, other: Role) => actors[r] ?? (r === 'UE' ? actors[other === 'Target gNB' ? 'Target gNB' : radio] : undefined);
  const messages = procedure.messages.map((x): CheckedMessage => {
    const [a, b] = [at(x.from, x.to), at(x.to, x.from)];
    if (!a || !b) return { ...x, status: 'missing', path: [], links: [] };
    const r = route(a.id, b.id);
    return r ? { ...x, status: 'ok', ...r } : { ...x, status: 'no-path', path: [], links: [] };
  });
  return { procedure, actors, missing, messages };
}

/** The first procedure the design can play, so the panel opens on something useful. */
export function bestProcedure(graph: CanvasGraph): string {
  let best = PROCEDURES[0].id;
  let most = 0;
  for (const p of PROCEDURES) {
    const { messages } = checkFlow(graph, p);
    const share = messages.filter((x) => x.status === 'ok').length / messages.length;
    if (share > most) [best, most] = [p.id, share];
  }
  return best;
}
