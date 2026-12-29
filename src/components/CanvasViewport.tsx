import React, { useEffect, useMemo, useRef, useState } from 'react';
import { safeImageDataUrl } from '../io/security';
import {
  Box,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Focus,
  GitFork,
  Hand,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  Maximize2,
  MousePointer2,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  BookmarkPlus,
} from 'lucide-react';
import {
  CanvasGraph,
  ConditionalFormatting,
  ElementDefinition,
  FlowFilter,
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  PerspectiveMode,
  PortSide,
  ProjectMetadata,
  SelectionState,
  ThemeMode,
  ToolMode,
  TraceUnderlay,
  ValidationFinding,
  ViewMode,
  VisualStyle,
} from '../types/network';
import { ELEMENT_MAP, getCompatibilityHint } from '../data/library';
import { isRtl } from '../i18n';
import { getElementSvgMarkup } from '../data/svgIcons';
import { getSuggestedNextHops, PLANE_STYLES } from '../data/interfaces';
import { chooseOptimalPorts, getPortPoint, isBent, RoutedLink, routeAll, startBend } from '../engine/router';
import { Failure, FailureImpact } from '../engine/failure';
import { NumField } from './InspectorDrawer';
import { zoneAt } from '../engine/edit';
import { carriesGtpU } from '../engine/validator';
import { labelObstacles, placeLabel, Rect, SceneLink } from '../io/scene';

interface CanvasViewportProps {
  graph: CanvasGraph;
  metadata: ProjectMetadata;
  viewMode: ViewMode;
  perspective: PerspectiveMode;
  visualStyle: VisualStyle;
  theme: ThemeMode;
  toolMode: ToolMode;
  gridSize: number;
  snapToGrid: boolean;
  showTitleBlock: boolean;
  showMinimap: boolean;
  breadcrumbStack: { id: string; label: string }[];
  selection: SelectionState;
  flowFilter: FlowFilter;
  traceUnderlay: TraceUnderlay;
  conditionalFormatting: ConditionalFormatting;
  findings: ValidationFinding[];
  isolatedNodeId: string | null;
  draggingElementDef: ElementDefinition | null;
  diffOverlay: {
    addedIds: Set<string>;
    modifiedIds: Set<string>;
    removedNodes: NetworkNode[];
    removedCount: number;
  } | null;
  onSetPerspective: (p: PerspectiveMode) => void;
  onSetToolMode: (t: ToolMode) => void;
  onSetVisualStyle: (v: VisualStyle) => void;
  onSetFlowFilter: (f: FlowFilter) => void;
  onSelect: (sel: SelectionState) => void;
  onMoveNodes: (updates: Array<{ id: string; x: number; y: number; zoneId?: string }>) => void;
  onMoveContainer: (id: string, x: number, y: number) => void;
  onBendLink: (id: string, bend: Pick<NetworkLink, 'bendX' | 'bendY'>) => void;
  onMoveNote: (id: string, x: number, y: number) => void;
  onDropLibraryElement: (elId: string, worldX: number, worldY: number, zoneId?: string) => void;
  onCreateLink: (srcId: string, srcPort: PortSide, dstId: string, dstPort: PortSide) => void;
  onSpawnNextHop: (srcNode: NetworkNode, elementId: string, side: PortSide) => void;
  onRenameNode: (id: string, name: string) => void;
  onUpdateNodeQuick: (id: string, patch: Partial<NetworkNode>) => void;
  onUpdateLinkQuick: (id: string, patch: Partial<NetworkLink>) => void;
  onDeleteSelection: () => void;
  onDuplicateSelection: () => void;
  onSaveToScratchpad: (node: NetworkNode) => void;
  onToggleIsolate: (nodeId: string | null) => void;
  onOpenInspector: () => void;
  onDrillDown: (container: NetworkContainer) => void;
  onNavigateBreadcrumb: (idx: number) => void;
  onAutoLayout: () => void;
  onUpdateTrace: (patch: Partial<TraceUnderlay>) => void;
  onAddNote: (x: number, y: number) => void;
  onUpdateNote: (id: string, text: string) => void;
  onDeleteNote: (id: string) => void;
  onOpenTemplates: () => void;
  onOpenImport: () => void;
  onAddZone: (x: number, y: number) => void;
  onClearDiff: () => void;
  /** Called once when a drag starts to move something. */
  onBeginMove: () => void;
  failure: Failure;
  impact: FailureImpact;
  onFail: (kind: 'node' | 'link' | 'zone', id: string) => void;
  onOpenWizard: () => void;
  /** Fits the design to the view each time this number changes. */
  fitRequest: number;
  overlay?: React.ReactNode;
}

