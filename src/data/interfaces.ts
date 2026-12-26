import { InterfacePreset, NetworkNode, PlaneType } from '../types/network';
import { ELEMENT_MAP } from './library';

export const PLANE_STYLES: Record<
  PlaneType,
  { color: string; dash: string; label: string; width: number }
> = {
  Control: { color: '#38bdf8', dash: '6 4', label: 'Control Plane', width: 2 },
  User: { color: '#10b981', dash: '', label: 'User / Data Plane', width: 2.3 },
  SBA: { color: '#a855f7', dash: '', label: '5GC SBA (HTTP/2)', width: 2.6 },
  IMS: { color: '#f59e0b', dash: '7 3', label: 'IMS Voice (SIP/RTP)', width: 2 },
  'AI-Plane': { color: '#ec4899', dash: '', label: 'AI-Plane / 6G', width: 2.2 },
  Mgmt: { color: '#94a3b8', dash: '2 4', label: 'OAM / Mgmt', width: 1.6 },
  Sync: { color: '#f43f5e', dash: '8 3 2 3', label: 'Timing / Sync (PTP)', width: 1.9 },
  Optical: { color: '#f97316', dash: '', label: 'Optical / Fronthaul', width: 2.6 },
};

const ip = (
  id: string,
  name: string,
  plane: PlaneType,
  protocol: string,
  defaultCapacity: string,
  defaultMtu: number,
  defaultLatencyMs: number,
  qos: string,
  sdoRef: string,
  dashed: boolean,
  plainDescription: string
): InterfacePreset => ({
  id, name, plane, protocol, defaultCapacity, defaultMtu, defaultLatencyMs, qos, sdoRef, dashed, plainDescription,
});

