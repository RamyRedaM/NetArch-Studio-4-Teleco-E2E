import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchitectureTemplate,
  CanvasGraph,
  ConditionalFormatting,
  ElementDefinition,
  FlowFilter,
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  PortSide,
  ProjectState,
  ScratchpadItem,
  SelectionState,
  ToolMode,
  TraceUnderlay,
  VersionMilestone,
} from './types/network';
import { createTemplates } from './data/templates';
import { ELEMENT_MAP } from './data/library';
import { inferInterface } from './data/interfaces';
import { validateGraph, applyValidationFix } from './engine/validator';
import {
  autoLayoutByDomain,
  runAutoIpam,
  runAutoVlanVrf,
  runGeoHaDuplicate,
} from './engine/workflows';
import {
  copyPngToClipboard,
  exportCsv,
  exportJson,
  exportMarkdownLld,
  exportPdf,
  exportPptx,
  exportRaster,
  exportStandaloneHtml,
  exportSvg,
  exportXml,
} from './io/exporters';
import type { ProjectRestore } from './io/importers';
import { TopBar } from './components/TopBar';
import { LibraryDock } from './components/LibraryDock';
import { CanvasViewport } from './components/CanvasViewport';
import { InspectorDrawer } from './components/InspectorDrawer';
import { BottomTray, TrayTab } from './components/BottomTray';
import {
  CommandPalette,
  ExportModal,
  ImportModal,
  ShortcutsModal,
  TemplatesModal,
} from './components/Modals';

const STORAGE_KEY = 'netarch-studio-pro-v1';
const FAV_KEY = 'netarch-studio-favs';
const SCRATCH_KEY = 'netarch-studio-scratchpad';

function createInitialState(): ProjectState {
  const templates = createTemplates();
  const sa5g = templates.find((t) => t.id === 'tpl-5g-sa') ?? templates[0];
  return {
    metadata: {
      title: '5G SA Regional Architecture',
      subtitle: 'HLD / LLD Reference Blueprint',
      projectCode: 'NA-5G-001',
      customer: 'Global Telco Operator',
      author: 'Principal Architect',
      revision: '1.0',
      date: new Date().toISOString().slice(0, 10),
      confidentiality: 'Internal',
    },
    viewMode: 'HLD',
    perspective: 'logical',
    visualStyle: '2d',
    theme: 'dark',
    gridSize: 20,
    snapToGrid: true,
    showTitleBlock: true,
    showMinimap: true,
    activeCanvasId: 'root',
    breadcrumbStack: [{ id: 'root', label: sa5g.graph.name }],
    rootGraph: sa5g.graph,
    subCanvases: sa5g.subCanvases ?? {},
    traceUnderlay: {
      visible: true,
      locked: false,
      imageDataUrl: null,
      fileName: '',
      x: 40,
      y: 40,
      width: 960,
      height: 540,
      opacity: 0.35,
      rotation: 0,
      contrast: 100,
    },
    conditionalFormatting: {
      highlightSpof: false,
      highlightMtu: true,
      highlightLifecycle: true,
      highlightUtilization: false,
    },
    milestones: [],
  };
}