const PERSPECTIVES: Array<{ id: PerspectiveMode; label: string }> = [
  { id: 'logical', label: 'Logical E2E' },
  { id: 'physical', label: 'Physical Sites' },
  { id: 'planes', label: 'Planes' },
  { id: 'slices', label: 'Slices & VRFs' },
  { id: 'sync', label: 'Sync Chain' },
];

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  graph,
  metadata,
  viewMode,
  perspective,
  visualStyle,
  theme,
  toolMode,
  gridSize,
  snapToGrid,
  showTitleBlock,
  showMinimap,
  breadcrumbStack,
  selection,
  flowFilter,
  traceUnderlay,
  conditionalFormatting,
  findings,
  isolatedNodeId,
  draggingElementDef,
  diffOverlay,
  onSetPerspective,
  onSetToolMode,
  onSetVisualStyle,
  onSetFlowFilter,
  onSelect,
  onMoveNodes,
  onMoveContainer,
  onMoveNote,
  onBendLink,
  onDropLibraryElement,
  onCreateLink,
  onSpawnNextHop,
  onRenameNode,
  onUpdateNodeQuick,
  onUpdateLinkQuick,
  onDeleteSelection,
  onDuplicateSelection,
  onSaveToScratchpad,
  onToggleIsolate,
  onOpenInspector,
  onDrillDown,
  onNavigateBreadcrumb,
  onAutoLayout,
  onUpdateTrace,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onOpenTemplates,
  onOpenImport,
  onAddZone,
  onClearDiff,
  onBeginMove,
  failure,
  impact,
  onFail,
  onOpenWizard,
  fitRequest,
  overlay,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ panX: 36, panY: 36, zoom: 0.92 });
  const [panState, setPanState] = useState<{ sx: number; sy: number; px: number; py: number } | null>(null);
  const [dragNode, setDragNode] = useState<{
    ids: string[];
    startMouseX: number;
    startMouseY: number;
    origins: Record<string, { x: number; y: number }>;
  } | null>(null);
  /** A zone, a note or the trace picture that is being moved. */
  const [dragZone, setDragZone] = useState<{
    kind: 'zone' | 'note' | 'trace';
    id: string;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  /** A line that is being dragged. */
  const [dragLink, setDragLink] = useState<{ id: string; sx: number; sy: number; bend: ReturnType<typeof startBend> } | null>(null);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number; keep: string[] } | null>(null);
  const moveStarted = useRef(false);
  const spaceHeld = useRef(false);
  useEffect(() => {
    const onSpace = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName)) return;
      e.preventDefault();
      spaceHeld.current = e.type === 'keydown';
    };
    const release = () => {
      spaceHeld.current = false;
    };
    window.addEventListener('keydown', onSpace);
    window.addEventListener('keyup', onSpace);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', onSpace);
      window.removeEventListener('keyup', onSpace);
      window.removeEventListener('blur', release);
    };
  }, []);
  const [connecting, setConnecting] = useState<{
    srcId: string;
    srcPort: PortSide;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const [nextHopMenu, setNextHopMenu] = useState<{ node: NetworkNode; side: PortSide } | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const cancelEdit = useRef(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [dropHint, setDropHint] = useState<{ x: number; y: number; text: string } | null>(null);
  const [showFlowPicker, setShowFlowPicker] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);

  const isDark = theme === 'dark';

  const toWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.panX) / viewport.zoom,
      y: (clientY - rect.top - viewport.panY) / viewport.zoom,
    };
  };

  const snap = (v: number) => (snapToGrid ? Math.round(v / gridSize) * gridSize : Math.round(v));

  // Derive perspective-transformed positions without mutating user coordinates
  const placedView = useMemo(() => {
    if (perspective === 'logical') {
      return { nodes: graph.nodes, containers: graph.containers, links: graph.links };
    }
    if (perspective === 'physical') {
      const bySite = new Map<string, NetworkNode[]>();
      graph.nodes.forEach((n) => {
        const k = `${n.specs.site || 'Site-1'} / ${n.specs.dc || 'DC-01'}`;
        bySite.set(k, [...(bySite.get(k) ?? []), n]);
      });
      const containers: NetworkContainer[] = [];
      const nodes: NetworkNode[] = [];
      let cx = 40;
      const palette = ['#0ea5e9', '#10b981', '#a855f7', '#f59e0b', '#ec4899'];
      Array.from(bySite.entries()).forEach(([site, list], idx) => {
        const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(list.length))));
        const rows = Math.ceil(list.length / cols);
        const w = cols * 160 + 50;
        const h = rows * 130 + 80;
        containers.push({
          id: `persp-site-${idx}`,
          label: site,
          containerType: 'Data Center',
          x: cx,
          y: 70,
          width: w,
          height: h,
          color: palette[idx % palette.length],
          metadata: {},
        });
        list.forEach((n, i) => {
          nodes.push({
            ...n,
            x: cx + 30 + (i % cols) * 160,
            y: 120 + Math.floor(i / cols) * 130,
          });
        });
        cx += w + 48;
      });
      return { nodes, containers, links: graph.links };
    }
    if (perspective === 'planes') {
      const cp = graph.nodes.filter((n) => {
        const p = ELEMENT_MAP[n.type]?.defaultPlane;
        return p === 'Control' || p === 'SBA' || p === 'IMS' || p === 'Mgmt';
      });
      const up = graph.nodes.filter((n) => !cp.includes(n));
      const nodes: NetworkNode[] = [];
      const maxCols = Math.max(cp.length, up.length, 3);
      const w = Math.max(680, maxCols * 155 + 60);
      cp.forEach((n, i) => nodes.push({ ...n, x: 70 + i * 155, y: 120 }));
      up.forEach((n, i) => nodes.push({ ...n, x: 70 + i * 155, y: 340 }));
      const containers: NetworkContainer[] = [
        { id: 'persp-cp', label: 'Control / SBA / IMS / Management Plane', containerType: 'Domain Swimlane', x: 40, y: 70, width: w, height: 180, color: '#a855f7', metadata: {} },
        { id: 'persp-up', label: 'User / Data / Optical / Radio Plane', containerType: 'Domain Swimlane', x: 40, y: 290, width: w, height: 180, color: '#10b981', metadata: {} },
      ];
      return { nodes, containers, links: graph.links };
    }
    if (perspective === 'slices') {
      const bySlice = new Map<string, NetworkNode[]>();
      graph.nodes.forEach((n) => {
        const k = n.ipConfig.vrf || n.ipConfig.sliceSnssai || 'Default VRF';
        bySlice.set(k, [...(bySlice.get(k) ?? []), n]);
      });
      const palette = ['#a855f7', '#10b981', '#0ea5e9', '#f59e0b', '#f43f5e'];
      const containers: NetworkContainer[] = [];
      const nodes: NetworkNode[] = [];
      let cy = 60;
      Array.from(bySlice.entries()).forEach(([k, list], idx) => {
        const w = Math.max(540, list.length * 155 + 50);
        containers.push({
          id: `persp-sl-${idx}`,
          label: `VRF / Slice: ${k}`,
          containerType: 'Network Slice',
          x: 40,
          y: cy,
          width: w,
          height: 160,
          color: palette[idx % palette.length],
          metadata: {},
        });
        list.forEach((n, i) => nodes.push({ ...n, x: 70 + i * 155, y: cy + 48 }));
        cy += 190;
      });
      return { nodes, containers, links: graph.links };
    }
    // Sync Chain perspective
    const syncNodes = graph.nodes.filter((n) =>
      ['ptp-gm', 'tsn-bridge', 'csg-router', 'o-ru', 'o-du', 'gnb', 'anb', 'fhgw'].includes(n.type)
    );
    const useNodes = syncNodes.length > 0 ? syncNodes : graph.nodes.slice(0, 6);
    const nodes = useNodes.map((n, i) => ({ ...n, x: 80 + i * 180, y: 200 }));
    const ids = new Set(nodes.map((n) => n.id));
    const links = graph.links.filter((l) => ids.has(l.sourceId) && ids.has(l.targetId));
    return {
      nodes,
      links,
      containers: [
        { id: 'persp-sync', label: 'ITU-T G.8275.1 / IEEE 1588v2 Phase & SyncE Chain (±1.5µs TDD Budget)', containerType: 'Domain Swimlane', x: 40, y: 120, width: Math.max(600, nodes.length * 180 + 80), height: 220, color: '#f43f5e', metadata: {} },
      ],
    };
  }, [graph, perspective]);
  // The other views place the nodes elsewhere, so dragged lines are routed automatically there
  const effectiveView = useMemo(
    () => (perspective === 'logical' ? placedView : { ...placedView, links: placedView.links.map((l) => (isBent(l) ? { ...l, bendX: undefined, bendY: undefined } : l)) }),
    [placedView, perspective]
  );

  // Isolated focus path set
  const focusSet = useMemo(() => {
    if (!isolatedNodeId) return null;
    const ns = new Set<string>([isolatedNodeId]);
    const ls = new Set<string>();
    for (const l of effectiveView.links) {
      if (l.sourceId === isolatedNodeId || l.targetId === isolatedNodeId) {
        ns.add(l.sourceId);
        ns.add(l.targetId);
        ls.add(l.id);
      }
    }
    return { nodes: ns, links: ls };
  }, [isolatedNodeId, effectiveView.links]);

  const errorEntityIds = useMemo(() => {
    const errs = new Set<string>();
    const warns = new Set<string>();
    for (const f of findings) {
      f.entityIds.forEach((id) => {
        if (f.severity === 'error') errs.add(id);
        else if (f.severity === 'warning') warns.add(id);
      });
    }
    return { errs, warns };
  }, [findings]);

  // Parallel link grouping for fanning
  const linkFanMeta = useMemo(() => {
    const groups = new Map<string, string[]>();
    effectiveView.links.forEach((l) => {
      const key = [l.sourceId, l.targetId].sort().join('::');
      groups.set(key, [...(groups.get(key) ?? []), l.id]);
    });
    const out = new Map<string, { idx: number; total: number }>();
    groups.forEach((ids) => {
      ids.forEach((id, idx) => out.set(id, { idx, total: ids.length }));
    });
    return out;
  }, [effectiveView.links]);

  /** Route and label position of every link: lines keep off other nodes, labels keep off nodes and each other. */
  const drawn = useMemo(() => {
    const routes = routeAll(effectiveView.links, effectiveView.nodes, linkFanMeta);
    const blocked = labelObstacles(effectiveView);
    const taken: Rect[] = [];
    const out = new Map<string, { route: RoutedLink; label: SceneLink['label'] }>();
    for (const l of effectiveView.links) {
      const route = routes.get(l.id);
      if (!route) continue;
      const parts = viewMode === 'LLD' ? [l.interfaceName, l.capacity, l.vlanId && `VLAN ${l.vlanId}`].filter(Boolean) : [l.interfaceName];
      out.set(l.id, { route, label: placeLabel(l, route.points, { x: route.labelX, y: route.labelY }, parts, blocked, taken, 5.45) });
    }
    return out;
  }, [effectiveView, linkFanMeta, viewMode]);

  const failing = toolMode === 'fail';
  const state = useMemo(
    () => ({ failed: new Set([...failure.nodes, ...failure.links]), cut: new Set(impact.cutOff), dead: new Set(impact.deadLinks) }),
    [failure, impact]
  );

  const selectedNode =
    selection.nodeIds.length === 1
      ? effectiveView.nodes.find((n) => n.id === selection.nodeIds[0]) ?? null
      : null;
  const selectedLink =
    selection.linkIds.length === 1
      ? effectiveView.links.find((l) => l.id === selection.linkIds[0]) ?? null
      : null;

  const fitView = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || effectiveView.nodes.length === 0) {
      setViewport({ panX: 40, panY: 40, zoom: 0.92 });
      return;
    }
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    effectiveView.containers.forEach((c) => {
      minX = Math.min(minX, c.x);
      minY = Math.min(minY, c.y);
      maxX = Math.max(maxX, c.x + c.width);
      maxY = Math.max(maxY, c.y + c.height);
    });
    effectiveView.nodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    });
    const small = rect.width < 700;
    const margin = small ? 40 : 120;
    // The failure panel covers the right side on wide screens
    const width = rect.width - (failing && !small ? 300 : 0);
    const w = Math.max(400, maxX - minX + margin);
    const h = Math.max(300, maxY - minY + margin);
    const height = rect.height * (failing && small ? 0.56 : 1);
    const z = Math.min(1.25, Math.max(0.15, Math.min(width / w, (height - 60) / h)));
    setViewport({
      zoom: z,
      panX: (width - (maxX - minX) * z) / 2 - minX * z,
      panY: (height - (maxY - minY) * z) / 2 - minY * z - (failing && small ? -14 : 10),
    });
  };

  const fitNow = useRef(fitView);
  fitNow.current = fitView;
  useEffect(() => {
    if (fitRequest) fitNow.current();
  }, [fitRequest]);
  useEffect(() => {
    if (failing) fitNow.current();
  }, [failing]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 1) {
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      const newZoom = Math.min(2.8, Math.max(0.2, viewport.zoom * factor));
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const wx = (mx - viewport.panX) / viewport.zoom;
      const wy = (my - viewport.panY) / viewport.zoom;
      setViewport({
        zoom: newZoom,
        panX: mx - wx * newZoom,
        panY: my - wy * newZoom,
      });
    }
  };

  // Two fingers zoom and pan together, wherever they land
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; wx: number; wy: number; zoom: number } | null>(null);
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    const rect = containerRef.current!.getBoundingClientRect();
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2 - rect.left, cy: (a.y + b.y) / 2 - rect.top };
  };
  const touchDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size !== 2) return;
    e.stopPropagation();
    const s = spread();
    pinch.current = { dist: s.dist, zoom: viewport.zoom, wx: (s.cx - viewport.panX) / viewport.zoom, wy: (s.cy - viewport.panY) / viewport.zoom };
    setPanState(null);
    setDragNode(null);
    setDragZone(null);
    setDragLink(null);
    setConnecting(null);
  };
  const touchMove = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (!p || fingers.current.size < 2) return;
    e.stopPropagation();
    const s = spread();
    const zoom = Math.min(2.8, Math.max(0.2, (p.zoom * s.dist) / p.dist));
    setViewport({ zoom, panX: s.cx - p.wx * zoom, panY: s.cy - p.wy * zoom });
  };
  const touchEnd = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
  };

  /** Zones and notes, and the place of every element, belong to the logical view. */
  const showLogical = () => perspective !== 'logical' && onSetPerspective('logical');

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-ui-overlay="true"]')) return;
    setNextHopMenu(null);
    if (toolMode === 'note') {
      const w = toWorld(e.clientX, e.clientY);
      showLogical();
      onAddNote(snap(w.x), snap(w.y));
      onSetToolMode('select');
      return;
    }
    if (toolMode === 'zone') {
      const w = toWorld(e.clientX, e.clientY);
      showLogical();
      onAddZone(snap(w.x), snap(w.y));
      onSetToolMode('select');
      return;
    }
    // Pan with the hand tool, Space, the middle or right button, or one finger
    const pans = toolMode === 'pan' || e.button !== 0 || spaceHeld.current || e.pointerType === 'touch';
    if (!e.shiftKey && toolMode !== 'pan') onSelect({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
    if (pans) {
      setPanState({ sx: e.clientX, sy: e.clientY, px: viewport.panX, py: viewport.panY });
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setBox({ x0: w.x, y0: w.y, x1: w.x, y1: w.y, keep: e.shiftKey ? selection.nodeIds : [] });
  };

  /** False until the pointer has really moved, so a click neither moves a node nor adds an undo step. */
  const beginMove = (dx: number, dy: number): boolean => {
    if (moveStarted.current) return true;
    if (Math.hypot(dx, dy) * viewport.zoom < 3) return false;
    moveStarted.current = true;
    onBeginMove();
    return true;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (panState) {
      setViewport((v) => ({
        ...v,
        panX: panState.px + (e.clientX - panState.sx),
        panY: panState.py + (e.clientY - panState.sy),
      }));
      return;
    }
    if (box) {
      const w = toWorld(e.clientX, e.clientY);
      setBox({ ...box, x1: w.x, y1: w.y });
      return;
    }
    if (connecting) {
      const w = toWorld(e.clientX, e.clientY);
      setConnecting({ ...connecting, x: w.x, y: w.y, moved: true });
      return;
    }
    if (dragLink) {
      const dx = (e.clientX - dragLink.sx) / viewport.zoom;
      const dy = (e.clientY - dragLink.sy) / viewport.zoom;
      if (beginMove(dx, dy)) onBendLink(dragLink.id, dragLink.bend(dx, dy));
      return;
    }
    if (dragZone && perspective === 'logical') {
      const dx = (e.clientX - dragZone.sx) / viewport.zoom;
      const dy = (e.clientY - dragZone.sy) / viewport.zoom;
      if (dragZone.kind === 'trace') return onUpdateTrace({ x: Math.round(dragZone.ox + dx), y: Math.round(dragZone.oy + dy) });
      if (!beginMove(dx, dy)) return;
      (dragZone.kind === 'note' ? onMoveNote : onMoveContainer)(dragZone.id, snap(dragZone.ox + dx), snap(dragZone.oy + dy));
      return;
    }
    if (dragNode && perspective === 'logical') {
      const dx = (e.clientX - dragNode.startMouseX) / viewport.zoom;
      const dy = (e.clientY - dragNode.startMouseY) / viewport.zoom;
      if (!beginMove(dx, dy)) return;
      const updates = dragNode.ids.map((id) => {
        const orig = dragNode.origins[id];
        let nx = snap(orig.x + dx);
        let ny = snap(orig.y + dy);
        // Magnetic alignment guide check for single drag
        if (dragNode.ids.length === 1) {
          let gx: number | null = null;
          let gy: number | null = null;
          for (const other of graph.nodes) {
            if (other.id === id) continue;
            if (Math.abs(other.x - nx) < 6) {
              nx = other.x;
              gx = other.x + other.width / 2;
            }
            if (Math.abs(other.y - ny) < 6) {
              ny = other.y;
              gy = other.y + other.height / 2;
            }
          }
          setGuides({ x: gx, y: gy });
        }
        const n = graph.nodes.find((o) => o.id === id);
        return { id, x: nx, y: ny, zoneId: zoneAt(graph, nx + (n?.width ?? 112) / 2, ny + (n?.height ?? 86) / 2)?.id };
      });
      onMoveNodes(updates);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    moveStarted.current = false;
    if (box) {
      const [l, r] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
      const [t, b] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
      setBox(null);
      if ((r - l) * viewport.zoom > 4 || (b - t) * viewport.zoom > 4) {
        const hit = effectiveView.nodes.filter((n) => n.x < r && n.x + n.width > l && n.y < b && n.y + n.height > t).map((n) => n.id);
        onSelect({ nodeIds: [...new Set([...box.keep, ...hit])], linkIds: [], containerId: null, annotationId: null });
      }
      return;
    }
    if (connecting) {
      if (!connecting.moved) {
        const n = effectiveView.nodes.find((x) => x.id === connecting.srcId);
        if (n) setNextHopMenu({ node: n, side: connecting.srcPort });
      } else {
        const w = toWorld(e.clientX, e.clientY);
        const target = effectiveView.nodes.find(
          (n) => n.id !== connecting.srcId && w.x >= n.x - 16 && w.x <= n.x + n.width + 16 && w.y >= n.y - 16 && w.y <= n.y + n.height + 16
        );
        const src = effectiveView.nodes.find((n) => n.id === connecting.srcId);
        if (target && src) {
          const [, tp] = chooseOptimalPorts(src, target);
          onCreateLink(src.id, connecting.srcPort, target.id, tp);
        }
      }
      setConnecting(null);
    }
    setPanState(null);
    setDragNode(null);
    setDragZone(null);
    setDragLink(null);
    setGuides({ x: null, y: null });
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/netarch-element')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const w = toWorld(e.clientX, e.clientY);
      const zone = zoneAt(graph, w.x, w.y);
      if (zone && draggingElementDef) {
        const hint = getCompatibilityHint(draggingElementDef, zone.label, zone.containerType);
        setDropHint(hint ? { x: w.x, y: w.y - 38, text: hint } : null);
      } else {
        setDropHint(null);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    const elId = e.dataTransfer.getData('application/netarch-element');
    if (!elId) return;
    e.preventDefault();
    const w = toWorld(e.clientX, e.clientY);
    const zone = zoneAt(graph, w.x, w.y);
    showLogical();
    onDropLibraryElement(elId, snap(w.x - 56), snap(w.y - 43), zone?.id);
    setDropHint(null);
  };

  /** True when a press should pan or place something, even on top of a node or zone. */
  const actsOnCanvas = (e: React.PointerEvent) => ['pan', 'note', 'zone'].includes(toolMode) || e.button !== 0 || spaceHeld.current;

  const startNodeDrag = (node: NetworkNode, e: React.PointerEvent) => {
    if (actsOnCanvas(e)) return;
    e.stopPropagation();
    if (failing) return onFail('node', node.id);
    if (toolMode === 'connect') {
      const p = getPortPoint(node, 'E');
      setConnecting({ srcId: node.id, srcPort: 'E', x: p.x, y: p.y, moved: false });
      return;
    }
    if (e.altKey) {
      onToggleIsolate(isolatedNodeId === node.id ? null : node.id);
      return;
    }
    const alreadySelected = selection.nodeIds.includes(node.id);
    const ids = e.shiftKey
      ? alreadySelected
        ? selection.nodeIds.filter((i) => i !== node.id)
        : [...selection.nodeIds, node.id]
      : alreadySelected
      ? selection.nodeIds
      : [node.id];
    onSelect({ nodeIds: ids, linkIds: [], containerId: null, annotationId: null });
    const origins: Record<string, { x: number; y: number }> = {};
    effectiveView.nodes.forEach((n) => {
      if (ids.includes(n.id)) origins[n.id] = { x: n.x, y: n.y };
    });
    setDragNode({ ids, startMouseX: e.clientX, startMouseY: e.clientY, origins });
  };

  const pressLink = (l: NetworkLink, e: React.PointerEvent) => {
    if (actsOnCanvas(e)) return;
    e.stopPropagation();
    if (failing) return onFail('link', l.id);
    onSelect({ nodeIds: [], linkIds: [l.id], containerId: null, annotationId: null });
    const route = drawn.get(l.id)?.route;
    const [src, dst] = [l.sourceId, l.targetId].map((id) => graph.nodes.find((n) => n.id === id));
    if (perspective === 'logical' && route && src && dst) setDragLink({ id: l.id, sx: e.clientX, sy: e.clientY, bend: startBend(l, src, dst, route, toWorld(e.clientX, e.clientY)) });
  };

  const gridBgStyle: React.CSSProperties = {
    backgroundImage: `
      linear-gradient(to right, var(--grid-minor) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-minor) 1px, transparent 1px),
      linear-gradient(to right, var(--grid-major) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-major) 1px, transparent 1px)
    `,
    backgroundSize: `${gridSize * viewport.zoom}px ${gridSize * viewport.zoom}px, ${gridSize * viewport.zoom}px ${gridSize * viewport.zoom}px, ${gridSize * 5 * viewport.zoom}px ${gridSize * 5 * viewport.zoom}px, ${gridSize * 5 * viewport.zoom}px ${gridSize * 5 * viewport.zoom}px`,
    backgroundPosition: `${viewport.panX}px ${viewport.panY}px`,
  };

  const flowMatches = (l: NetworkLink) => {
    const plane = l.plane;
    if (flowFilter === 'off') return false;
    if (flowFilter === 'all') return true;
    if (flowFilter === 'user') return plane === 'User' || plane === 'Optical';
    if (flowFilter === 'control') return plane === 'Control' || plane === 'SBA';
    if (flowFilter === 'ims') return plane === 'IMS';
    // The O-RAN interfaces by name: E2, A1, O1, O2 and the Open Fronthaul, plus F1 and E1 between the O-RAN units
    if (flowFilter === 'oran') return /\b(e2|a1|o1|o2|e1|f1(-[cu])?)\b|open[- ]?fh|fronthaul|ecpri/i.test(l.interfaceName);
    if (flowFilter === 'ai') return plane === 'AI-Plane';
    if (flowFilter === 'sync') return plane === 'Sync';
    return false;
  };

  // Minimap bounds
  const mm = useMemo(() => {
    let minX = 0, minY = 0, maxX = 1400, maxY = 800;
    effectiveView.nodes.forEach((n) => {
      minX = Math.min(minX, n.x - 40);
      minY = Math.min(minY, n.y - 40);
      maxX = Math.max(maxX, n.x + n.width + 60);
      maxY = Math.max(maxY, n.y + n.height + 60);
    });
    return { minX, minY, w: Math.max(100, maxX - minX), h: Math.max(100, maxY - minY) };
  }, [effectiveView.nodes]);

  return (
    <div
      ref={containerRef}
      dir="ltr"
      style={gridBgStyle}
      className="relative flex-1 overflow-hidden bg-[var(--bg-canvas)] select-none touch-none min-w-0"
      onPointerDownCapture={touchDown}
      onPointerMoveCapture={touchMove}
      onPointerUpCapture={touchEnd}
      onPointerCancel={(e) => {
        touchEnd(e);
        handlePointerUp(e);
      }}
      onWheel={handleWheel}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top-Left Compact Perspective Switcher & Breadcrumb */}
      <div
        data-ui-overlay="true"
        className="no-print absolute top-3 left-3 right-3 z-20 flex flex-col items-start gap-1.5 pointer-events-none [&>*]:pointer-events-auto"
      >
        <div className="max-w-full overflow-x-auto touch-pan-x flex items-center gap-0.5 p-1 rounded-lg bg-white/95 dark:bg-[#111927]/95 backdrop-blur border border-slate-200 dark:border-[#24334b] shadow-sm">
          {PERSPECTIVES.map((p) => (
            <button
              key={p.id}
              onClick={() => onSetPerspective(p.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                perspective === p.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {(breadcrumbStack.length > 1 || isolatedNodeId || diffOverlay) && (
          <div className="flex items-center gap-2 flex-wrap">
            {breadcrumbStack.length > 1 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/95 dark:bg-[#111927]/95 border border-slate-200 dark:border-[#24334b] text-[11px]">
                {breadcrumbStack.map((b, idx) => (
                  <React.Fragment key={b.id}>
                    {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400" />}
                    <button
                      onClick={() => onNavigateBreadcrumb(idx)}
                      className={`hover:underline ${
                        idx === breadcrumbStack.length - 1
                          ? 'font-semibold text-sky-600 dark:text-sky-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}
            {isolatedNodeId && (
              <button
                onClick={() => onToggleIsolate(null)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 text-white text-[11px] font-medium shadow-sm"
              >
                <Focus className="w-3 h-3" /> Clear Path Focus <X className="w-3 h-3" />
              </button>
            )}
            {diffOverlay && (
              <button
                onClick={onClearDiff}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-medium shadow-sm"
              >
                Version Diff Active (+{diffOverlay.addedIds.size} / ~{diffOverlay.modifiedIds.size} / −{diffOverlay.removedCount})
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Trace Underlay Mini Controls */}
      {traceUnderlay.imageDataUrl && (
        <div
          data-ui-overlay="true"
          className="no-print absolute top-14 xl:top-3 right-3 z-20 flex flex-wrap justify-end items-center gap-2 max-w-[min(420px,calc(100%-1.5rem))] px-2.5 py-1.5 rounded-lg bg-white/95 dark:bg-[#111927]/95 border border-slate-200 dark:border-[#24334b] shadow-sm text-[11px]"
        >
          <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
          <span className="max-w-[110px] truncate text-slate-700 dark:text-slate-200">{traceUnderlay.fileName}</span>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={traceUnderlay.opacity}
            onChange={(e) => onUpdateTrace({ opacity: Number(e.target.value) })}
            className="w-16 accent-sky-500"
            title="Trace underlay opacity"
          />
          <button onClick={() => onUpdateTrace({ visible: !traceUnderlay.visible })} className="p-0.5 text-slate-500 hover:text-sky-500" title="Toggle trace visibility (U)">
            {traceUnderlay.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => onUpdateTrace({ locked: !traceUnderlay.locked })} className="p-0.5 text-slate-500 hover:text-sky-500" title={traceUnderlay.locked ? 'Unlock the picture to move, resize or turn it' : 'Lock the picture in place'}>
            {traceUnderlay.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => onUpdateTrace({ imageDataUrl: null, fileName: '' })} className="p-0.5 text-slate-500 hover:text-red-500" title="Remove trace image">
            <X className="w-3.5 h-3.5" />
          </button>
          {!traceUnderlay.locked && (
            <div className="w-full grid grid-cols-3 gap-2">
              <div className="col-span-3 text-slate-600 dark:text-slate-300">Drag the picture to move it.</div>
              {/* The picture keeps its shape */}
              <NumField label="Width" min={100} max={6000} step={10} value={Math.round(traceUnderlay.width)} onChange={(v) => onUpdateTrace({ width: v, height: (v * traceUnderlay.height) / traceUnderlay.width })} />
              <NumField label="Turn (°)" min={-180} max={180} value={traceUnderlay.rotation} onChange={(v) => onUpdateTrace({ rotation: v })} />
              <NumField label="Contrast (%)" min={20} max={300} step={10} value={traceUnderlay.contrast} onChange={(v) => onUpdateTrace({ contrast: v })} />
            </div>
          )}
        </div>
      )}

      {/* Zero-Friction Empty State Start Cards */}
      {graph.nodes.length === 0 && (
        <div
          data-ui-overlay="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 px-4 pt-16 pb-28"
        >
          <div dir={isRtl() ? 'rtl' : 'ltr'} className="pointer-events-auto touch-pan-y grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-5xl w-full max-h-full overflow-y-auto">
            <button
              onClick={onOpenWizard}
              className="p-5 text-start rounded-xl bg-white dark:bg-[#111927] border border-violet-400 dark:border-violet-500 hover:border-violet-600 transition-colors shadow-sm"
            >
              <Wand2 className="w-6 h-6 text-violet-600 dark:text-violet-400 mb-3" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Start wizard</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Answer a few questions about technology, sites and redundancy, and get a first design.
              </p>
            </button>
            <button
              onClick={onOpenTemplates}
              className="p-5 text-start rounded-xl bg-white dark:bg-[#111927] border border-slate-200 dark:border-[#24334b] hover:border-sky-500 transition-colors shadow-sm"
            >
              <LayoutTemplate className="w-6 h-6 text-sky-500 mb-3" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">18 Ready E2E Templates</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Load 5G SA, Open RAN, VoNR, AI-RAN, 6G, IP/MPLS, or MEF 3.0 blueprints.
              </p>
            </button>
            <button
              onClick={onOpenImport}
              className="p-5 text-start rounded-xl bg-white dark:bg-[#111927] border border-slate-200 dark:border-[#24334b] hover:border-sky-500 transition-colors shadow-sm"
            >
              <Upload className="w-6 h-6 text-emerald-500 mb-3" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Import Visio, PPTX, PDF or Photo</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Drop existing slides, PNG/JPG diagrams, Draw.io XML, CSV, or JSON.
              </p>
            </button>
            <div className="p-5 rounded-xl bg-white dark:bg-[#111927] border border-slate-200 dark:border-[#24334b] shadow-sm">
              <Sparkles className="w-6 h-6 text-violet-500 mb-3" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Drag from Left Library</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Drag any of 160+ Telecom, IP, Optical &amp; Cloud shapes directly onto the canvas.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main World Transform Layer */}
      <div
        className="absolute origin-top-left"
        style={{
          transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
        }}
      >
        {/* Trace Underlay Image */}
        {safeImageDataUrl(traceUnderlay.imageDataUrl) && traceUnderlay.visible && (
          <img
            src={safeImageDataUrl(traceUnderlay.imageDataUrl)}
            alt={traceUnderlay.fileName}
            draggable={false}
            style={{
              position: 'absolute',
              left: traceUnderlay.x,
              top: traceUnderlay.y,
              width: traceUnderlay.width,
              maxWidth: 'none', // the base styles limit pictures to their parent, which has no width here
              height: traceUnderlay.height,
              opacity: traceUnderlay.opacity,
              transform: `rotate(${traceUnderlay.rotation}deg)`,
              filter: `contrast(${traceUnderlay.contrast}%)`,
              pointerEvents: traceUnderlay.locked ? 'none' : 'auto',
              cursor: 'move',
              // Above the design while it is being placed, so it can be grabbed anywhere
              zIndex: traceUnderlay.locked ? undefined : 25,
            }}
            data-testid="trace"
            onPointerDown={(e) => {
              if (traceUnderlay.locked || actsOnCanvas(e)) return;
              e.stopPropagation();
              setDragZone({ kind: 'trace', id: 'trace', sx: e.clientX, sy: e.clientY, ox: traceUnderlay.x, oy: traceUnderlay.y });
            }}
          />
        )}

        {/* Containers / Zones */}
        {effectiveView.containers.map((c) => (
          <div
            key={c.id}
            style={{
              left: c.x,
              top: c.y,
              width: c.width,
              height: c.height,
              borderColor: `${c.color}99`,
              backgroundColor: `${c.color}${isDark ? '14' : '12'}`,
            }}
            onPointerDown={(e) => {
              // Shift starts a selection box inside a zone; the other tools and panning act on the canvas
              if (e.shiftKey || actsOnCanvas(e)) return;
              e.stopPropagation();
              if (failing) return onFail('zone', c.id);
              onSelect({ nodeIds: [], linkIds: [], containerId: c.id, annotationId: null });
              if (perspective === 'logical') {
                setDragZone({ kind: 'zone', id: c.id, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y });
              }
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (c.drillDownCanvasId && !failing) onDrillDown(c);
            }}
            className={`absolute rounded-xl border border-dashed transition-colors ${
              selection.containerId === c.id ? 'ring-2 ring-sky-500/70' : diffOverlay?.addedIds.has(c.id) ? 'ring-2 ring-emerald-500/60' : diffOverlay?.modifiedIds.has(c.id) ? 'ring-2 ring-amber-500/60' : ''
            } ${c.drillDownCanvasId ? 'cursor-pointer' : 'cursor-move'}`}
          >
            <div className="px-3 pt-2 flex items-center justify-between gap-2">
              <span
                className="text-[11.5px] font-semibold truncate"
                translate="no"
                style={{ color: c.color }}
              >
                {c.label}
              </span>
              {c.drillDownCanvasId && (
                <span className="text-[10px] font-mono-tab text-slate-400 whitespace-nowrap shrink-0">
                  2× click LLD →
                </span>
              )}
            </div>
          </div>
        ))}

        {/* SVG Links Layer */}
        <svg
          className="overflow-visible pointer-events-none"
          style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1 }}
        >
          <defs>
            {Object.entries(PLANE_STYLES).map(([p, s]) => (
              <marker
                key={p}
                id={`arr-${p.replace(/\W/g, '')}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={s.color} />
              </marker>
            ))}
          </defs>

          {/* Magnetic alignment hairlines */}
          {guides.x !== null && (
            <line x1={guides.x} y1={-400} x2={guides.x} y2={1600} stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 4" />
          )}
          {guides.y !== null && (
            <line x1={-400} y1={guides.y} x2={2400} y2={guides.y} stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 4" />
          )}

          {effectiveView.links.map((l) => {
            const r = drawn.get(l.id)?.route;
            if (!r) return null;
            const pStyle = PLANE_STYLES[l.plane] ?? PLANE_STYLES.User;
            const isSelected = selection.linkIds.includes(l.id);
            const hasErr = errorEntityIds.errs.has(l.id);
            const hasMtuWarn =
              conditionalFormatting.highlightMtu &&
              l.mtu < 1550 &&
              carriesGtpU(l);
            const highUtil = conditionalFormatting.highlightUtilization && l.utilizationPct >= 80;
            const down = failing && state.dead.has(l.id);
            const changed = diffOverlay?.addedIds.has(l.id) ? '#10b981' : diffOverlay?.modifiedIds.has(l.id) ? '#f59e0b' : null;
            const color = down ? '#94a3b8' : changed ? changed : hasErr || highUtil ? '#ef4444' : hasMtuWarn ? '#f59e0b' : l.customColor || pStyle.color;
            const dim = focusSet && !focusSet.links.has(l.id);
            const activeFlow = flowMatches(l);
            const markerKey = `url(#arr-${l.plane.replace(/\W/g, '')})`;
            const mid = r.points[Math.floor(r.points.length / 2)];
            const prev = r.points[Math.floor(r.points.length / 2) - 1];

            return (
              <g key={l.id} style={{ opacity: dim ? 0.16 : 1 }} className="transition-opacity">
                {/* Invisible hit target */}
                <path
                  d={r.pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="14"
                  data-link={l.id}
                  className={`pointer-events-auto ${perspective === 'logical' && !failing ? 'cursor-move' : 'cursor-pointer'}`}
                  onPointerDown={(e) => pressLink(l, e)}
                />
                <path
                  d={r.pathD}
                  fill="none"
                  stroke={color}
                  strokeWidth={isSelected ? pStyle.width + 1.4 : pStyle.width}
                  strokeDasharray={down ? '3 5' : l.dashed ? pStyle.dash || '6 4' : hasMtuWarn ? '6 4' : undefined}
                  strokeLinecap="round"
                  markerEnd={!down && l.arrow !== 'none' ? markerKey : undefined}
                  markerStart={!down && l.arrow === 'both' ? markerKey : undefined}
                  className={hasMtuWarn ? 'animate-mtu-warn' : ''}
                />
                {failing && state.failed.has(l.id) && (
                  <path
                    d={`M ${(mid.x + prev.x) / 2 - 7} ${(mid.y + prev.y) / 2 - 7} l 14 14 m 0 -14 l -14 14`}
                    stroke="#dc2626"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}
                {activeFlow && !down && (
                  <path
                    d={r.pathD}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2.4"
                    strokeDasharray="6 26"
                    strokeLinecap="round"
                    className="animate-flow-pulse"
                  />
                )}
              </g>
            );
          })}

          {/* Active drag-connect preview line */}
          {connecting && (() => {
            const src = effectiveView.nodes.find((n) => n.id === connecting.srcId);
            if (!src) return null;
            const p = getPortPoint(src, connecting.srcPort);
            return (
              <path
                d={`M ${p.x} ${p.y} L ${connecting.x} ${connecting.y}`}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
            );
          })()}
        </svg>

        {/* Removed ghost nodes from Version Diff */}
        {diffOverlay?.removedNodes.map((n) => (
          <div
            key={`rem-${n.id}`}
            style={{ left: n.x, top: n.y, width: n.width, height: n.height }}
            className="absolute rounded-lg border-2 border-dashed border-red-500/80 bg-red-500/10 flex flex-col items-center justify-center pointer-events-none opacity-65"
          >
            <span className="text-[10px] font-semibold text-red-400">− {n.name}</span>
          </div>
        ))}

        {/* Network Element Nodes */}
        {effectiveView.nodes.map((n) => {
          const def = ELEMENT_MAP[n.type] ?? ELEMENT_MAP['pe-router'];
          const isSelected = selection.nodeIds.includes(n.id);
          const isHovered = hoveredNodeId === n.id;
          const dim = focusSet && !focusSet.nodes.has(n.id);
          const hasErr = errorEntityIds.errs.has(n.id);
          const hasWarn = errorEntityIds.warns.has(n.id);
          const spofRing = conditionalFormatting.highlightSpof && findings.some((f) => f.ruleId === 'RES-01' && f.entityIds.includes(n.id));
          const isAdded = diffOverlay?.addedIds.has(n.id);
          const isMod = diffOverlay?.modifiedIds.has(n.id);
          const svgMarkup = getElementSvgMarkup(
            def.iconKey,
            def.accentColor,
            def.shortCode,
            visualStyle === '2.5d',
            isDark
          );

          let ringClass = 'border-slate-300 dark:border-[#24334b]';
          if (failing && state.failed.has(n.id)) ringClass = 'border-red-600 ring-4 ring-red-600/40';
          else if (failing && state.cut.has(n.id)) ringClass = 'border-amber-500 border-dashed ring-2 ring-amber-500/40';
          else if (isSelected) ringClass = 'border-sky-500 ring-2 ring-sky-500/35';
          else if (hasErr || spofRing) ringClass = 'border-red-500 ring-2 ring-red-500/30';
          else if (isAdded) ringClass = 'border-emerald-500 ring-2 ring-emerald-500/35';
          else if (isMod) ringClass = 'border-amber-500 ring-2 ring-amber-500/35';
          else if (hasWarn) ringClass = 'border-amber-500/70';

          return (
            <div
              key={n.id}
              style={{ left: n.x, top: n.y, width: n.width, height: n.height, opacity: dim ? 0.16 : failing && (state.failed.has(n.id) || state.cut.has(n.id)) ? 0.6 : 1 }}
              data-node={n.name}
              data-fail={failing ? (state.failed.has(n.id) ? 'failed' : state.cut.has(n.id) ? 'cut' : undefined) : undefined}
              onPointerDown={(e) => startNodeDrag(n, e)}
              onMouseEnter={() => setHoveredNodeId(n.id)}
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`absolute rounded-xl bg-white dark:bg-[#111927] border transition-opacity flex flex-col items-center justify-between px-1.5 pt-1.5 pb-1 shadow-sm cursor-grab active:cursor-grabbing ${ringClass}`}
            >
              {failing && (state.failed.has(n.id) || state.cut.has(n.id)) && (
                <span className={`absolute -top-2.5 left-1 px-1.5 rounded text-[9.5px] font-semibold ${state.failed.has(n.id) ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-950'}`}>
                  {state.failed.has(n.id) ? 'Failed' : 'Cut off'}
                </span>
              )}

              {/* Conditional lifecycle text tag */}
              {conditionalFormatting.highlightLifecycle && n.status !== 'Existing' && (
                <span
                  className={`absolute -top-2.5 right-1 px-1.5 py-0.2 rounded text-[9px] font-semibold uppercase tracking-wide ${
                    n.status === 'New'
                      ? 'bg-emerald-600 text-white'
                      : n.status === 'Swap'
                      ? 'bg-amber-600 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {n.status}
                </span>
              )}

              <div
                className="w-11 h-11 pointer-events-none shrink-0"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />

              {editingNodeId === n.id ? (
                <input
                  autoFocus
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={() => {
                    if (!cancelEdit.current && editValue.trim()) onRenameNode(n.id, editValue.trim());
                    cancelEdit.current = false;
                    setEditingNodeId(null);
                  }}
                  onKeyDown={(e) => {
                    // Leaving the field saves it, so Enter and Escape only leave
                    if (e.key === 'Escape') cancelEdit.current = true;
                    if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="w-full px-1 text-[10.5px] font-semibold text-center rounded bg-slate-100 dark:bg-[#0b111c] text-slate-900 dark:text-white border border-sky-500 focus:outline-none"
                />
              ) : (
                <div
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditValue(n.name);
                    setEditingNodeId(n.id);
                  }}
                  className="w-full text-center text-[10.5px] font-semibold text-slate-900 dark:text-slate-100 truncate px-0.5 leading-tight"
                  title="Double-click to rename · Alt+Click to isolate path"
                >
                  <span translate="no">{n.name}</span>
                </div>
              )}

              {/* Second line, inside the card as in the exports, so links and labels never cover it */}
              <div className="w-full text-center truncate leading-tight text-[9.5px] font-mono-tab text-slate-500 dark:text-slate-400 pointer-events-none">
                {viewMode === 'LLD'
                  ? n.ipConfig.mgmtIp || n.specs.capacity
                  : `${n.deployment} · ${n.specs.redundancy}`}
              </div>

              {/* 4-Side Hover Quick-Connect (+) Handles */}
              {!failing && (isHovered || (isSelected && selection.nodeIds.length === 1) || toolMode === 'connect') &&
                (['N', 'S', 'E', 'W'] as PortSide[]).map((side) => {
                  const posCls =
                    side === 'N'
                      ? '-top-2.5 left-1/2 -translate-x-1/2'
                      : side === 'S'
                      ? '-bottom-2.5 left-1/2 -translate-x-1/2'
                      : side === 'E'
                      ? 'top-1/2 -right-2.5 -translate-y-1/2'
                      : 'top-1/2 -left-2.5 -translate-y-1/2';
                  return (
                    <button
                      key={side}
                      data-ui-overlay="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const p = getPortPoint(n, side);
                        setConnecting({ srcId: n.id, srcPort: side, x: p.x, y: p.y, moved: false });
                      }}
                      title="Drag to connect · Click for Smart Next-Hop suggestions"
                      className={`absolute ${posCls} w-5 h-5 rounded-full bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center shadow-md border border-white dark:border-[#0b111c] cursor-crosshair transition-transform hover:scale-110 z-30`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  );
                })}
            </div>
          );
        })}

        {/* Link labels, above the nodes so that none can be hidden */}
        <svg className="overflow-visible pointer-events-none" style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1 }}>
          {effectiveView.links.map((l) => {
            const b = drawn.get(l.id)?.label;
            if (!b) return null;
            const chosen = selection.linkIds.includes(l.id);
            const color = errorEntityIds.errs.has(l.id) ? '#ef4444' : l.customColor || (PLANE_STYLES[l.plane] ?? PLANE_STYLES.User).color;
            const faded = (focusSet && !focusSet.links.has(l.id)) || (failing && state.dead.has(l.id));
            return (
              <g key={l.id} data-label={l.interfaceName} opacity={faded ? 0.35 : 1} className={`pointer-events-auto ${perspective === 'logical' && !failing ? 'cursor-move' : 'cursor-pointer'}`} onPointerDown={(e) => pressLink(l, e)}>
                <rect x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={4} fill={isDark ? '#0b111c' : '#ffffff'} stroke={chosen ? color : `${color}99`} strokeWidth={chosen ? 1.6 : 1} />
                {b.lines.map((t, i) => (
                  <text key={i} x={b.x} y={b.y - b.h / 2 + 10.6 + i * 10} data-raw textAnchor="middle" fontSize="9" fontWeight={i ? 400 : 600} fill={isDark ? '#e2e8f0' : '#0f172a'} fontFamily="IBM Plex Mono, ui-monospace, monospace">
                    {t}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>

        {/* Floating Smart Next-Hop Spawner Popover */}
        {nextHopMenu && (() => {
          const suggestions = getSuggestedNextHops(nextHopMenu.node);
          const ox = nextHopMenu.side === 'W' ? nextHopMenu.node.x - 190 : nextHopMenu.node.x + nextHopMenu.node.width + 16;
          const oy = nextHopMenu.node.y;
          return (
            <div
              data-ui-overlay="true"
              style={{ left: ox, top: oy }}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute w-48 p-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-40"
            >
              <div className="flex items-center justify-between px-2 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                <span>Smart Next-Hop</span>
                <button onClick={() => setNextHopMenu(null)}><X className="w-3 h-3" /></button>
              </div>
              {suggestions.map((s) => (
                <button
                  key={`${s.elementId}-${s.interfaceName}`}
                  onClick={() => {
                    onSpawnNextHop(nextHopMenu.node, s.elementId, nextHopMenu.side);
                    setNextHopMenu(null);
                  }}
                  className="w-full px-2 py-1.5 rounded-md flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
                >
                  <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">{s.shortCode}</span>
                  <span className="text-[10px] font-mono-tab text-sky-600 dark:text-sky-400 shrink-0">{s.interfaceName}</span>
                </button>
              ))}
            </div>
          );
        })()}

        {/* Floating Contextual Mini-Toolbar over Selected Node */}
        {selectedNode && !editingNodeId && (
          <div
            data-ui-overlay="true"
            style={{
              left: selectedNode.x + selectedNode.width / 2,
              top: selectedNode.y - 44,
              transform: 'translateX(-50%)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="no-print absolute flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-lg z-40 whitespace-nowrap"
          >
            <MiniBtn label={selectedNode.deployment} title="Cycle deployment (PNF/VNF/CNF/Cloud/SaaS)" onClick={() => {
              const order: NetworkNode['deployment'][] = ['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'];
              const next = order[(order.indexOf(selectedNode.deployment) + 1) % order.length];
              onUpdateNodeQuick(selectedNode.id, { deployment: next });
            }} />
            <MiniBtn label={selectedNode.specs.redundancy} title="Cycle redundancy" onClick={() => {
              const order: NetworkNode['specs']['redundancy'][] = ['Single', '1+1', 'N+1', 'Geo-HA', 'Active-Active'];
              const next = order[(order.indexOf(selectedNode.specs.redundancy) + 1) % order.length];
              onUpdateNodeQuick(selectedNode.id, { specs: { ...selectedNode.specs, redundancy: next } });
            }} />
            <MiniIconBtn title="Isolate connected path" onClick={() => onToggleIsolate(isolatedNodeId === selectedNode.id ? null : selectedNode.id)}>
              <Focus className="w-3.5 h-3.5" />
            </MiniIconBtn>
            <MiniIconBtn title="Save to Scratchpad" onClick={() => onSaveToScratchpad(selectedNode)}>
              <BookmarkPlus className="w-3.5 h-3.5" />
            </MiniIconBtn>
            <MiniIconBtn title="Duplicate (Ctrl+D)" onClick={onDuplicateSelection}>
              <Copy className="w-3.5 h-3.5" />
            </MiniIconBtn>
            <MiniIconBtn title="Delete" onClick={onDeleteSelection} danger>
              <Trash2 className="w-3.5 h-3.5" />
            </MiniIconBtn>
            <div className="w-px h-4 bg-slate-200 dark:bg-[#24334b] mx-0.5" />
            <MiniBtn label="Specs →" title="Open Full Inspector" onClick={onOpenInspector} accent />
          </div>
        )}

        {/* Floating Contextual Mini-Toolbar over Selected Link */}
        {selectedLink && (() => {
          const r = drawn.get(selectedLink.id)?.label;
          if (!r) return null;
          return (
            <div
              data-ui-overlay="true"
              style={{ left: r.x, top: r.y - 46, transform: 'translateX(-50%)' }}
              onPointerDown={(e) => e.stopPropagation()}
              className="no-print absolute flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-lg z-40 whitespace-nowrap"
            >
              <MiniBtn label={selectedLink.capacity} title="Cycle capacity" onClick={() => {
                const caps = ['1 Gbps', '10 Gbps', '25 Gbps', '100 Gbps', '400 Gbps'];
                onUpdateLinkQuick(selectedLink.id, { capacity: caps[(caps.indexOf(selectedLink.capacity) + 1) % caps.length] });
              }} />
              <MiniBtn label={selectedLink.routing} title="Cycle routing style" onClick={() => {
                const modes: NetworkLink['routing'][] = ['orthogonal', 'bezier', 'straight', 'sba-bus'];
                onUpdateLinkQuick(selectedLink.id, { routing: modes[(modes.indexOf(selectedLink.routing) + 1) % modes.length] });
              }} />
              <MiniBtn label={`MTU ${selectedLink.mtu}`} title="Set MTU 1600 / 9000 / 1500" onClick={() => {
                const mtus = [1500, 1600, 9000];
                onUpdateLinkQuick(selectedLink.id, { mtu: mtus[(mtus.indexOf(selectedLink.mtu) + 1) % mtus.length] });
              }} />
              {isBent(selectedLink) && <MiniBtn label="Reset line" title="Put the line back in its automatic place" onClick={() => onUpdateLinkQuick(selectedLink.id, { bendX: undefined, bendY: undefined })} />}
              <MiniIconBtn title="Delete link" onClick={onDeleteSelection} danger>
                <Trash2 className="w-3.5 h-3.5" />
              </MiniIconBtn>
              <div className="w-px h-4 bg-slate-200 dark:bg-[#24334b] mx-0.5" />
              <MiniBtn label="Specs →" title="Open Link Inspector" onClick={onOpenInspector} accent />
            </div>
          );
        })()}

        {/* Canvas Text Annotations */}
        {perspective === 'logical' && graph.annotations.map((ann) => (
          <div
            key={ann.id}
            data-note={ann.id}
            style={{ left: ann.x, top: ann.y, fontSize: ann.fontSize, color: ann.color }}
            onPointerDown={(e) => {
              if (editingNoteId === ann.id) return e.stopPropagation();
              if (actsOnCanvas(e)) return;
              e.stopPropagation();
              onSelect({ nodeIds: [], linkIds: [], containerId: null, annotationId: ann.id });
              setDragZone({ kind: 'note', id: ann.id, sx: e.clientX, sy: e.clientY, ox: ann.x, oy: ann.y });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditingNoteId(ann.id);
              setEditValue(ann.text);
            }}
            className={`absolute px-2.5 py-1 rounded-md bg-white/90 dark:bg-[#111927]/90 border text-slate-700 dark:text-slate-300 font-medium cursor-move whitespace-pre shadow-xs ${
              selection.annotationId === ann.id ? 'border-sky-500 ring-2 ring-sky-500/35' : diffOverlay?.addedIds.has(ann.id) ? 'border-emerald-500' : diffOverlay?.modifiedIds.has(ann.id) ? 'border-amber-500' : 'border-slate-200 dark:border-[#24334b]'
            }`}
          >
            {editingNoteId === ann.id ? (
              <div className="flex items-start gap-1">
                <textarea
                  autoFocus
                  rows={Math.max(2, editValue.split('\n').length)}
                  cols={34}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={() => {
                    if (!cancelEdit.current) onUpdateNote(ann.id, editValue);
                    cancelEdit.current = false;
                    setEditingNoteId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelEdit.current = true;
                    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  className="bg-transparent border-b border-sky-500 focus:outline-none text-xs resize-none"
                />
                {/* The press would first take the focus, which closes the editor before the click arrives */}
                <button onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); cancelEdit.current = true; onDeleteNote(ann.id); setEditingNoteId(null); cancelEdit.current = false; }} title="Delete note" aria-label="Delete note" className="text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              ann.text
            )}
          </div>
        ))}

        {/* Selection box */}
        {box && (
          <div
            style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }}
            className="absolute border border-sky-500 bg-sky-500/10 pointer-events-none z-20"
          />
        )}

        {/* Live drag-time compatibility hint */}
        {dropHint && (
          <div
            style={{ left: dropHint.x, top: dropHint.y }}
            className="absolute px-2 py-1 rounded bg-emerald-600 text-white text-[10.5px] font-semibold shadow-md pointer-events-none whitespace-nowrap"
          >
            {dropHint.text}
          </div>
        )}
      </div>

      {overlay}

      {/* Floating Bottom-Center Tool Dock */}
      <div
        data-ui-overlay="true"
        data-tour="toolbar"
        className="no-print absolute bottom-3 md:bottom-9 inset-x-0 mx-auto w-fit z-30 max-w-[calc(100%-1rem)] flex flex-wrap justify-center items-center gap-0.5 px-2 py-1.5 rounded-xl bg-white/95 dark:bg-[#111927]/95 backdrop-blur border border-slate-200 dark:border-[#24334b] shadow-lg"
      >
        <DockBtn active={toolMode === 'select'} onClick={() => onSetToolMode('select')} title="Select (V): click, or drag a box around nodes"><MousePointer2 className="w-4 h-4" /></DockBtn>
        <DockBtn active={toolMode === 'pan'} onClick={() => onSetToolMode('pan')} title="Pan Canvas (H), or hold Space and drag"><Hand className="w-4 h-4" /></DockBtn>
        <DockBtn active={toolMode === 'connect'} onClick={() => onSetToolMode('connect')} title="Connect Links (L)"><GitFork className="w-4 h-4" /></DockBtn>
        <DockBtn active={toolMode === 'zone'} onClick={() => onSetToolMode('zone')} title="Add Zone Box (Z)"><Box className="w-4 h-4" /></DockBtn>
        <DockBtn active={toolMode === 'note'} onClick={() => onSetToolMode('note')} title="Add Note (T)"><StickyNote className="w-4 h-4" /></DockBtn>
        <DockBtn active={failing} onClick={() => onSetToolMode(failing ? 'select' : 'fail')} title="Failure Simulation (F): switch off nodes, links or zones and see what is cut off"><Zap className="w-4 h-4" /></DockBtn>
        <div className="w-px h-5 bg-slate-200 dark:bg-[#24334b] mx-1" />
        <DockBtn onClick={onAutoLayout} title="Auto-Layout: tidy zones, nodes and links"><Sparkles className="w-4 h-4" /></DockBtn>
        <div className="relative">
          <DockBtn
            active={flowFilter !== 'off'}
            onClick={() => setShowFlowPicker(!showFlowPicker)}
            title="Traffic Flow Simulator"
          >
            <Play className="w-4 h-4" />
          </DockBtn>
          {showFlowPicker && (
            <div className="absolute bottom-11 left-1/2 -translate-x-1/2 w-40 py-1 rounded-lg bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl">
              {([
                ['off', 'Off'],
                ['all', 'All Planes'],
                ['user', 'User / Data Path'],
                ['control', 'Control & SBA'],
                ['ims', 'IMS Voice (SIP)'],
                ['oran', 'O-RAN E2/A1/FH'],
                ['ai', 'AI-RAN / 6G'],
                ['sync', 'PTP Sync Chain'],
              ] as Array<[FlowFilter, string]>).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => { onSetFlowFilter(k); setShowFlowPicker(false); }}
                  className={`w-full px-3 py-1 text-left text-[11px] hover:bg-slate-100 dark:hover:bg-[#1f2d45] ${flowFilter === k ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-700 dark:text-slate-200'}`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => onSetVisualStyle(visualStyle === '2d' ? '2.5d' : '2d')}
          className="px-2 py-1 rounded-md text-[11px] font-mono-tab font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
          title="Toggle 2D Flat / 2.5D Isometric"
        >
          {visualStyle === '2d' ? '2D' : '2.5D'}
        </button>
        <div className="w-px h-5 bg-slate-200 dark:bg-[#24334b] mx-1" />
        <DockBtn onClick={() => setViewport((v) => ({ ...v, zoom: Math.max(0.2, v.zoom * 0.85) }))} title="Zoom Out"><ZoomOut className="w-4 h-4" /></DockBtn>
        <span className="px-1.5 text-[11px] font-mono-tab text-slate-600 dark:text-slate-300 min-w-[40px] text-center">
          {Math.round(viewport.zoom * 100)}%
        </span>
        <DockBtn onClick={() => setViewport((v) => ({ ...v, zoom: Math.min(2.8, v.zoom * 1.15) }))} title="Zoom In"><ZoomIn className="w-4 h-4" /></DockBtn>
        <DockBtn onClick={fitView} title="Fit Diagram to View"><Maximize2 className="w-3.5 h-3.5" /></DockBtn>
      </div>

      {/* Bottom-Left Plane Legend & CAD Title Block */}
      {showTitleBlock && (
        <div
          data-ui-overlay="true"
          className="hidden lg:flex absolute bottom-9 left-3 z-20 flex-col gap-1 px-2.5 py-2 rounded-lg bg-white/90 dark:bg-[#111927]/90 border border-slate-200 dark:border-[#24334b] text-[10px]"
        >
          <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-sky-500" />
            {metadata.customer} · Rev {metadata.revision}
          </div>
          <div translate="no" className="text-slate-600 dark:text-slate-300 truncate max-w-[240px]">{[metadata.projectCode, metadata.confidentiality].filter(Boolean).join(' · ')}</div>
          <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 max-w-[240px]">
            {(['Control', 'User', 'SBA', 'IMS', 'AI-Plane', 'Sync', 'Optical'] as const).map((p) => (
              <span key={p} className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <span className="inline-block w-2.5 h-0.5" style={{ backgroundColor: PLANE_STYLES[p].color }} />
                {p}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Bottom-Right Minimap */}
      {showMinimap && effectiveView.nodes.length > 0 && (
        <div
          data-ui-overlay="true"
          className="no-print hidden lg:block absolute bottom-9 right-3 w-40 h-24 rounded-lg bg-white/90 dark:bg-[#111927]/90 border border-slate-200 dark:border-[#24334b] overflow-hidden shadow-sm z-20 p-1"
          title="Topology Minimap"
        >
          <svg viewBox={`${mm.minX} ${mm.minY} ${mm.w} ${mm.h}`} className="w-full h-full">
            {effectiveView.containers.map((c) => (
              <rect key={c.id} x={c.x} y={c.y} width={c.width} height={c.height} fill={`${c.color}22`} stroke={c.color} strokeWidth={8} />
            ))}
            {effectiveView.links.map((l) => {
              const s = effectiveView.nodes.find((n) => n.id === l.sourceId);
              const d = effectiveView.nodes.find((n) => n.id === l.targetId);
              if (!s || !d) return null;
              return <line key={l.id} x1={s.x + 56} y1={s.y + 43} x2={d.x + 56} y2={d.y + 43} stroke={PLANE_STYLES[l.plane]?.color ?? '#38bdf8'} strokeWidth={6} />;
            })}
            {effectiveView.nodes.map((n) => (
              <rect key={n.id} x={n.x} y={n.y} width={n.width} height={n.height} rx={12} fill={ELEMENT_MAP[n.type]?.accentColor ?? '#38bdf8'} />
            ))}
          </svg>
        </div>
      )}

      {/* Non-intrusive 1-Line Beginner Tip Bar */}
      {!tipDismissed && (
        <div
          data-ui-overlay="true"
          className="no-print hidden md:flex absolute bottom-0 inset-x-0 h-7 px-3 items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 bg-white/80 dark:bg-[#0b111c]/85 border-t border-slate-200/80 dark:border-[#24334b]/80"
        >
          <span className="flex items-center gap-1.5 truncate">
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            Drag a box to select · Drag a line or its label to move it · Hold Space and drag to pan · Hover a node &amp; drag (+) to connect · Click (+) for Smart Next-Hop · Double-click labels to rename · Double-click Core DC for LLD
          </span>
          <button onClick={() => setTipDismissed(true)} className="ml-2 hover:text-slate-800 dark:hover:text-slate-200 shrink-0">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};

const DockBtn: React.FC<{
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ active, onClick, title, children }) => (
  <button
    onClick={onClick}
    title={title}
    className={`p-1.5 rounded-lg transition-colors ${
      active
        ? 'bg-sky-600 text-white'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'
    }`}
  >
    {children}
  </button>
);

const MiniBtn: React.FC<{
  label: string;
  title: string;
  onClick: () => void;
  accent?: boolean;
}> = ({ label, title, onClick, accent }) => (
  <button
    onClick={onClick}
    title={title}
    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
      accent
        ? 'text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 font-semibold'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'
    }`}
  >
    {label}
  </button>
);

const MiniIconBtn: React.FC<{
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ title, onClick, danger, children }) => (
  <button
    onClick={onClick}
    title={title}
    className={`p-1 rounded transition-colors ${
      danger
        ? 'text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'
    }`}
  >
    {children}
  </button>
);
