import type { CapacityInputs } from '../engine/capacity';

export type ViewMode = 'HLD' | 'LLD';
export type PerspectiveMode = 'logical' | 'physical' | 'planes' | 'slices' | 'sync';
export type VisualStyle = '2d' | '2.5d';
export type ThemeMode = 'dark' | 'light';
export type ToolMode = 'select' | 'pan' | 'connect' | 'zone' | 'note' | 'fail';

export type DeploymentType = 'PNF' | 'VNF' | 'CNF' | 'Cloud' | 'SaaS';
export type RedundancyType = 'Single' | '1+1' | 'N+1' | 'Geo-HA' | 'Active-Active';
export type LifecycleStatus = 'Existing' | 'New' | 'Swap' | 'Retire';

export type PlaneType =
  | 'Control'
  | 'User'
  | 'SBA'
  | 'IMS'
  | 'AI-Plane'
  | 'Mgmt'
  | 'Sync'
  | 'Optical';

export type RoutingStyle = 'orthogonal' | 'bezier' | 'straight' | 'sba-bus';
export type PortSide = 'N' | 'S' | 'E' | 'W';

export type DomainGroup =
  | 'All'
  | 'RAN / 6G'
  | 'Core / IMS'
  | 'IP / MEF'
  | 'Cloud / AI'
  | 'Zones';

export type SdoName =
  | '3GPP'
  | 'ITU'
  | 'ETSI'
  | 'IEEE'
  | 'IETF'
  | 'O-RAN'
  | 'AI-RAN'
  | 'Cloud-RAN'
  | 'vRAN'
  | 'AnyRAN'
  | 'MEF';

export type Severity = 'error' | 'warning' | 'info';

export interface NodeIpConfig {
  mgmtIp: string;
  mgmtIpv6: string;
  loopbackIp: string;
  signalingIp: string;
  userPlaneIp: string;
  asn: string;
  vrf: string;
  vlans: string;
  sliceSnssai: string;
}

export interface NodeSpecs {
  capacity: string;
  subscribers: string;
  redundancy: RedundancyType;
  vcpu: number;
  ramGb: number;
  storageTb: number;
  gpuSpec: string;
  l1Accel: string;
  rtKernel: boolean;
  sriovDpdk: boolean;
  ptpSyncClass: string;
  nic: string;
  swVersion: string;
  site: string;
  dc: string;
  rackId: string;
  rackRu: number;
  rackHeightU: number;
  unitCostUsd: number;
}

export interface CustomField {
  key: string;
  value: string;
}

export interface NetworkNode {
  id: string;
  type: string;
  category: string;
  name: string;
  vendor: string;
  model: string;
  deployment: DeploymentType;
  cloudPlatform: string;
  standardRef: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zoneId?: string;
  drillDownCanvasId?: string;
  status: LifecycleStatus;
  ipConfig: NodeIpConfig;
  specs: NodeSpecs;
  notes: string;
  customFields: CustomField[];
}

export interface NetworkLink {
  id: string;
  sourceId: string;
  sourcePort: PortSide;
  targetId: string;
  targetPort: PortSide;
  interfaceName: string;
  plane: PlaneType;
  protocol: string;
  capacity: string;
  utilizationPct: number;
  media: string;
  latencyMs: number;
  opticalBudgetDb: number;
  distanceKm: number;
  mtu: number;
  qos: string;
  mefServiceType: string;
  mefCirMbps: number;
  mefEirMbps: number;
  redundancy: string;
  srcPortName: string;
  srcIp: string;
  dstPortName: string;
  dstIp: string;
  vlanId: string;
  vrf: string;
  routing: RoutingStyle;
  /** Where the user dragged the line, measured from the middle between its two ports. Empty = routed automatically. */
  bendX?: number;
  bendY?: number;
  arrow: 'none' | 'forward' | 'both';
  dashed: boolean;
  customColor?: string;
  notes: string;
}