export const INTERFACE_PRESETS: InterfacePreset[] = [
  // 2G / 3G
  ip('um', 'Um', 'User', 'GSM RF', '240 kbps', 1500, 15, 'CS/PS', '3GPP TS 45.001', false, '2G GSM air interface'),
  ip('abis', 'Abis', 'Control', 'TDM/IP', '100 Mbps', 1500, 5, 'EF', '3GPP TS 48.058', true, 'BTS to BSC signaling & voice'),
  ip('a-if', 'A', 'Control', 'SCTP/M3UA', '1 Gbps', 1500, 4, 'EF', '3GPP TS 48.008', true, 'BSC to MSC-S control interface'),
  ip('gb', 'Gb', 'User', 'NS/BSSGP', '1 Gbps', 1500, 6, 'AF31', '3GPP TS 48.018', false, 'PCU/BSC to SGSN GPRS data'),
  ip('gr', 'Gr', 'Control', 'MAP/SS7', '100 Mbps', 1500, 8, 'CS6', '3GPP TS 29.002', true, 'SGSN to HLR subscriber signaling'),
  ip('gn', 'Gn', 'User', 'GTPv1-U/C', '10 Gbps', 1600, 5, 'AF31', '3GPP TS 29.060', false, 'SGSN to GGSN packet tunnel'),
  ip('gi', 'Gi', 'User', 'IPv4/IPv6', '40 Gbps', 1500, 5, 'BE', '3GPP TS 29.061', false, 'GGSN to external PDN/Internet'),
  ip('iub', 'Iub', 'User', 'NBAP/FP', '1 Gbps', 1500, 5, 'AF41', '3GPP TS 25.430', false, 'NodeB to RNC transport link'),
  ip('iur', 'Iur', 'Control', 'RNSAP', '1 Gbps', 1500, 5, 'AF41', '3GPP TS 25.420', true, 'Inter-RNC soft handover link'),
  ip('iu-cs', 'Iu-CS', 'Control', 'RANAP/RTP', '1 Gbps', 1500, 4, 'EF', '3GPP TS 25.410', true, 'RNC to MSC-S/MGW voice link'),
  ip('iu-ps', 'Iu-PS', 'User', 'GTP-U/RANAP', '10 Gbps', 1600, 5, 'AF31', '3GPP TS 25.410', false, 'RNC to SGSN packet data link'),
  ip('mc', 'Mc', 'Control', 'H.248/GCP', '1 Gbps', 1500, 3, 'CS6', '3GPP TS 29.232', true, 'MSC-S control of CS-MGW'),
  ip('nb', 'Nb', 'User', 'RTP/IP', '10 Gbps', 1500, 4, 'EF', '3GPP TS 29.414', false, 'Media Gateway bearer interface'),
  ip('map-ss7', 'MAP/SS7', 'Control', 'SIGTRAN/M3UA', '100 Mbps', 1500, 10, 'CS6', 'ITU-T Q.700', true, 'Legacy mobile signaling core'),

  // 4G EPC
  ip('lte-uu', 'LTE-Uu', 'User', 'OFDMA/RF', '1 Gbps', 1500, 10, 'QCI 1-9', '3GPP TS 36.300', false, '4G LTE air interface'),
  ip('cpri', 'CPRI', 'Optical', 'CPRI v7', '10G/25G', 1500, 0.1, 'EF', 'CPRI Spec v7', false, 'BBU to RRU constant-rate fronthaul'),
  ip('ecpri', 'eCPRI', 'Optical', 'eCPRI/Eth', '25G', 1600, 0.1, '802.1CM', 'eCPRI 2.0', false, 'Packetized Ethernet fronthaul'),
  ip('x2-c', 'X2-C', 'Control', 'SCTP/X2AP', '1 Gbps', 1500, 4, 'AF41', '3GPP TS 36.423', true, 'Inter-eNB / EN-DC control'),
  ip('x2-u', 'X2-U', 'User', 'GTP-U', '10 Gbps', 1600, 3, 'AF31', '3GPP TS 36.425', false, 'Inter-eNB / Option 3x split bearer'),
  ip('s1-mme', 'S1-MME', 'Control', 'SCTP/S1AP', '1 Gbps', 1500, 5, 'AF41', '3GPP TS 36.413', true, 'eNodeB to MME signaling'),
  ip('s1-u', 'S1-U', 'User', 'GTPv1-U', '10 Gbps', 1600, 5, 'AF31', '3GPP TS 29.281', false, 'eNodeB to SGW-U user data'),
  ip('s11', 'S11', 'Control', 'GTPv2-C', '10 Gbps', 1500, 3, 'AF41', '3GPP TS 29.274', true, 'MME to SGW-C session control'),
  ip('s5-s8-c', 'S5/S8-C', 'Control', 'GTPv2-C', '10 Gbps', 1500, 4, 'AF41', '3GPP TS 29.274', true, 'SGW-C to PGW-C control plane'),
  ip('s5-s8-u', 'S5/S8-U', 'User', 'GTPv1-U', '100 Gbps', 1600, 4, 'AF31', '3GPP TS 29.281', false, 'SGW-U to PGW-U user tunnel'),
  ip('sxa', 'Sxa', 'Control', 'PFCP', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.244', true, 'SGW-C to SGW-U CUPS control'),
  ip('sxb', 'Sxb', 'Control', 'PFCP', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.244', true, 'PGW-C to PGW-U CUPS control'),
  ip('s6a', 'S6a', 'Control', 'Diameter/SCTP', '10 Gbps', 1500, 5, 'CS6', '3GPP TS 29.272', true, 'MME to HSS subscriber auth'),
  ip('gx', 'Gx', 'Control', 'Diameter', '10 Gbps', 1500, 4, 'CS6', '3GPP TS 29.212', true, 'PGW-C to PCRF policy rules'),
  ip('gy', 'Gy', 'Control', 'Diameter', '10 Gbps', 1500, 5, 'AF41', '3GPP TS 32.299', true, 'PGW-C to OCS online charging'),
  ip('gz', 'Gz', 'Mgmt', 'Diameter/FTP', '1 Gbps', 1500, 20, 'AF21', '3GPP TS 32.299', true, 'Offline CDR billing transfer'),
  ip('sgi', 'SGi', 'User', 'IPv4/IPv6', '100 Gbps', 1500, 3, 'BE', '3GPP TS 29.061', false, 'PGW-U to external PDN/Internet'),
  ip('sgs', 'SGs', 'Control', 'SCTP/SGsAP', '1 Gbps', 1500, 5, 'AF41', '3GPP TS 29.118', true, 'MME to MSC-S CSFB/SMS'),
  ip('swu', 'SWu', 'User', 'IPsec/IKEv2', '10 Gbps', 1500, 8, 'AF31', '3GPP TS 24.302', false, 'Untrusted Wi-Fi to ePDG'),
  ip('swm', 'SWm', 'Control', 'Diameter', '1 Gbps', 1500, 6, 'CS6', '3GPP TS 29.273', true, 'ePDG to 3GPP AAA server'),
  ip('s2b', 'S2b', 'User', 'GTPv2-C/U', '10 Gbps', 1600, 5, 'AF31', '3GPP TS 29.274', false, 'ePDG to PGW VoWiFi tunnel'),
  ip('t8', 'T8', 'Control', 'REST/HTTPS', '1 Gbps', 1500, 10, 'AF21', '3GPP TS 29.122', true, 'SCEF API exposure interface'),

  // 5G NR & 5GC
  ip('nr-uu', 'NR-Uu', 'User', '5G NR OFDMA', '5 Gbps', 1500, 4, '5QI 1-9', '3GPP TS 38.300', false, '5G NR air interface'),
  ip('f1-c', 'F1-C', 'Control', 'SCTP/F1AP', '10 Gbps', 1500, 2, 'AF41', '3GPP TS 38.473', true, 'gNB-CU-CP to gNB-DU control'),
  ip('f1-u', 'F1-U', 'User', 'GTP-U', '25 Gbps', 1600, 2, 'AF31', '3GPP TS 38.425', false, 'gNB-CU-UP to gNB-DU user plane'),
  ip('e1', 'E1', 'Control', 'SCTP/E1AP', '10 Gbps', 1500, 1.5, 'CS6', '3GPP TS 38.463', true, 'gNB-CU-CP to gNB-CU-UP split'),
  ip('xn-c', 'Xn-C', 'Control', 'SCTP/XnAP', '10 Gbps', 1500, 3, 'AF41', '3GPP TS 38.423', true, 'Inter-gNB / Classic RAN control'),
  ip('xn-u', 'Xn-U', 'User', 'GTP-U', '25 Gbps', 1600, 3, 'AF31', '3GPP TS 38.425', false, 'Inter-gNB handover user data'),
  ip('n1', 'N1', 'Control', 'NAS/5G-MM', '1 Gbps', 1500, 8, 'CS6', '3GPP TS 24.501', true, 'UE to AMF NAS signaling'),
  ip('n2', 'N2', 'Control', 'SCTP/NGAP', '10 Gbps', 1500, 3, 'AF41', '3GPP TS 38.413', true, 'gNodeB/CU-CP to AMF control'),
  ip('n3', 'N3', 'User', 'GTP-U/UDP', '100 Gbps', 1600, 2.5, 'AF31', '3GPP TS 29.281', false, 'gNodeB/CU-UP to UPF user plane'),
  ip('n4', 'N4', 'Control', 'PFCP/UDP', '10 Gbps', 1500, 1.5, 'CS6', '3GPP TS 29.244', true, 'SMF to UPF session rule control'),
  ip('n6', 'N6', 'User', 'IPv4/IPv6', '400 Gbps', 1500, 2, 'BE', '3GPP TS 23.501', false, 'UPF PSA to Data Network / MEC'),
  ip('n6-mec', 'N6-MEC', 'User', 'IPv4/SRv6', '100 Gbps', 1500, 1, 'EF', 'ETSI MEC 003', false, 'Local UPF breakout to Edge MEC'),
  ip('n9', 'N9', 'User', 'GTP-U/SRv6', '100 Gbps', 1600, 2.5, 'AF31', '3GPP TS 29.281', false, 'Edge UL-CL UPF to PSA UPF'),
  ip('n5', 'N5', 'Control', 'HTTP/2 REST', '10 Gbps', 1500, 3, 'CS6', '3GPP TS 29.514', true, 'P-CSCF/AF to PCF VoNR policy'),
  ip('n7', 'N7', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.512', false, 'SMF to PCF policy control'),
  ip('n8', 'N8', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.503', false, 'AMF to UDM subscription data'),
  ip('n10', 'N10', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.503', false, 'SMF to UDM session data'),
  ip('n11', 'N11', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.518', false, 'AMF to SMF PDU session setup'),
  ip('n12', 'N12', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.509', false, 'AMF to AUSF 5G-AKA auth'),
  ip('n13', 'N13', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.503', false, 'AUSF to UDM auth vectors'),
  ip('n15', 'N15', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.507', false, 'AMF to PCF access policy'),
  ip('n22', 'N22', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 2, 'CS6', '3GPP TS 29.531', false, 'AMF to NSSF slice selection'),
  ip('n26', 'N26', 'Control', 'GTPv2-C', '10 Gbps', 1500, 4, 'AF41', '3GPP TS 29.274', true, 'AMF to MME EPS/VoLTE fallback'),
  ip('n32', 'N32', 'SBA', 'HTTP/2 TLS/PRINS', '10 Gbps', 1500, 12, 'CS6', '3GPP TS 29.573', false, 'Inter-PLMN SEPP roaming security'),
  ip('n33', 'N33', 'SBA', 'HTTP/2 REST', '10 Gbps', 1500, 4, 'AF21', '3GPP TS 29.522', false, 'NEF to AF/MEC API exposure'),
  ip('n40', 'N40', 'SBA', 'HTTP/2 SBI', '10 Gbps', 1500, 4, 'AF31', '3GPP TS 32.291', false, 'SMF to CHF converged charging'),
  ip('sba-nnrf', 'Nnrf (SBA)', 'SBA', 'HTTP/2 mTLS', '25 Gbps', 1500, 1, 'CS6', '3GPP TS 29.510', false, 'NF registration & discovery bus'),
  ip('nudr', 'Nudr (SBA)', 'SBA', 'HTTP/2 SBI', '25 Gbps', 1500, 1.5, 'CS6', '3GPP TS 29.504', false, 'UDM/PCF/NEF to UDR data store'),
  ip('nnwdaf', 'Nnwdaf', 'AI-Plane', 'HTTP/2 ML', '25 Gbps', 1500, 3, 'AF41', '3GPP TS 29.520', false, '5GC analytics ML subscription'),
  ip('nls', 'NLs', 'SBA', 'HTTP/2', '10 Gbps', 1500, 3, 'AF41', '3GPP TS 29.518', false, 'AMF to LMF positioning link'),

  // 6G & AI-RAN
  ip('6g-uu', '6G-Uu / Sub-THz', 'AI-Plane', '6G AI-OFDM', '50 Gbps', 1500, 0.5, 'QoAI', 'ITU IMT-2030', false, '6G AI-native Sub-THz air interface'),
  ip('nai', 'Nai (AI-Plane)', 'AI-Plane', 'gRPC / RoCEv2', '100 Gbps', 9000, 1, 'QoAI', '3GPP Rel-20', false, 'aNB to APF AI-Plane transport'),
  ip('dapp-rt', 'dApp-RT', 'AI-Plane', 'Shared Mem / gRPC', '100 Gbps', 9000, 0.5, 'RT-AI', 'AI-RAN WG1', false, 'Sub-1ms AI-for-RAN control loop'),
  ip('ai-tensor', 'AI-Tensor-Sync', 'AI-Plane', '400G RoCEv2', '400 Gbps', 9000, 0.2, 'Lossless', 'AI-RAN WG2', false, 'GPU cluster tensor synchronization'),
  ip('isac-ref', 'ISAC-Ref', 'AI-Plane', 'gRPC / Telemetry', '25 Gbps', 1500, 1, 'RT-AI', 'ITU IMT-2030', false, 'Radar-comms sensing fusion link'),
  ip('ntn-sri', 'NTN-SRI', 'Optical', 'Ka/Ku/FSO', '100 Gbps', 1500, 25, 'AF31', '3GPP Rel-19 NTN', false, 'Non-terrestrial feeder / ISL link'),
  ip('ris-ctrl', 'RIS-Ctrl', 'Control', 'REST / MQTT', '100 Mbps', 1500, 2, 'AF41', 'ETSI GR RIS', true, 'Beam steering control to RIS panel'),
  ip('dt-sync', 'DT-Sync', 'AI-Plane', 'OpenTelemetry/gRPC', '25 Gbps', 1500, 2, 'AF21', 'ITU-T Y.3090', false, 'Digital Twin live state mirror'),

  // O-RAN / Cloud-RAN / vRAN / AnyRAN
  ip('open-fh', 'Open-FH 7.2x', 'Optical', 'eCPRI CUSM', '25G', 1600, 0.08, '802.1CM', 'O-RAN.WG4.CUS', false, 'O-RU to O-DU Split 7.2x fronthaul'),
  ip('e2', 'E2', 'Control', 'SCTP/E2AP', '10 Gbps', 1500, 5, 'AF41', 'O-RAN.WG3 E2', true, 'Near-RT RIC control of O-DU/O-CU'),
  ip('a1', 'A1', 'Control', 'REST/JSON', '1 Gbps', 1500, 100, 'AF21', 'O-RAN.WG2 A1', true, 'Non-RT RIC policy to Near-RT RIC'),
  ip('o1', 'O1', 'Mgmt', 'NETCONF/VES', '1 Gbps', 1500, 20, 'AF11', 'O-RAN.WG10 O1', true, 'SMO FCAPS management interface'),
  ip('o2-ims', 'O2-IMS/DMS', 'Mgmt', 'REST/K8s API', '10 Gbps', 1500, 10, 'AF21', 'O-RAN.WG6 O2', true, 'SMO to O-Cloud provisioning API'),
  ip('r1', 'R1', 'Mgmt', 'REST/JSON', '1 Gbps', 1500, 50, 'AF11', 'O-RAN.WG2 R1', true, 'rApps service interface inside SMO'),
  ip('anyran-caas', 'AnyRAN-CaaS', 'Mgmt', 'O2 / Helm', '10 Gbps', 1500, 8, 'AF21', 'AnyRAN Multi-Cloud', true, 'Portable vCU abstraction across clouds'),

  // VoLTE / VoNR IMS
  ip('gm', 'Gm', 'IMS', 'SIP/TLS', '1 Gbps', 1500, 15, '5QI 5', '3GPP TS 24.229', true, 'UE to P-CSCF SIP voice signaling'),
  ip('mw', 'Mw', 'IMS', 'SIP/UDP-TCP', '10 Gbps', 1500, 4, 'CS5', '3GPP TS 24.229', true, 'Inter-CSCF IMS SIP signaling'),
  ip('mg', 'Mg', 'IMS', 'SIP', '10 Gbps', 1500, 4, 'CS5', '3GPP TS 24.229', true, 'MGCF to CSCF SIP signaling'),
  ip('mi', 'Mi', 'IMS', 'SIP', '10 Gbps', 1500, 4, 'CS5', '3GPP TS 24.229', true, 'S-CSCF to BGCF PSTN breakout'),
  ip('mj', 'Mj', 'IMS', 'SIP', '10 Gbps', 1500, 4, 'CS5', '3GPP TS 24.229', true, 'BGCF to MGCF call routing'),
  ip('mr', 'Mr', 'IMS', 'SIP', '1 Gbps', 1500, 4, 'CS5', '3GPP TS 24.229', true, 'S-CSCF to MRFC media control'),
  ip('mp', 'Mp', 'IMS', 'H.248', '1 Gbps', 1500, 2, 'CS6', '3GPP TS 29.333', true, 'MRFC to MRFP resource control'),
  ip('isc', 'ISC', 'IMS', 'SIP', '10 Gbps', 1500, 3, 'CS5', '3GPP TS 23.228', true, 'S-CSCF to TAS/SCC-AS trigger'),
  ip('cx', 'Cx/Dx', 'IMS', 'Diameter', '10 Gbps', 1500, 4, 'CS6', '3GPP TS 29.228', true, 'I/S-CSCF to HSS subscriber lookup'),
  ip('sh', 'Sh', 'IMS', 'Diameter', '10 Gbps', 1500, 4, 'CS6', '3GPP TS 29.328', true, 'TAS/AS to HSS profile data'),
  ip('rx', 'Rx', 'IMS', 'Diameter', '10 Gbps', 1500, 3, 'CS6', '3GPP TS 29.214', true, 'P-CSCF to PCRF VoLTE QoS policy'),
  ip('ic', 'Ic / Mx', 'IMS', 'SIP/RTP', '10 Gbps', 1500, 10, 'EF', '3GPP TS 29.165', false, 'Inter-operator IMS peering NNI'),
  ip('mb', 'Mb / RTP', 'IMS', 'RTP/SRTP', '10 Gbps', 1500, 4, 'EF', '3GPP TS 23.228', false, 'IMS voice media bearer'),
  ip('ut', 'Ut', 'IMS', 'XCAP/HTTPS', '1 Gbps', 1500, 15, 'AF21', '3GPP TS 24.623', true, 'UE self-service TAS config'),
  ip('li-x', 'X1/X2/X3 (LI)', 'Mgmt', 'TLS / ETSI LI', '10 Gbps', 1500, 5, 'CS6', 'ETSI TS 103 221', true, 'Lawful intercept mediation link'),

  // ETSI NFV & MEC
  ip('os-ma-nfvo', 'Os-Ma-nfvo', 'Mgmt', 'REST/JSON', '1 Gbps', 1500, 15, 'AF21', 'ETSI NFV-MAN 001', true, 'OSS/BSS to NFVO orchestration'),
  ip('or-vnfm', 'Or-Vnfm', 'Mgmt', 'REST/JSON', '1 Gbps', 1500, 10, 'AF21', 'ETSI NFV-MAN 001', true, 'NFVO to VNFM lifecycle control'),
  ip('or-vi', 'Or-Vi', 'Mgmt', 'REST/JSON', '10 Gbps', 1500, 5, 'AF21', 'ETSI NFV-MAN 001', true, 'NFVO to VIM resource reservation'),
  ip('ve-vnfm', 'Ve-Vnfm', 'Mgmt', 'REST/NETCONF', '1 Gbps', 1500, 10, 'AF21', 'ETSI NFV-MAN 001', true, 'VNFM to VNF element config'),
  ip('nf-vi', 'Nf-Vi', 'Mgmt', 'SR-IOV/OVS', '25G', 9000, 0.2, 'AF31', 'ETSI NFV-INF', false, 'VIM/Hypervisor to compute fabric'),
  ip('mp1', 'Mp1', 'Control', 'REST/JSON', '1 Gbps', 1500, 3, 'AF21', 'ETSI MEC 011', true, 'MEC app to MEC platform registry'),
  ip('mp2', 'Mp2', 'User', 'Data Plane', '100 Gbps', 1500, 1, 'EF', 'ETSI MEC 003', false, 'MEP traffic steering to MEC Host'),

  // IP / Optical / IEEE / MEF
  ip('eth-400g', '400G SRv6', 'User', 'SRv6 / IS-IS', '400 Gbps', 9216, 1.5, 'DSCP 6-Class', 'IETF RFC 8986', false, 'High-capacity SRv6 backbone link'),
  ip('eth-100g', '100G MPLS/SR', 'User', 'SR-MPLS/EVPN', '100 Gbps', 9216, 2, 'DSCP 6-Class', 'IETF RFC 8402', false, 'Metro/aggregation MPLS transport'),
  ip('eth-25g', '25G Backhaul', 'User', 'SRv6 / eBGP', '25 Gbps', 9000, 3, 'AF31', 'IETF RFC 4364', false, 'Cell site to aggregation uplink'),
  ip('eth-10g', '10G Trunk', 'User', '802.1Q/LACP', '10 Gbps', 9000, 1, 'BE/AF', 'IEEE 802.1AX', false, 'Standard redundant Ethernet link'),
  ip('dwdm-400g', 'DWDM 400G λ', 'Optical', 'OTN G.709', '400 Gbps', 9600, 1.2, 'Optical', 'ITU-T G.709', false, 'Coherent C-Band optical wavelength'),
  ip('ptp-sync', '1588v2 PTP', 'Sync', 'G.8275.1/SyncE', '1 Gbps', 1500, 0.05, 'Class C', 'ITU-T G.8275.1', true, 'Full-timing support phase sync'),
  ip('tsn-8021cm', '802.1CM TSN', 'Sync', '802.1Qbu/eCPRI', '25G', 1600, 0.06, 'Strict Prio', 'IEEE 802.1CM', false, 'Preemptive fronthaul Ethernet'),
  ip('mef-eline', 'MEF E-Line', 'User', 'MEF 3.0 UNI/ENNI', '10 Gbps', 9100, 4, 'Gold SLA', 'MEF 6.3 / 10.4', false, 'Point-to-point Carrier Ethernet'),
  ip('mef-elan', 'MEF E-LAN', 'User', 'MEF 3.0 EVPN', '10 Gbps', 9100, 5, 'Silver SLA', 'MEF 6.3 / 10.4', false, 'Multipoint Carrier Ethernet LAN'),
  ip('ipsec', 'IPsec Overlay', 'User', 'IKEv2/ESP', '10 Gbps', 1420, 8, 'AF31', 'MEF 70.1', false, 'Encrypted SD-WAN/branch tunnel'),
  ip('ibgp-rr', 'iBGP RR', 'Control', 'BGP-EVPN/VPNv4', '10 Gbps', 1500, 3, 'CS6', 'IETF RFC 4456', true, 'Route Reflector peering session'),
  ip('clos-400g', '400G Clos', 'User', 'BGP-EVPN/VXLAN', '400 Gbps', 9216, 0.1, 'ECN/PFC', 'IETF RFC 8365', false, 'Spine-to-Leaf DC fabric link'),
  ip('xgs-pon', 'XGS-PON', 'Optical', 'ITU G.9807', '10 Gbps', 1500, 0.5, 'DBA', 'ITU-T G.9807.1', false, 'Symmetric 10G passive optical fiber'),
];

export const PRESET_MAP: Record<string, InterfacePreset> = Object.fromEntries(
  INTERFACE_PRESETS.map((p) => [p.id, p])
);

const PAIR_RULES: Array<[string, string, string]> = [
  ['ue-phone', 'gnb', 'nr-uu'],
  ['fwa-cpe', 'gnb', 'nr-uu'],
  ['agv', 'small-cell', 'nr-uu'],
  ['ue-phone', 'enb', 'lte-uu'],
  ['ue-phone', 'anb', '6g-uu'],
  ['gnb', 'amf', 'n2'],
  ['gnb', 'upf-psa', 'n3'],
  ['gnb', 'upf-edge', 'n3'],
  ['gnb-cu-cp', 'amf', 'n2'],
  ['gnb-cu-cp', 'gnb-du', 'f1-c'],
  ['gnb-cu-cp', 'gnb-cu-up', 'e1'],
  ['gnb-cu-up', 'gnb-du', 'f1-u'],
  ['gnb-cu-up', 'upf-psa', 'n3'],
  ['gnb-du', 'ru-aau', 'ecpri'],
  ['o-ru', 'o-du', 'open-fh'],
  ['o-ru', 'fhgw', 'open-fh'],
  ['fhgw', 'o-du', 'open-fh'],
  ['o-ru', 'tsn-bridge', 'tsn-8021cm'],
  ['tsn-bridge', 'o-du', 'open-fh'],
  ['ptp-gm', 'tsn-bridge', 'ptp-sync'],
  ['ptp-gm', 'csg-router', 'ptp-sync'],
  ['ptp-gm', 'o-du', 'ptp-sync'],
  ['o-du', 'o-cu-cp', 'f1-c'],
  ['o-du', 'o-cu-up', 'f1-u'],
  ['o-cu-cp', 'o-cu-up', 'e1'],
  ['o-cu-cp', 'amf', 'n2'],
  ['o-cu-up', 'upf-psa', 'n3'],
  ['o-du', 'near-rt-ric', 'e2'],
  ['o-cu-cp', 'near-rt-ric', 'e2'],
  ['o-cu-up', 'near-rt-ric', 'e2'],
  ['near-rt-ric', 'non-rt-ric', 'a1'],
  ['smo', 'o-cloud', 'o2-ims'],
  ['smo', 'o-du', 'o1'],
  ['smo', 'o-cu-cp', 'o1'],
  ['non-rt-ric', 'smo', 'r1'],
  ['amf', 'smf', 'n11'],
  ['smf', 'upf-psa', 'n4'],
  ['smf', 'upf-edge', 'n4'],
  ['upf-edge', 'upf-psa', 'n9'],
  ['upf-edge', 'mec-host', 'n6-mec'],
  ['upf-psa', 'gi-fw', 'n6'],
  ['upf-psa', 'pe-router', 'n6'],
  ['amf', 'ausf', 'n12'],
  ['ausf', 'udm', 'n13'],
  ['amf', 'udm', 'n8'],
  ['smf', 'udm', 'n10'],
  ['udm', 'udr', 'nudr'],
  ['smf', 'pcf', 'n7'],
  ['amf', 'pcf', 'n15'],
  ['amf', 'nssf', 'n22'],
  ['amf', 'mme', 'n26'],
  ['smf', 'chf', 'n40'],
  ['amf', 'nrf', 'sba-nnrf'],
  ['smf', 'nrf', 'sba-nnrf'],
  ['nrf', 'scp', 'sba-nnrf'],
  ['nwdaf', 'nssf', 'nnwdaf'],
  ['nef', 'af', 'n33'],
  ['sepp', 'asbr-router', 'n32'],
  ['enb', 'mme', 's1-mme'],
  ['enb', 'sgw-u', 's1-u'],
  ['enb', 'sgw', 's1-u'],
  ['enb', 'gnb', 'x2-c'],
  ['mme', 'hss', 's6a'],
  ['mme', 'sgw-c', 's11'],
  ['sgw-c', 'sgw-u', 'sxa'],
  ['pgw-c', 'pgw-u', 'sxb'],
  ['sgw-c', 'pgw-c', 's5-s8-c'],
  ['sgw-u', 'pgw-u', 's5-s8-u'],
  ['pgw-c', 'pcrf', 'gx'],
  ['pgw-c', 'ocs', 'gy'],
  ['pgw-u', 'gi-fw', 'sgi'],
  ['p-cscf', 's-cscf', 'mw'],
  ['p-cscf', 'pcf', 'n5'],
  ['p-cscf', 'pcrf', 'rx'],
  ['s-cscf', 'hss', 'cx'],
  ['i-cscf', 'hss', 'cx'],
  ['s-cscf', 'tas', 'isc'],
  ['s-cscf', 'scc-as', 'isc'],
  ['tas', 'hss', 'sh'],
  ['s-cscf', 'bgcf', 'mi'],
  ['bgcf', 'mgcf', 'mj'],
  ['s-cscf', 'mrfc', 'mr'],
  ['mrfc', 'mrfp', 'mp'],
  ['a-sbc', 'p-cscf', 'gm'],
  ['ibcf', 'trgw', 'ic'],
  ['anb', 'apf', 'nai'],
  ['anb', 'isac-node', 'isac-ref'],
  ['anb', 'ris-panel', 'ris-ctrl'],
  ['apf', 'dtnc', 'dt-sync'],
  ['dapp', 'ai-shared-gpu', 'dapp-rt'],
  ['ai-ran-orch', 'gpu-node', 'ai-tensor'],
  ['csg-router', 'agg-router', 'eth-25g'],
  ['agg-router', 'pe-router', 'eth-100g'],
  ['pe-router', 'p-router', 'eth-400g'],
  ['pe-router', 'rr-router', 'ibgp-rr'],
  ['dwdm', 'roadm', 'dwdm-400g'],
  ['spine-sw', 'leaf-sw', 'clos-400g'],
  ['dcgw', 'spine-sw', 'clos-400g'],
  ['dcgw', 'pe-router', 'eth-400g'],
  ['mef-demarc', 'pe-router', 'mef-eline'],
  ['olt', 'ont', 'xgs-pon'],
  ['nfvo', 'vnfm', 'or-vnfm'],
  ['nfvo', 'vim', 'or-vi'],
  ['oss-bss', 'nfvo', 'os-ma-nfvo'],
  ['mec-mep', 'nef', 'n33'],
  ['mec-host', 'mec-mep', 'mp2'],
  ['bts', 'bsc', 'abis'],
  ['bsc', 'msc-s', 'a-if'],
  ['bsc', 'sgsn', 'gb'],
  ['nodeb', 'rnc', 'iub'],
  ['rnc', 'msc-s', 'iu-cs'],
  ['rnc', 'sgsn', 'iu-ps'],
  ['sgsn', 'ggsn', 'gn'],
  ['ggsn', 'gi-fw', 'gi'],
  ['msc-s', 'mgw', 'mc'],
  ['vdu', 'vcu', 'f1-u'],
  ['vcu', 'anyran-adapter', 'anyran-caas'],
];

export function inferInterface(src: NetworkNode, dst: NetworkNode): InterfacePreset {
  const match = PAIR_RULES.find(
    ([a, b]) =>
      (a === src.type && b === dst.type) || (b === src.type && a === dst.type)
  );
  if (match && PRESET_MAP[match[2]]) {
    return PRESET_MAP[match[2]];
  }
  if (src.type === 'ptp-gm' || dst.type === 'ptp-gm') return PRESET_MAP['ptp-sync'];
  if (src.type === 'tsn-bridge' || dst.type === 'tsn-bridge') return PRESET_MAP['tsn-8021cm'];
  if (src.type === 'nrf' || dst.type === 'nrf' || src.type === 'scp' || dst.type === 'scp') {
    return PRESET_MAP['sba-nnrf'];
  }
  if (src.category === 'VoLTE / VoNR IMS' && dst.category === 'VoLTE / VoNR IMS') {
    return PRESET_MAP['mw'];
  }
  if (src.category === '6G / AI-Native / NTN' || dst.category === '6G / AI-Native / NTN') {
    return PRESET_MAP['nai'];
  }
  return PRESET_MAP['eth-100g'];
}

/**
 * Resolves a drawn interface label ("N3 GTP-U", "N3/S1-U", "25G eCPRI") to its preset, so the
 * MTU, latency, plane and protocol follow the interface that is named, not only the node pair.
 */
export function presetForName(name: string): InterfacePreset | undefined {
  const norm = (v: string) => v.trim().toLowerCase();
  const full = norm(name);
  if (!full) return undefined;
  const find = (key: string) =>
    INTERFACE_PRESETS.find((p) => norm(p.name) === key || p.id === key || norm(p.name).split(/[ /(]/)[0] === key);
  const exact = INTERFACE_PRESETS.find((p) => norm(p.name) === full || p.id === full);
  if (exact) return exact;
  const tokens = full.split(/[\s/()]+/).filter((t) => t.length > 1 && !/^\d+g?$/.test(t));
  const first = tokens[0];
  // Generic words are not interface names
  if (first && /^(n\d+|s\d.*|f1.*|e[12]|x[n2].*|xn.*|a1|o[12].*|r1|nai|open-fh|ecpri|cpri|nnrf|gn|gi|gx|gy|sgi|iub|abis)$/.test(first)) {
    const hit = find(first);
    if (hit) return hit;
  }
  return tokens.includes('ecpri') ? PRESET_MAP['ecpri'] : undefined;
}

export function getSuggestedNextHops(
  src: NetworkNode
): { elementId: string; label: string; shortCode: string; interfaceName: string }[] {
  const def = ELEMENT_MAP[src.type];
  if (!def) return [];
  const results = def.suggestedNextHops
    .map((h) => {
      const target = ELEMENT_MAP[h.elementId];
      if (!target) return null;
      return {
        elementId: target.id,
        label: target.label,
        shortCode: target.shortCode,
        interfaceName: h.interfaceName,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  if (results.length > 0) return results.slice(0, 4);
  return [
    { elementId: 'pe-router', label: 'Provider Edge (PE)', shortCode: 'PE', interfaceName: '100G SRv6' },
    { elementId: 'gi-fw', label: 'Gi / N6 Firewall', shortCode: 'N6-FW', interfaceName: 'N6' },
  ];
}