function loadSavedState(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectState;
      if (parsed.rootGraph && Array.isArray(parsed.rootGraph.nodes)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return createInitialState();
}

export default function App() {
  const templates = useMemo(() => createTemplates(), []);
  const [state, setState] = useState<ProjectState>(() => loadSavedState());
  const [history, setHistory] = useState<{ past: CanvasGraph[]; future: CanvasGraph[] }>({
    past: [],
    future: [],
  });

  const [libraryOpen, setLibraryOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [trayTab, setTrayTab] = useState<TrayTab>('validation');
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [flowFilter, setFlowFilter] = useState<FlowFilter>('off');
  const [isolatedNodeId, setIsolatedNodeId] = useState<string | null>(null);
  const [draggingEl, setDraggingEl] = useState<ElementDefinition | null>(null);
  const [selection, setSelection] = useState<SelectionState>({
    nodeIds: [],
    linkIds: [],
    containerId: null,
    annotationId: null,
  });

  const [modal, setModal] = useState<
    null | 'templates' | 'import' | 'export' | 'palette' | 'shortcuts'
  >(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [diffOverlay, setDiffOverlay] = useState<{
    addedIds: Set<string>;
    modifiedIds: Set<string>;
    removedNodes: NetworkNode[];
  } | null>(null);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FAV_KEY) ?? '["gnb","amf","smf","upf-psa","o-ru","o-du","pe-router","ptp-gm"]');
    } catch {
      return ['gnb', 'amf', 'smf', 'upf-psa'];
    }
  });
  const [scratchpad, setScratchpad] = useState<ScratchpadItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(SCRATCH_KEY) ?? '[]');
    } catch {
      return [];
    }
  });

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // Persist locally (100% offline auto-save)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error when huge trace image is present
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(SCRATCH_KEY, JSON.stringify(scratchpad));
    } catch {
      // ignore
    }
  }, [scratchpad]);

  const activeGraph: CanvasGraph = useMemo(() => {
    if (state.activeCanvasId === 'root') return state.rootGraph;
    return state.subCanvases[state.activeCanvasId] ?? state.rootGraph;
  }, [state.activeCanvasId, state.rootGraph, state.subCanvases]);

  const commitGraph = useCallback(
    (updater: (g: CanvasGraph) => CanvasGraph, pushUndo = true) => {
      setState((prev) => {
        const cur = prev.activeCanvasId === 'root' ? prev.rootGraph : prev.subCanvases[prev.activeCanvasId] ?? prev.rootGraph;
        const next = updater(cur);
        if (pushUndo) {
          setHistory((h) => ({
            past: [...h.past.slice(-49), cur],
            future: [],
          }));
        }
        if (prev.activeCanvasId === 'root') {
          return { ...prev, rootGraph: next };
        }
        return {
          ...prev,
          subCanvases: { ...prev.subCanvases, [prev.activeCanvasId]: next },
        };
      });
    },
    []
  );

  const findings = useMemo(() => validateGraph(activeGraph), [activeGraph]);
  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  const selectedNode =
    selection.nodeIds.length === 1
      ? activeGraph.nodes.find((n) => n.id === selection.nodeIds[0]) ?? null
      : null;
  const selectedLink =
    selection.linkIds.length === 1
      ? activeGraph.links.find((l) => l.id === selection.linkIds[0]) ?? null
      : null;
  const selectedContainer = selection.containerId
    ? activeGraph.containers.find((c) => c.id === selection.containerId) ?? null
    : null;

  const makeNextName = useCallback(
    (shortCode: string) => {
      const existing = new Set(activeGraph.nodes.map((n) => n.name.toLowerCase()));
      let i = 1;
      while (existing.has(`${shortCode}-${String(i).padStart(2, '0')}`.toLowerCase())) i++;
      return `${shortCode}-${String(i).padStart(2, '0')}`;
    },
    [activeGraph.nodes]
  );

  const addElementAt = useCallback(
    (elId: string, x: number, y: number, zoneId?: string): string | null => {
      const def = ELEMENT_MAP[elId];
      if (!def) return null;
      if (def.isContainer) {
        const cid = `z-${Date.now()}`;
        commitGraph((g) => ({
          ...g,
          containers: [
            ...g.containers,
            {
              id: cid,
              label: def.label,
              containerType: def.label,
              x,
              y,
              width: 280,
              height: 220,
              color: def.accentColor,
              metadata: {},
            },
          ],
        }));
        setSelection({ nodeIds: [], linkIds: [], containerId: cid, annotationId: null });
        return cid;
      }
      const nid = `n-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const idx = activeGraph.nodes.length + 10;
      const newNode: NetworkNode = {
        id: nid,
        type: def.id,
        category: def.category,
        name: makeNextName(def.shortCode),
        vendor: 'Vendor-Neutral',
        model: def.shortCode,
        deployment: def.defaultDeployment,
        cloudPlatform: def.defaultDeployment === 'CNF' ? 'Kubernetes Telco CaaS' : 'Hardware Chassis',
        standardRef: def.standardRef,
        x,
        y,
        width: 112,
        height: 86,
        zoneId,
        status: 'New',
        ipConfig: {
          mgmtIp: `10.10.0.${(idx % 240) + 1}/24`,
          mgmtIpv6: `fd00:10::${(idx % 240) + 1}/64`,
          loopbackIp: `10.255.0.${(idx % 240) + 1}/32`,
          signalingIp: `10.20.1.${(idx % 240) + 1}/24`,
          userPlaneIp: '',
          asn: '64512',
          vrf: def.defaultPlane === 'SBA' ? 'VRF_5GC_SBA' : def.defaultPlane === 'IMS' ? 'VRF_IMS_VOICE' : 'VRF_RAN_UP',
          vlans: def.defaultPlane === 'SBA' ? '210' : '110',
          sliceSnssai: 'SST=1/SD=000001',
        },
        specs: {
          capacity: def.defaultSpecs?.capacity ?? '100 Gbps',
          subscribers: '500k',
          redundancy: def.defaultSpecs?.redundancy ?? '1+1',
          vcpu: def.defaultSpecs?.vcpu ?? (def.defaultDeployment === 'CNF' ? 16 : 0),
          ramGb: def.defaultSpecs?.ramGb ?? (def.defaultDeployment === 'CNF' ? 64 : 0),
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
          rackRu: ((idx * 2) % 34) + 2,
          rackHeightU: def.defaultSpecs?.rackHeightU ?? 2,
          unitCostUsd: def.defaultSpecs?.unitCostUsd ?? 15000,
        },
        notes: '',
        customFields: [],
      };
      commitGraph((g) => ({ ...g, nodes: [...g.nodes, newNode] }));
      setSelection({ nodeIds: [nid], linkIds: [], containerId: null, annotationId: null });
      return nid;
    },
    [activeGraph.nodes.length, commitGraph, makeNextName]
  );

  const createLink = useCallback(
    (srcId: string, srcPort: PortSide, dstId: string, dstPort: PortSide) => {
      if (srcId === dstId) return;
      const src = activeGraph.nodes.find((n) => n.id === srcId);
      const dst = activeGraph.nodes.find((n) => n.id === dstId);
      if (!src || !dst) return;
      const preset = inferInterface(src, dst);
      const lid = `l-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const link: NetworkLink = {
        id: lid,
        sourceId: srcId,
        sourcePort: srcPort,
        targetId: dstId,
        targetPort: dstPort,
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
        srcIp: '172.16.10.0/31',
        dstPortName: 'et-0/0/2',
        dstIp: '172.16.10.1/31',
        vlanId: '100',
        vrf: dst.ipConfig.vrf,
        routing: 'orthogonal',
        arrow: 'both',
        dashed: preset.dashed,
        notes: '',
      };
      commitGraph((g) => ({ ...g, links: [...g.links, link] }));
      setSelection({ nodeIds: [], linkIds: [lid], containerId: null, annotationId: null });
      notify(`Connected ${src.name} → ${dst.name} (${preset.name} · ${preset.protocol})`);
    },
    [activeGraph.nodes, commitGraph, notify]
  );

  const handleSpawnNextHop = useCallback(
    (srcNode: NetworkNode, elementId: string, side: PortSide) => {
      const dx = side === 'E' ? 200 : side === 'W' ? -200 : 0;
      const dy = side === 'S' ? 140 : side === 'N' ? -140 : 0;
      const opp: PortSide = side === 'E' ? 'W' : side === 'W' ? 'E' : side === 'S' ? 'N' : 'S';
      const def = ELEMENT_MAP[elementId];
      if (!def) return;
      const nid = `n-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const idx = activeGraph.nodes.length + 20;
      const newNode: NetworkNode = {
        id: nid,
        type: def.id,
        category: def.category,
        name: makeNextName(def.shortCode),
        vendor: 'Vendor-Neutral',
        model: def.shortCode,
        deployment: def.defaultDeployment,
        cloudPlatform: def.defaultDeployment === 'CNF' ? 'Kubernetes Telco CaaS' : 'Hardware Chassis',
        standardRef: def.standardRef,
        x: srcNode.x + dx,
        y: srcNode.y + dy,
        width: 112,
        height: 86,
        zoneId: srcNode.zoneId,
        status: 'New',
        ipConfig: {
          mgmtIp: `10.10.0.${(idx % 240) + 1}/24`,
          mgmtIpv6: `fd00:10::${(idx % 240) + 1}/64`,
          loopbackIp: `10.255.0.${(idx % 240) + 1}/32`,
          signalingIp: `10.20.1.${(idx % 240) + 1}/24`,
          userPlaneIp: '',
          asn: '64512',
          vrf: srcNode.ipConfig.vrf,
          vlans: srcNode.ipConfig.vlans,
          sliceSnssai: srcNode.ipConfig.sliceSnssai,
        },
        specs: {
          capacity: def.defaultSpecs?.capacity ?? '100 Gbps',
          subscribers: '500k',
          redundancy: def.defaultSpecs?.redundancy ?? '1+1',
          vcpu: def.defaultSpecs?.vcpu ?? 16,
          ramGb: def.defaultSpecs?.ramGb ?? 64,
          storageTb: 4,
          gpuSpec: def.defaultSpecs?.gpuSpec ?? '',
          l1Accel: def.defaultSpecs?.l1Accel ?? '',
          rtKernel: def.defaultSpecs?.rtKernel ?? false,
          sriovDpdk: def.defaultSpecs?.sriovDpdk ?? false,
          ptpSyncClass: 'G.8275.1',
          nic: '2x 100G',
          swVersion: 'Rel-18.2',
          site: srcNode.specs.site,
          dc: srcNode.specs.dc,
          rackId: 'RACK-01',
          rackRu: 6,
          rackHeightU: 2,
          unitCostUsd: def.defaultSpecs?.unitCostUsd ?? 15000,
        },
        notes: '',
        customFields: [],
      };
      const preset = inferInterface(srcNode, newNode);
      const link: NetworkLink = {
        id: `l-${Date.now()}-nh`,
        sourceId: srcNode.id,
        sourcePort: side,
        targetId: nid,
        targetPort: opp,
        interfaceName: preset.name,
        plane: preset.plane,
        protocol: preset.protocol,
        capacity: preset.defaultCapacity,
        utilizationPct: 30,
        media: 'SMF-28',
        latencyMs: preset.defaultLatencyMs,
        opticalBudgetDb: 10,
        distanceKm: 4,
        mtu: preset.defaultMtu,
        qos: preset.qos,
        mefServiceType: 'E-Line',
        mefCirMbps: 10000,
        mefEirMbps: 10000,
        redundancy: '1+1',
        srcPortName: 'et-0/0/1',
        srcIp: '172.16.20.0/31',
        dstPortName: 'et-0/0/2',
        dstIp: '172.16.20.1/31',
        vlanId: '100',
        vrf: newNode.ipConfig.vrf,
        routing: 'orthogonal',
        arrow: 'both',
        dashed: preset.dashed,
        notes: '',
      };
      commitGraph((g) => ({ ...g, nodes: [...g.nodes, newNode], links: [...g.links, link] }));
      setSelection({ nodeIds: [nid], linkIds: [], containerId: null, annotationId: null });
      notify(`Spawned ${newNode.name} via ${preset.name}`);
    },
    [activeGraph.nodes.length, commitGraph, makeNextName, notify]
  );

  const handleDeleteSelection = useCallback(() => {
    if (selection.nodeIds.length === 0 && selection.linkIds.length === 0 && !selection.containerId && !selection.annotationId) return;
    commitGraph((g) => {
      const delNodes = new Set(selection.nodeIds);
      const delLinks = new Set(selection.linkIds);
      return {
        ...g,
        nodes: g.nodes.filter((n) => !delNodes.has(n.id)),
        links: g.links.filter(
          (l) => !delLinks.has(l.id) && !delNodes.has(l.sourceId) && !delNodes.has(l.targetId)
        ),
        containers: selection.containerId ? g.containers.filter((c) => c.id !== selection.containerId) : g.containers,
        annotations: selection.annotationId ? g.annotations.filter((a) => a.id !== selection.annotationId) : g.annotations,
      };
    });
    setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
  }, [commitGraph, selection]);

  const handleDuplicateSelection = useCallback(() => {
    if (selection.nodeIds.length === 0) return;
    const clones: NetworkNode[] = [];
    const ts = Date.now();
    selection.nodeIds.forEach((id, i) => {
      const src = activeGraph.nodes.find((n) => n.id === id);
      if (!src) return;
      clones.push({
        ...src,
        id: `n-dup-${ts}-${i}`,
        name: `${src.name}-COPY`,
        x: src.x + 40,
        y: src.y + 40,
      });
    });
    if (clones.length > 0) {
      commitGraph((g) => ({ ...g, nodes: [...g.nodes, ...clones] }));
      setSelection({ nodeIds: clones.map((c) => c.id), linkIds: [], containerId: null, annotationId: null });
    }
  }, [activeGraph.nodes, commitGraph, selection.nodeIds]);

  const handleExport = useCallback(
    async (fmt: 'pdf' | 'pptx' | 'json' | 'xml' | 'drawio' | 'png' | 'png4x' | 'jpeg' | 'svg' | 'csv' | 'md' | 'html' | 'clipboard') => {
      try {
        if (fmt === 'json') exportJson(state);
        else if (fmt === 'xml') exportXml(activeGraph, state, 'netarch');
        else if (fmt === 'drawio') exportXml(activeGraph, state, 'drawio');
        else if (fmt === 'svg') exportSvg(activeGraph, state);
        else if (fmt === 'csv') exportCsv(activeGraph, state);
        else if (fmt === 'md') exportMarkdownLld(activeGraph, state, findings);
        else if (fmt === 'html') exportStandaloneHtml(activeGraph, state, findings);
        else if (fmt === 'png') await exportRaster(activeGraph, state, 'png', 2);
        else if (fmt === 'png4x') await exportRaster(activeGraph, state, 'png', 4);
        else if (fmt === 'jpeg') await exportRaster(activeGraph, state, 'jpeg', 2);
        else if (fmt === 'pdf') await exportPdf(activeGraph, state, findings);
        else if (fmt === 'pptx') await exportPptx(activeGraph, state, findings);
        else if (fmt === 'clipboard') {
          await copyPngToClipboard(activeGraph, state);
          notify('Copied 2× PNG diagram to clipboard!');
          return;
        }
        notify(`Exported ${fmt.toUpperCase()} successfully.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : `Export failed (${fmt}).`);
      }
    },
    [activeGraph, findings, notify, state]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal('palette');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleExport('clipboard');
        return;
      }
      if (inInput) return;
      if (e.key === '/') {
        e.preventDefault();
        setModal('palette');
      } else if (e.key === '?') {
        setModal('shortcuts');
      } else if (e.key === '[') {
        setLibraryOpen((o) => !o);
      } else if (e.key === ']') {
        setInspectorOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'v') {
        setToolMode('select');
      } else if (e.key.toLowerCase() === 'h') {
        setToolMode('pan');
      } else if (e.key.toLowerCase() === 'l') {
        setToolMode('connect');
      } else if (e.key.toLowerCase() === 'z' && !(e.ctrlKey || e.metaKey)) {
        setToolMode('zone');
      } else if (e.key.toLowerCase() === 't') {
        setToolMode('note');
      } else if (e.key.toLowerCase() === 'u' && state.traceUnderlay.imageDataUrl) {
        setState((s) => ({ ...s, traceUnderlay: { ...s.traceUnderlay, visible: !s.traceUnderlay.visible } }));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setHistory((h) => {
          if (h.past.length === 0) return h;
          const prevG = h.past[h.past.length - 1];
          setState((s) =>
            s.activeCanvasId === 'root'
              ? { ...s, rootGraph: prevG }
              : { ...s, subCanvases: { ...s.subCanvases, [s.activeCanvasId]: prevG } }
          );
          return { past: h.past.slice(0, -1), future: [activeGraph, ...h.future.slice(0, 30)] };
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        setHistory((h) => {
          if (h.future.length === 0) return h;
          const nextG = h.future[0];
          setState((s) =>
            s.activeCanvasId === 'root'
              ? { ...s, rootGraph: nextG }
              : { ...s, subCanvases: { ...s.subCanvases, [s.activeCanvasId]: nextG } }
          );
          return { past: [...h.past, activeGraph], future: h.future.slice(1) };
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelection();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelection();
      } else if (e.key === 'Escape') {
        setModal(null);
        setIsolatedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGraph, handleDeleteSelection, handleDuplicateSelection, handleExport, state.traceUnderlay.imageDataUrl]);

  const handleLoadTemplate = (tpl: ArchitectureTemplate, mode: 'replace' | 'merge') => {
    setDiffOverlay(null);
    if (mode === 'replace') {
      setState((prev) => ({
        ...prev,
        metadata: { ...prev.metadata, title: tpl.name },
        activeCanvasId: 'root',
        breadcrumbStack: [{ id: 'root', label: tpl.graph.name }],
        rootGraph: tpl.graph,
        subCanvases: tpl.subCanvases ?? {},
      }));
      setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
      notify(`Loaded template: ${tpl.name}`);
    } else {
      const offsetX = activeGraph.nodes.reduce((m, n) => Math.max(m, n.x + n.width), 0) + 120;
      const suffix = `-m${Date.now()}`;
      commitGraph((g) => ({
        ...g,
        containers: [...g.containers, ...tpl.graph.containers.map((c) => ({ ...c, id: c.id + suffix, x: c.x + offsetX }))],
        nodes: [...g.nodes, ...tpl.graph.nodes.map((n) => ({ ...n, id: n.id + suffix, x: n.x + offsetX, zoneId: n.zoneId ? n.zoneId + suffix : undefined }))],
        links: [...g.links, ...tpl.graph.links.map((l) => ({ ...l, id: l.id + suffix, sourceId: l.sourceId + suffix, targetId: l.targetId + suffix }))],
      }));
      notify(`Merged template: ${tpl.name}`);
    }
  };

  /** Replaces the main canvas, whichever canvas is open now, and keeps the change undoable. */
  const replaceRoot = (graph: CanvasGraph, patch: (prev: ProjectState) => Partial<ProjectState>) => {
    setDiffOverlay(null);
    setHistory((h) => ({
      past: state.activeCanvasId === 'root' ? [...h.past.slice(-49), state.rootGraph] : [state.rootGraph],
      future: [],
    }));
    setState((prev) => ({
      ...prev,
      rootGraph: { ...graph, id: 'root' },
      activeCanvasId: 'root',
      breadcrumbStack: [{ id: 'root', label: graph.name }],
      ...patch(prev),
    }));
    setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
  };

  const handleImportGraph = (g: CanvasGraph, mode: 'replace' | 'merge', msg: string, project?: ProjectRestore) => {
    if (mode === 'replace') {
      const { metadata, traceUnderlay, conditionalFormatting, ...rest } = project ?? {};
      replaceRoot(g, (prev) => ({
        subCanvases: {}, // drill-downs of the replaced design
        ...rest,
        metadata: { ...prev.metadata, title: g.name, ...metadata },
        traceUnderlay: { ...prev.traceUnderlay, ...traceUnderlay },
        conditionalFormatting: { ...prev.conditionalFormatting, ...conditionalFormatting },
      }));
    } else {
      const right = Math.max(0, ...activeGraph.nodes.map((n) => n.x + n.width), ...activeGraph.containers.map((c) => c.x + c.width));
      const left = Math.min(...g.nodes.map((n) => n.x), ...g.containers.map((c) => c.x));
      const dx = right + 100 - (Number.isFinite(left) ? left : 0);
      const suf = `-i${Date.now()}`;
      commitGraph((cur) => ({
        ...cur,
        nodes: [...cur.nodes, ...g.nodes.map((n) => ({ ...n, id: n.id + suf, x: n.x + dx, zoneId: n.zoneId ? n.zoneId + suf : undefined, drillDownCanvasId: undefined }))],
        links: [...cur.links, ...g.links.map((l) => ({ ...l, id: l.id + suf, sourceId: l.sourceId + suf, targetId: l.targetId + suf }))],
        containers: [...cur.containers, ...g.containers.map((c) => ({ ...c, id: c.id + suf, x: c.x + dx, drillDownCanvasId: undefined }))],
        annotations: [...cur.annotations, ...g.annotations.map((a) => ({ ...a, id: a.id + suf, x: a.x + dx }))],
      }));
    }
    notify(msg);
  };

  const handleSaveMilestone = (name: string) => {
    const m: VersionMilestone = {
      id: `ms-${Date.now()}`,
      name,
      timestamp: new Date().toLocaleString(),
      author: state.metadata.author,
      summary: `${activeGraph.nodes.length} nodes / ${activeGraph.links.length} links`,
      graph: JSON.parse(JSON.stringify(activeGraph)),
    };
    setState((prev) => ({ ...prev, milestones: [m, ...prev.milestones] }));
    notify(`Saved milestone "${name}"`);
  };

  const handleCompareMilestone = (m: VersionMilestone) => {
    const baseById = new Map(m.graph.nodes.map((n) => [n.id, n]));
    const curIds = new Set(activeGraph.nodes.map((n) => n.id));
    const addedIds = new Set<string>();
    const modifiedIds = new Set<string>();
    activeGraph.nodes.forEach((n) => {
      const prev = baseById.get(n.id);
      if (!prev) addedIds.add(n.id);
      else if (prev.name !== n.name || prev.ipConfig.mgmtIp !== n.ipConfig.mgmtIp || prev.specs.redundancy !== n.specs.redundancy || prev.deployment !== n.deployment) {
        modifiedIds.add(n.id);
      }
    });
    const removedNodes = m.graph.nodes.filter((n) => !curIds.has(n.id));
    setDiffOverlay({ addedIds, modifiedIds, removedNodes });
    notify(`Diff vs "${m.name}": +${addedIds.size} added, ~${modifiedIds.size} modified, −${removedNodes.length} removed`);
  };

  const handleApplyFix = (fixType: string) => {
    commitGraph((g) => applyValidationFix(g, fixType, runAutoIpam));
    notify('Applied standards auto-fix.');
  };

  const handleFixAll = () => {
    commitGraph((g) => {
      let cur = g;
      const fixable = validateGraph(cur).filter((f) => f.fixType);
      const seen = new Set<string>();
      for (const f of fixable) {
        if (!f.fixType || seen.has(f.fixType)) continue;
        seen.add(f.fixType);
        cur = applyValidationFix(cur, f.fixType, runAutoIpam);
      }
      return cur;
    });
    notify('Applied all safe 10-SDO auto-fixes.');
  };

  const handleDrillDown = (container: NetworkContainer) => {
    if (!container.drillDownCanvasId) return;
    const targetId = container.drillDownCanvasId;
    const targetGraph = state.subCanvases[targetId];
    if (!targetGraph) return;
    setState((prev) => ({
      ...prev,
      activeCanvasId: targetId,
      breadcrumbStack: [...prev.breadcrumbStack, { id: targetId, label: targetGraph.name }],
    }));
    setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
  };

  const handleNavigateBreadcrumb = (idx: number) => {
    const stack = state.breadcrumbStack.slice(0, idx + 1);
    const dest = stack[stack.length - 1];
    setState((prev) => ({
      ...prev,
      activeCanvasId: dest.id,
      breadcrumbStack: stack,
    }));
    setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar
        metadata={state.metadata}
        viewMode={state.viewMode}
        theme={state.theme}
        errorCount={errorCount}
        warningCount={warningCount}
        conditionalFormatting={state.conditionalFormatting}
        onUpdateMetadata={(patch) =>
          setState((s) => ({ ...s, metadata: { ...s.metadata, ...patch } }))
        }
        onSetViewMode={(m) => setState((s) => ({ ...s, viewMode: m }))}
        onToggleTheme={() =>
          setState((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
        }
        onOpenTemplates={() => setModal('templates')}
        onOpenImport={() => setModal('import')}
        onOpenExport={() => setModal('export')}
        onToggleValidation={() => {
          setTrayTab('validation');
          setTrayOpen(true);
        }}
        onAutoIpam={() => {
          commitGraph(runAutoIpam);
          notify('Assigned conflict-free Auto-IPAM IPv4/IPv6 & /31 link addresses.');
        }}
        onAutoVlanVrf={() => {
          commitGraph(runAutoVlanVrf);
          notify('Provisioned standard telecom VRFs & 802.1Q VLAN blocks.');
        }}
        onGeoHa={() => {
          commitGraph((g) => runGeoHaDuplicate(g, selection.nodeIds));
          notify('Cloned Geo-HA 1+1 redundant pair(s).');
        }}
        onAutoLayout={() => {
          commitGraph(autoLayoutByDomain);
          notify('Arranged architecture across 6 E2E telecom columns.');
        }}
        onSaveMilestone={() => handleSaveMilestone(`v${state.metadata.revision} Snapshot`)}
        onToggleCondFormat={(k: keyof ConditionalFormatting) =>
          setState((s) => ({
            ...s,
            conditionalFormatting: {
              ...s.conditionalFormatting,
              [k]: !s.conditionalFormatting[k],
            },
          }))
        }
        onQuickExport={handleExport}
      />

      {/* Middle 3-Pane Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LibraryDock
          open={libraryOpen}
          onToggleOpen={() => setLibraryOpen((o) => !o)}
          theme={state.theme}
          visualStyle={state.visualStyle}
          favorites={favorites}
          onToggleFavorite={(id) =>
            setFavorites((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          scratchpad={scratchpad}
          onRemoveScratchpad={(id) =>
            setScratchpad((prev) => prev.filter((x) => x.id !== id))
          }
          onInsertElement={(el) => {
            addElementAt(el.id, 180 + (activeGraph.nodes.length % 5) * 40, 160 + (activeGraph.nodes.length % 4) * 35);
            notify(`Inserted ${el.label}`);
          }}
          onInsertScratchpad={(sp) => {
            const nid = `sp-n-${Date.now()}`;
            const node: NetworkNode = {
              ...sp.templateNode,
              id: nid,
              x: 200,
              y: 180,
            };
            commitGraph((g) => ({ ...g, nodes: [...g.nodes, node] }));
            setSelection({ nodeIds: [nid], linkIds: [], containerId: null, annotationId: null });
          }}
          onStartDragElement={(el) => setDraggingEl(el)}
        />

        <CanvasViewport
          graph={activeGraph}
          metadata={state.metadata}
          viewMode={state.viewMode}
          perspective={state.perspective}
          visualStyle={state.visualStyle}
          theme={state.theme}
          toolMode={toolMode}
          gridSize={state.gridSize}
          snapToGrid={state.snapToGrid}
          showTitleBlock={state.showTitleBlock}
          showMinimap={state.showMinimap}
          breadcrumbStack={state.breadcrumbStack}
          selection={selection}
          flowFilter={flowFilter}
          traceUnderlay={state.traceUnderlay}
          conditionalFormatting={state.conditionalFormatting}
          findings={findings}
          isolatedNodeId={isolatedNodeId}
          draggingElementDef={draggingEl}
          diffOverlay={diffOverlay}
          onSetPerspective={(p) => setState((s) => ({ ...s, perspective: p }))}
          onSetToolMode={setToolMode}
          onSetVisualStyle={(v) => setState((s) => ({ ...s, visualStyle: v }))}
          onSetFlowFilter={setFlowFilter}
          onSelect={(sel) => {
            setSelection(sel);
            if (sel.nodeIds.length === 0 && sel.linkIds.length === 0 && !sel.containerId) {
              setInspectorOpen(false);
            }
          }}
          onMoveNodes={(updates) => {
            const byId = new Map(updates.map((u) => [u.id, u]));
            commitGraph(
              (g) => ({
                ...g,
                nodes: g.nodes.map((n) => {
                  const u = byId.get(n.id);
                  return u ? { ...n, x: u.x, y: u.y, zoneId: u.zoneId } : n;
                }),
              }),
              false
            );
          }}
          onMoveContainer={(id, x, y) => {
            commitGraph(
              (g) => ({
                ...g,
                containers: g.containers.map((c) => (c.id === id ? { ...c, x, y } : c)),
              }),
              false
            );
          }}
          onDropLibraryElement={(elId, wx, wy, zoneId) => {
            addElementAt(elId, wx, wy, zoneId);
            setDraggingEl(null);
          }}
          onCreateLink={createLink}
          onSpawnNextHop={handleSpawnNextHop}
          onRenameNode={(id, name) =>
            commitGraph((g) => ({
              ...g,
              nodes: g.nodes.map((n) => (n.id === id ? { ...n, name } : n)),
            }))
          }
          onUpdateNodeQuick={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
            }))
          }
          onUpdateLinkQuick={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              links: g.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            }))
          }
          onDeleteSelection={handleDeleteSelection}
          onDuplicateSelection={handleDuplicateSelection}
          onSaveToScratchpad={(node) => {
            const { id: _id, x: _x, y: _y, zoneId: _z, ...rest } = node;
            setScratchpad((prev) => [
              { id: `sp-${Date.now()}`, label: node.name, type: node.type, templateNode: rest },
              ...prev.slice(0, 11),
            ]);
            notify(`Saved "${node.name}" to Scratchpad.`);
          }}
          onToggleIsolate={setIsolatedNodeId}
          onOpenInspector={() => setInspectorOpen(true)}
          onDrillDown={handleDrillDown}
          onNavigateBreadcrumb={handleNavigateBreadcrumb}
          onAutoLayout={() => {
            commitGraph(autoLayoutByDomain);
            notify('Arranged by E2E Telecom Domain.');
          }}
          onUpdateTrace={(patch) =>
            setState((s) => ({ ...s, traceUnderlay: { ...s.traceUnderlay, ...patch } }))
          }
          onAddNote={(x, y) =>
            commitGraph((g) => ({
              ...g,
              annotations: [
                ...g.annotations,
                { id: `ann-${Date.now()}`, x, y, text: 'Architecture note (double-click to edit)', fontSize: 12 },
              ],
            }))
          }
          onUpdateNote={(id, text) =>
            commitGraph((g) => ({
              ...g,
              annotations: g.annotations.map((a) => (a.id === id ? { ...a, text } : a)),
            }))
          }
          onDeleteNote={(id) =>
            commitGraph((g) => ({
              ...g,
              annotations: g.annotations.filter((a) => a.id !== id),
            }))
          }
          onOpenTemplates={() => setModal('templates')}
          onOpenImport={() => setModal('import')}
          onAddZone={(x, y) => addElementAt('zone-domain', x, y)}
          onClearDiff={() => setDiffOverlay(null)}
        />

        <InspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          selectedNode={selectedNode}
          selectedLink={selectedLink}
          selectedContainer={selectedContainer}
          findings={findings}
          onUpdateNode={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
            }))
          }
          onUpdateLink={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              links: g.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            }))
          }
          onUpdateContainer={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              containers: g.containers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
            }))
          }
          onDeleteSelection={handleDeleteSelection}
          onApplyFix={handleApplyFix}
        />
      </div>

      {/* Collapsible Bottom Engineering Tray */}
      <BottomTray
        open={trayOpen}
        activeTab={trayTab}
        onToggleOpen={() => setTrayOpen((o) => !o)}
        onSelectTab={setTrayTab}
        graph={activeGraph}
        findings={findings}
        milestones={state.milestones}
        onFocusEntities={(ids) => {
          const nodeMatch = ids.filter((id) => activeGraph.nodes.some((n) => n.id === id));
          const linkMatch = ids.filter((id) => activeGraph.links.some((l) => l.id === id));
          setSelection({ nodeIds: nodeMatch, linkIds: linkMatch, containerId: null, annotationId: null });
          if (nodeMatch.length > 0 || linkMatch.length > 0) setInspectorOpen(true);
        }}
        onApplyFix={handleApplyFix}
        onFixAll={handleFixAll}
        onUpdateNode={(id, patch) =>
          commitGraph((g) => ({
            ...g,
            nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
          }))
        }
        onUpdateLink={(id, patch) =>
          commitGraph((g) => ({
            ...g,
            links: g.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
          }))
        }
        onApplyDsl={(next) => {
          commitGraph(() => next);
          notify('Applied DSL edits to canvas.');
        }}
        onSaveMilestone={handleSaveMilestone}
        onCompareMilestone={handleCompareMilestone}
        onRestoreMilestone={(m) => {
          commitGraph(() => JSON.parse(JSON.stringify(m.graph)));
          setDiffOverlay(null);
          notify(`Restored milestone "${m.name}"`);
        }}
      />

      {/* Modals */}
      {modal === 'templates' && (
        <TemplatesModal
          templates={templates}
          onClose={() => setModal(null)}
          onLoad={handleLoadTemplate}
          onStartBlank={() => {
            const blank: CanvasGraph = { id: 'root', name: 'Untitled Architecture', containers: [], nodes: [], links: [], annotations: [] };
            replaceRoot(blank, (prev) => ({
              metadata: { ...prev.metadata, title: 'Untitled Architecture' },
              breadcrumbStack: [{ id: 'root', label: 'Untitled' }],
              subCanvases: {},
            }));
          }}
        />
      )}
      {modal === 'import' && (
        <ImportModal
          currentGraph={activeGraph}
          onClose={() => setModal(null)}
          onImportGraph={handleImportGraph}
          onLoadTraceImage={(dataUrl, fileName) => {
            setState((prev) => ({
              ...prev,
              traceUnderlay: {
                ...prev.traceUnderlay,
                visible: true,
                imageDataUrl: dataUrl,
                fileName,
              },
            }));
            notify(`Loaded "${fileName}" into Trace Underlay Layer.`);
          }}
        />
      )}
      {modal === 'export' && (
        <ExportModal onClose={() => setModal(null)} onExport={handleExport} />
      )}
      {modal === 'palette' && (
        <CommandPalette
          onClose={() => setModal(null)}
          onInsertElement={(el) => addElementAt(el.id, 240, 200)}
          onAction={(a) => {
            if (a === 'hld') setState((s) => ({ ...s, viewMode: 'HLD' }));
            if (a === 'lld') setState((s) => ({ ...s, viewMode: 'LLD' }));
            if (a === 'validate') { setTrayTab('validation'); setTrayOpen(true); }
            if (a === 'ipam') commitGraph(runAutoIpam);
            if (a === 'layout') commitGraph(autoLayoutByDomain);
            if (a === 'export-pptx') handleExport('pptx');
            if (a === 'export-pdf') handleExport('pdf');
            if (a === 'export-xml') handleExport('xml');
            if (a === 'export-json') handleExport('json');
          }}
        />
      )}
      {modal === 'shortcuts' && <ShortcutsModal onClose={() => setModal(null)} />}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-12 right-5 z-50 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