export interface NetworkContainer {
  id: string;
  label: string;
  containerType: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  drillDownCanvasId?: string;
  metadata: {
    region?: string;
    vrf?: string;
    snssai?: string;
    cloudVendor?: string;
    complianceProfile?: string;
  };
}

export interface CanvasAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color?: string;
}

export interface CanvasGraph {
  id: string;
  name: string;
  nodes: NetworkNode[];
  links: NetworkLink[];
  containers: NetworkContainer[];
  annotations: CanvasAnnotation[];
}

export interface ProjectMetadata {
  title: string;
  subtitle: string;
  projectCode: string;
  customer: string;
  author: string;
  revision: string;
  date: string;
  confidentiality: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
}

export interface TraceUnderlay {
  visible: boolean;
  locked: boolean;
  imageDataUrl: string | null;
  fileName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation: number;
  contrast: number;
}

export interface ConditionalFormatting {
  highlightSpof: boolean;
  highlightMtu: boolean;
  highlightLifecycle: boolean;
  highlightUtilization: boolean;
}

export interface VersionMilestone {
  id: string;
  name: string;
  timestamp: string;
  author: string;
  summary: string;
  graph: CanvasGraph;
  /** The canvas it was taken from. Missing in files from before v1.4. */
  canvasId?: string;
}

export interface ScratchpadItem {
  id: string;
  label: string;
  type: string;
  templateNode: Omit<NetworkNode, 'id' | 'x' | 'y' | 'zoneId'>;
}

export interface ProjectState {
  metadata: ProjectMetadata;
  viewMode: ViewMode;
  perspective: PerspectiveMode;
  visualStyle: VisualStyle;
  theme: ThemeMode;
  gridSize: number;
  snapToGrid: boolean;
  showTitleBlock: boolean;
  showMinimap: boolean;
  activeCanvasId: string;
  breadcrumbStack: { id: string; label: string }[];
  rootGraph: CanvasGraph;
  subCanvases: Record<string, CanvasGraph>;
  traceUnderlay: TraceUnderlay;
  conditionalFormatting: ConditionalFormatting;
  milestones: VersionMilestone[];
  /** Traffic assumptions of the capacity calculator. Missing until the user changes one. */
  capacity?: CapacityInputs;
}

export interface ElementDefinition {
  id: string;
  label: string;
  shortCode: string;
  category: string;
  domainGroup: DomainGroup;
  standardRef: string;
  plainEnglishRole: string;
  defaultDeployment: DeploymentType;
  defaultPlane: PlaneType;
  iconKey: string;
  accentColor: string;
  typicalInterfaces: string[];
  suggestedNextHops: { elementId: string; interfaceName: string }[];
  aliases: string[];
  isContainer?: boolean;
  defaultSpecs?: Partial<NodeSpecs>;
}

export interface InterfacePreset {
  id: string;
  name: string;
  plane: PlaneType;
  protocol: string;
  defaultCapacity: string;
  defaultMtu: number;
  defaultLatencyMs: number;
  qos: string;
  sdoRef: string;
  dashed: boolean;
  plainDescription: string;
}

export interface ValidationFinding {
  id: string;
  ruleId: string;
  sdo: SdoName;
  specRef: string;
  severity: Severity;
  entityIds: string[];
  message: string;
  remediationLabel?: string;
  fixType?: string;
}

export interface ArchitectureTemplate {
  id: string;
  name: string;
  domain: string;
  description: string;
  standards: string[];
  graph: CanvasGraph;
  subCanvases?: Record<string, CanvasGraph>;
}

export type FlowFilter =
  | 'off'
  | 'all'
  | 'user'
  | 'control'
  | 'ims'
  | 'oran'
  | 'ai'
  | 'sync';

export interface SelectionState {
  nodeIds: string[];
  linkIds: string[];
  containerId: string | null;
  annotationId: string | null;
}
