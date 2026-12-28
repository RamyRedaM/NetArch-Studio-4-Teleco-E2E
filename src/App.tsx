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
import { validateGraph, applyValidationFix } from './engine/validator';
import {
  runAutoVlanVrf,
  runGeoHaDuplicate,
} from './engine/workflows';
import {
  copyPngToClipboard,
  exportContainerlab,
  exportCsv,
  exportGnpy,
  exportJson,
  ExportFormat,
  exportMarkdownLld,
  exportNetbox,
  exportPdf,
  exportPptx,
  exportVsdx,
  exportRaster,
  exportStandaloneHtml,
  exportSvg,
  exportXml,
} from './io/exporters';
import { parseJsonProject, ProjectRestore } from './io/importers';
import { autoLayout } from './engine/layout';
import { AddressPool, runAutoIpam, usedAddresses } from './engine/ipam';
import { arrange, ArrangeMode, bulkEdit, BulkPatch, Clip, compareGraphs, copySelection, freeSpot, GraphChange, mergeGraphs, moveZone, pasteClip, removeSelection, rezone } from './engine/edit';
import { makeLink, makeNode, newId } from './engine/make';
import {
  canSaveInPlace,
  deleteProject,
  isCancel,
  lastProject,
  loadProject,
  newProjectId,
  pickProjectFile,
  pickSaveFile,
  projectJson,
  ProjectRecord,
  readMirror,
  saveProject,
  toRecord,
  writeFile,
  writeMirror,
} from './io/projectStore';
import { Failure, simulateFailure } from './engine/failure';
import { DEFAULT_CAPACITY } from './engine/capacity';
import { FailurePanel } from './components/FailurePanel';
import { WizardModal } from './components/WizardModal';
import { ProjectsModal } from './components/ProjectsModal';
import { getLang, setLang as storeLang, t } from './i18n';
import { Tour } from './components/Tour';
import { SelectionBar } from './components/SelectionBar';
import { TopBar } from './components/TopBar';
import { LibraryDock } from './components/LibraryDock';
import { CanvasViewport } from './components/CanvasViewport';
import { InspectorDrawer } from './components/InspectorDrawer';
import { freeRackUnit } from './engine/rack';
import { BottomTray, TrayTab } from './components/BottomTray';
import {
  CommandPalette,
  ExportModal,
  ImportModal,
  ShortcutsModal,
  TemplatesModal,
} from './components/Modals';

const NO_FAILURE: Failure = { nodes: [], links: [] };
const isNarrow = () => window.innerWidth < 900;
const NOTHING: SelectionState = { nodeIds: [], linkIds: [], containerId: null, annotationId: null };
const FAV_KEY = 'netarch-studio-favs';
const TOUR_KEY = 'netarch-studio-tour';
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

/** An edit of one canvas, or, when a whole design was replaced, everything that was replaced. */
type HistoryEntry = { canvasId: string; graph: CanvasGraph; project?: Snapshot };
type Snapshot = Pick<ProjectState, 'rootGraph' | 'subCanvases' | 'metadata' | 'activeCanvasId' | 'breadcrumbStack' | 'traceUnderlay' | 'milestones' | 'capacity'>;
const snapshot = (s: ProjectState): Snapshot => ({ rootGraph: s.rootGraph, subCanvases: s.subCanvases, metadata: s.metadata, activeCanvasId: s.activeCanvasId, breadcrumbStack: s.breadcrumbStack, traceUnderlay: s.traceUnderlay, milestones: s.milestones, capacity: s.capacity });
/** Opens a canvas, with the path that leads back to the main one. */
const showCanvas = (s: ProjectState, id: string): ProjectState => {
  if (s.activeCanvasId === id || !canvasOf(s, id)) return s;
  const at = s.breadcrumbStack.findIndex((b) => b.id === id);
  const root = s.breadcrumbStack[0] ?? { id: 'root', label: s.rootGraph.name };
  return { ...s, activeCanvasId: id, breadcrumbStack: at >= 0 ? s.breadcrumbStack.slice(0, at + 1) : [root, { id, label: canvasOf(s, id).name }] };
};
type SaveStatus = 'saved' | 'saving' | 'failed';

const canvasOf = (s: ProjectState, id: string) => (id === 'root' ? s.rootGraph : s.subCanvases[id]);
/** The canvas a milestone was taken from. Files from older versions only hold the canvas id inside the graph. */
const homeOf = (s: ProjectState, m: VersionMilestone) => [m.canvasId, m.graph.id].find((id) => id && canvasOf(s, id)) ?? 'root';
/** Another line style has other corners, so a dragged line starts again from its usual place. */
const patchLink = (l: NetworkLink, patch: Partial<NetworkLink>): NetworkLink => ({ ...l, ...(patch.routing && patch.routing !== l.routing ? { bendX: undefined, bendY: undefined } : {}), ...patch });
const canvasId = (s: ProjectState) => (s.subCanvases[s.activeCanvasId] ? s.activeCanvasId : 'root');
const withCanvas = (s: ProjectState, id: string, graph: CanvasGraph): ProjectState =>
  id === 'root' ? { ...s, rootGraph: graph } : { ...s, subCanvases: { ...s.subCanvases, [id]: graph } };

export default function App() {
  const templates = useMemo(() => createTemplates(), []);
  const [mirror] = useState(readMirror);
  const [state, setState] = useState<ProjectState>(() => mirror.state ?? createInitialState());
  const [projectId, setProjectId] = useState(mirror.id);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [ready, setReady] = useState(false);
  const fileHandle = useRef<FileSystemFileHandle | null>(null);
  const clipboard = useRef<{ clip: Clip; pastes: number } | null>(null);
  const [, setHistory] = useState<{ past: HistoryEntry[]; future: HistoryEntry[] }>({
    past: [],
    future: [],
  });

  const [libraryOpen, setLibraryOpen] = useState(() => !isNarrow());
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [trayTab, setTrayTab] = useState<TrayTab>('validation');
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [failure, setFailure] = useState<Failure>(NO_FAILURE);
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
    null | 'templates' | 'import' | 'export' | 'palette' | 'shortcuts' | 'projects' | 'wizard'
  >(null);
  // Each new number asks the canvas to show the whole design
  const [fitRequest, setFitRequest] = useState(() => (isNarrow() ? 1 : 0));
  const fit = useCallback(() => setFitRequest((n) => n + 1), []);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  /** The saved version that the design is being compared with. */
  const [compared, setCompared] = useState<VersionMilestone | null>(null);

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

  const [lang, setLangState] = useState(getLang);
  const toggleLang = () => {
    const next = lang === 'ar' ? 'en' : 'ar';
    storeLang(next);
    setLangState(next);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const [tour, setTour] = useState(false);
  // Offered once, on the first visit
  const [tourOffer, setTourOffer] = useState(() => {
    try {
      return !localStorage.getItem(TOUR_KEY);
    } catch {
      return false;
    }
  });
  // The offer never covers what the user is working on: it steps aside until the next visit
  useEffect(() => {
    if (!tourOffer) return;
    const aside = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest('[data-testid="tour-offer"]'))) setTourOffer(false);
    };
    window.addEventListener('pointerdown', aside, true);
    window.addEventListener('keydown', aside, true);
    return () => {
      window.removeEventListener('pointerdown', aside, true);
      window.removeEventListener('keydown', aside, true);
    };
  }, [tourOffer]);
  const answerTour = (start: boolean) => {
    try {
      localStorage.setItem(TOUR_KEY, 'seen');
    } catch {
      // it is offered again next time
    }
    setTourOffer(false);
    setTour(start);
  };

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // Auto-save on this device. The project store keeps the full copy; the mirror opens instantly.
  const latest = useRef({ projectId, state });
  latest.current = { projectId, state };
  const persist = useCallback(async () => {
    const { projectId: id, state: s } = latest.current;
    const rec = toRecord(id, s);
    const mirrored = writeMirror(id, rec.savedAt, s);
    let stored = true;
    try {
      await saveProject(rec);
    } catch {
      stored = false;
    }
    if (latest.current.state === s) setSaveStatus(mirrored || stored ? 'saved' : 'failed');
  }, []);

  // The mirror is missing or older when a project is too large for it: load the full copy
  useEffect(() => {
    let live = true;
    // Without the mirror nothing says which project was open, so continue with the latest instead of a new one
    (mirror.known || mirror.state ? loadProject(mirror.id) : lastProject())
      .then((rec) => {
        if (!live || !rec || rec.savedAt <= mirror.savedAt) return;
        setState(rec.state);
        setProjectId(rec.id);
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [mirror]);

  useEffect(() => {
    if (!ready) return;
    setSaveStatus((v) => (v === 'failed' ? v : 'saving'));
    const t = window.setTimeout(persist, 300);
    return () => window.clearTimeout(t);
  }, [ready, state, projectId, persist]);

  // Leaving the page must not lose the last few edits
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden' && ready) persist();
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (saveStatus === 'failed') e.preventDefault();
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('beforeunload', warn);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('beforeunload', warn);
    };
  }, [persist, ready, saveStatus]);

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

  // Typing in one field is one undo step, however many letters it takes
  const typing = useRef<{ el: Element | null; entity: string }>({ el: null, entity: '' });
  const commitGraph = useCallback(
    (updater: (g: CanvasGraph) => CanvasGraph, pushUndo = true, entity = '') => {
      const el = document.activeElement;
      const typed = !!entity && (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'checkbox'));
      const goesOn = typed && typing.current.el === el && typing.current.entity === entity;
      typing.current = typed ? { el, entity } : { el: null, entity: '' };
      setState((prev) => {
        const id = prev.subCanvases[prev.activeCanvasId] ? prev.activeCanvasId : 'root';
        const cur = canvasOf(prev, id);
        const next = updater(cur);
        if (next === cur) return prev;
        if (pushUndo && !goesOn) {
          setHistory((h) => ({
            // The identity check keeps one entry when React replays an update
            past: h.past[h.past.length - 1]?.graph === cur ? h.past : [...h.past.slice(-49), { canvasId: id, graph: cur }],
            future: [],
          }));
        }
        return withCanvas(prev, id, next);
      });
    },
    []
  );
  // Leaving the field ends the step
  useEffect(() => {
    const end = () => (typing.current = { el: null, entity: '' });
    window.addEventListener('focusout', end);
    return () => window.removeEventListener('focusout', end);
  }, []);

  /** The project's other canvases, whose addresses must not be reused. */
  const otherGraphs = useMemo(
    () => [state.rootGraph, ...Object.values(state.subCanvases)].filter((g) => g !== activeGraph),
    [activeGraph, state.rootGraph, state.subCanvases]
  );
  const pool = useCallback(() => new AddressPool(usedAddresses([activeGraph, ...otherGraphs])), [activeGraph, otherGraphs]);

  /** Remembers the canvas before a drag, so that the whole move is one undo step. */
  const beginMove = useCallback(() => {
    const { state: s } = latest.current;
    const id = s.subCanvases[s.activeCanvasId] ? s.activeCanvasId : 'root';
    setHistory((h) => ({ past: [...h.past.slice(-49), { canvasId: id, graph: canvasOf(s, id) }], future: [] }));
  }, []);

  const stepHistory = useCallback((back: boolean) => {
    typing.current = { el: null, entity: '' };
    setHistory((h) => {
      const from = back ? h.past : h.future;
      const entry = back ? from[from.length - 1] : from[0];
      if (!entry) return h;
      const { state: s } = latest.current;
      const now = canvasOf(s, entry.canvasId);
      if (!now) return { past: [], future: [] };
      const undone: HistoryEntry = { canvasId: entry.canvasId, graph: now, ...(entry.project ? { project: snapshot(s) } : {}) };
      setState((prev) => (entry.project ? { ...prev, ...entry.project } : showCanvas(withCanvas(prev, entry.canvasId, entry.graph), entry.canvasId)));
      if (entry.project) fit();
      return back
        ? { past: h.past.slice(0, -1), future: [undone, ...h.future.slice(0, 49)] }
        : { past: [...h.past.slice(-49), undone], future: h.future.slice(1) };
    });
    setSelection(NOTHING);
  }, [fit]);

  const impact = useMemo(() => simulateFailure(activeGraph, failure), [activeGraph, failure]);
  // The simulation belongs to one canvas and one visit
  useEffect(() => {
    setFailure(NO_FAILURE);
    if (toolMode === 'fail') {
      setSelection(NOTHING);
      setInspectorOpen(false);
    }
  }, [toolMode, state.activeCanvasId, projectId]);
  const toggleFailure = (kind: 'node' | 'link' | 'zone', id: string) =>
    setFailure((f) => {
      const flip = (list: string[], ids: string[]) => (ids.every((i) => list.includes(i)) ? list.filter((i) => !ids.includes(i)) : [...new Set([...list, ...ids])]);
      if (kind === 'link') return { ...f, links: flip(f.links, [id]) };
      const ids = kind === 'node' ? [id] : activeGraph.nodes.filter((n) => n.zoneId === id).map((n) => n.id);
      return ids.length ? { ...f, nodes: flip(f.nodes, ids) } : f;
    });

  // Follows the design, so the list is never older than the canvas
  const comparedCanvas = compared && canvasOf(state, homeOf(state, compared));
  const diffOverlay = useMemo(() => {
    if (!compared || !comparedCanvas) return null;
    const changes = compareGraphs(compared.graph, comparedCanvas);
    const ids = (kind: GraphChange['change']) => new Set(changes.filter((c) => c.change === kind).map((c) => c.id));
    const [addedIds, modifiedIds, removedIds] = [ids('added'), ids('changed'), ids('removed')];
    return { addedIds, modifiedIds, removedCount: removedIds.size, removedNodes: compared.graph.nodes.filter((n) => removedIds.has(n.id)), name: compared.name, changes };
  }, [compared, comparedCanvas]);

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
  const selectedNote = selection.annotationId ? activeGraph.annotations.find((a) => a.id === selection.annotationId) ?? null : null;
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
        const cid = newId('z');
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
      const spot = zoneId ? { x, y } : freeSpot(activeGraph, x, y);
      const node = makeNode(def.id, makeNextName(def.shortCode), spot.x, spot.y, pool().node(), { zoneId });
      node.specs.rackRu = freeRackUnit(activeGraph, node);
      commitGraph((g) => (zoneId ? { ...g, nodes: [...g.nodes, node] } : rezone({ ...g, nodes: [...g.nodes, node] }, new Set([node.id]))));
      setSelection({ nodeIds: [node.id], linkIds: [], containerId: null, annotationId: null });
      return node.id;
    },
    [activeGraph, commitGraph, makeNextName, pool]
  );

  const createLink = useCallback(
    (srcId: string, srcPort: PortSide, dstId: string, dstPort: PortSide) => {
      if (srcId === dstId) return;
      const src = activeGraph.nodes.find((n) => n.id === srcId);
      const dst = activeGraph.nodes.find((n) => n.id === dstId);
      if (!src || !dst) return;
      const link = makeLink(src, dst, [srcPort, dstPort], pool().link());
      commitGraph((g) => ({ ...g, links: [...g.links, link] }));
      setSelection({ nodeIds: [], linkIds: [link.id], containerId: null, annotationId: null });
      notify(`Connected ${src.name} → ${dst.name} (${link.interfaceName} · ${link.protocol})`);
    },
    [activeGraph.nodes, commitGraph, notify, pool]
  );

  const handleSpawnNextHop = useCallback(
    (srcNode: NetworkNode, elementId: string, side: PortSide) => {
      const dx = side === 'E' ? 200 : side === 'W' ? -200 : 0;
      const dy = side === 'S' ? 140 : side === 'N' ? -140 : 0;
      const opp: PortSide = side === 'E' ? 'W' : side === 'W' ? 'E' : side === 'S' ? 'N' : 'S';
      const def = ELEMENT_MAP[elementId];
      if (!def) return;
      const spot = freeSpot(activeGraph, srcNode.x + dx, srcNode.y + dy, dx ? [0, 140] : [200, 0]);
      const free = pool();
      const node = makeNode(def.id, makeNextName(def.shortCode), spot.x, spot.y, free.node(), {
        ipConfig: { vrf: srcNode.ipConfig.vrf, vlans: srcNode.ipConfig.vlans, sliceSnssai: srcNode.ipConfig.sliceSnssai } as NetworkNode['ipConfig'],
        specs: { site: srcNode.specs.site, dc: srcNode.specs.dc, rackId: srcNode.specs.rackId } as NetworkNode['specs'],
      });
      node.specs.rackRu = freeRackUnit(activeGraph, node);
      const link = makeLink(srcNode, node, [side, opp], free.link());
      commitGraph((g) => rezone({ ...g, nodes: [...g.nodes, node], links: [...g.links, link] }, new Set([node.id])));
      setSelection({ nodeIds: [node.id], linkIds: [], containerId: null, annotationId: null });
      notify(`Spawned ${node.name} via ${link.interfaceName}`);
    },
    [activeGraph, commitGraph, makeNextName, notify, pool]
  );

  const handleDeleteSelection = useCallback(() => {
    if (selection.nodeIds.length === 0 && selection.linkIds.length === 0 && !selection.containerId && !selection.annotationId) return;
    commitGraph((g) => removeSelection(g, selection));
    setSelection({ nodeIds: [], linkIds: [], containerId: null, annotationId: null });
  }, [commitGraph, selection]);

  const paste = useCallback(
    (clip: Clip, offset: number) => {
      const { graph, selection: sel } = pasteClip(activeGraph, clip, offset, otherGraphs);
      commitGraph(() => graph);
      setSelection(sel);
    },
    [activeGraph, commitGraph, otherGraphs]
  );
  const handleDuplicateSelection = useCallback(() => {
    const clip = copySelection(activeGraph, selection);
    if (clip) paste(clip, 40);
  }, [activeGraph, paste, selection]);
  const handleCopy = useCallback((): boolean => {
    const clip = copySelection(activeGraph, selection);
    if (!clip) return false;
    clipboard.current = { clip, pastes: 0 };
    const n = clip.nodes.length;
    notify(n ? `Copied ${n} node${n === 1 ? '' : 's'} and ${clip.links.length} link${clip.links.length === 1 ? '' : 's'}.` : 'Copied.');
    return true;
  }, [activeGraph, notify, selection]);
  const handlePaste = useCallback(() => {
    const c = clipboard.current;
    if (!c) return;
    c.pastes++;
    paste(c.clip, 40 * c.pastes);
  }, [paste]);
  const handleArrange = (mode: ArrangeMode) => commitGraph((g) => arrange(g, selection.nodeIds, mode));
  const handleBulkEdit = (patch: BulkPatch) => {
    commitGraph((g) => bulkEdit(g, selection.nodeIds, patch));
    notify(`Updated ${selection.nodeIds.length} nodes.`);
  };

  /* ---------------------------- Projects and files --------------------------- */

  const showProject = useCallback((rec: Pick<ProjectRecord, 'id' | 'state'>, handle: FileSystemFileHandle | null = null) => {
    fileHandle.current = handle;
    // Theme is the user's choice for the app, not a property of one design
    setState((prev) => ({ ...rec.state, theme: prev.theme }));
    setProjectId(rec.id);
    setHistory({ past: [], future: [] });
    setSelection(NOTHING);
    setCompared(null);
    fit();
    setIsolatedNodeId(null);
    setInspectorOpen(false);
    setModal(null);
  }, [fit]);
  const openProject = async (id: string) => {
    if (id === projectId) return setModal(null);
    try {
      await persist();
      const rec = await loadProject(id);
      if (!rec) throw new Error('missing');
      showProject(rec);
      notify(`Opened "${rec.title}".`);
    } catch {
      notify('That project could not be opened.');
    }
  };
  const newProject = async () => {
    await persist();
    const base = createInitialState();
    const blank: CanvasGraph = { id: 'root', name: 'Untitled Architecture', containers: [], nodes: [], links: [], annotations: [] };
    showProject({
      id: newProjectId(),
      state: { ...base, metadata: { ...state.metadata, title: 'Untitled Architecture', subtitle: base.metadata.subtitle, revision: '1.0', date: base.metadata.date }, rootGraph: blank, subCanvases: {}, breadcrumbStack: [{ id: 'root', label: 'Untitled' }] },
    });
  };
  const duplicateProject = async (id: string) => {
    if (id === projectId) await persist();
    const rec = await loadProject(id);
    if (!rec) return;
    const title = `${rec.title} (copy)`;
    await saveProject(toRecord(newProjectId(), { ...rec.state, metadata: { ...rec.state.metadata, title } }));
  };
  const removeProject = async (id: string) => {
    await deleteProject(id);
    if (id !== projectId) return;
    // The open project was deleted: continue in a fresh one
    const base = createInitialState();
    showProject({ id: newProjectId(), state: base });
  };

  const saveToFile = useCallback(async () => {
    const text = projectJson(state);
    if (!canSaveInPlace()) return handleExportRef.current('json');
    try {
      if (!fileHandle.current) {
        const name = state.metadata.title.replace(/[^\p{L}\p{N}._ -]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'project';
        fileHandle.current = await pickSaveFile(`${name}.netarch.json`);
      }
      await writeFile(fileHandle.current, text);
      notify(`Saved to ${fileHandle.current.name}.`);
    } catch (err) {
      if (isCancel(err)) return;
      fileHandle.current = null; // moved, deleted or access refused: ask again next time
      notify('The file could not be written. Save again to choose a new location.');
    }
  }, [notify, state]);

  const openFromFile = useCallback(async () => {
    try {
      const picked = await pickProjectFile();
      if (!picked) return;
      const { graph, project } = parseJsonProject(await picked.file.text());
      await persist();
      const base = createInitialState();
      const { metadata, traceUnderlay, conditionalFormatting, ...rest } = project ?? {};
      showProject(
        {
          id: newProjectId(),
          state: {
            ...base,
            ...rest,
            subCanvases: rest.subCanvases ?? {},
            rootGraph: { ...graph, id: 'root' },
            breadcrumbStack: [{ id: 'root', label: graph.name }],
            metadata: { ...base.metadata, title: graph.name, ...metadata },
            traceUnderlay: { ...base.traceUnderlay, ...traceUnderlay },
            conditionalFormatting: { ...base.conditionalFormatting, ...conditionalFormatting },
          },
        },
        picked.handle
      );
      notify(`Opened ${picked.file.name}.`);
    } catch (err) {
      if (!isCancel(err)) notify(err instanceof Error ? err.message : 'This file could not be opened.');
    }
  }, [notify, persist, showProject]);

  const handleExport = useCallback(
    async (fmt: ExportFormat) => {
      try {
        if (fmt === 'json') exportJson(state);
        else if (fmt === 'xml') exportXml(activeGraph, state, 'netarch');
        else if (fmt === 'drawio') exportXml(activeGraph, state, 'drawio');
        else if (fmt === 'svg') exportSvg(activeGraph, state);
        else if (fmt === 'csv') exportCsv(activeGraph, state);
        else if (fmt === 'csv-links') exportCsv(activeGraph, state, 'links');
        else if (fmt === 'md') exportMarkdownLld(activeGraph, state, findings);
        else if (fmt === 'html') exportStandaloneHtml(activeGraph, state, findings);
        else if (fmt === 'png') await exportRaster(activeGraph, state, 'png', 2);
        else if (fmt === 'png4x') await exportRaster(activeGraph, state, 'png', 4);
        else if (fmt === 'jpeg') await exportRaster(activeGraph, state, 'jpeg', 2);
        else if (fmt === 'pdf') await exportPdf(activeGraph, state, findings);
        else if (fmt === 'pptx') await exportPptx(activeGraph, state, findings);
        else if (fmt === 'vsdx') await exportVsdx(activeGraph, state);
        else if (fmt === 'netbox') return notify(exportNetbox(activeGraph, state));
        else if (fmt === 'gnpy') return notify(exportGnpy(activeGraph, state));
        else if (fmt === 'containerlab') return notify(exportContainerlab(activeGraph, state));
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

  const handleExportRef = useRef(handleExport);
  handleExportRef.current = handleExport;

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && !e.altKey && ['k', 's', 'o'].includes(key)) {
        e.preventDefault();
        if (key === 'k') setModal('palette');
        else if (key === 's') saveToFile();
        else openFromFile();
        return;
      }
      if (mod && e.shiftKey && key === 'c') {
        e.preventDefault();
        handleExport('clipboard');
        return;
      }
      if (e.key === 'Escape' && modal) return setModal(null); // also from a text box in the dialog
      if (inInput) return;
      if (e.key === 'Escape') {
        setModal(null);
        setIsolatedNodeId(null);
        if (!modal) {
          setSelection(NOTHING);
          setToolMode((t) => (t === 'fail' ? 'select' : t));
        }
        return;
      }
      if (modal) return; // editing keys must not change the canvas behind a dialog
      if (mod) {
        if (e.altKey) return;
        // Text the user has highlighted, in a table for example, is copied by the browser
        const hasText = !!window.getSelection()?.toString();
        const run: Record<string, () => boolean | void> = {
          z: () => stepHistory(!e.shiftKey),
          y: () => stepHistory(false),
          d: handleDuplicateSelection,
          a: () => setSelection({ ...NOTHING, nodeIds: activeGraph.nodes.map((n) => n.id) }),
          v: handlePaste,
          c: () => (hasText ? false : handleCopy()),
          x: () => {
            if (hasText || !handleCopy()) return false;
            handleDeleteSelection();
          },
        };
        if (run[key] && run[key]() !== false) e.preventDefault();
        return;
      }
      const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (nudge) {
        if (!selection.nodeIds.length || state.perspective !== 'logical') return;
        e.preventDefault();
        const step = e.shiftKey ? 1 : state.gridSize;
        const ids = new Set(selection.nodeIds);
        commitGraph((g) => rezone({ ...g, nodes: g.nodes.map((n) => (ids.has(n.id) ? { ...n, x: n.x + nudge[0] * step, y: n.y + nudge[1] * step } : n)) }, ids));
      } else if (e.key === '/') {
        e.preventDefault();
        setModal('palette');
      } else if (e.key === '?') setModal('shortcuts');
      else if (e.key === '[') setLibraryOpen((o) => !o);
      else if (e.key === ']') setInspectorOpen((o) => !o);
      else if (key === 'v') setToolMode('select');
      else if (key === 'h') setToolMode('pan');
      else if (key === 'l') setToolMode('connect');
      else if (key === 'z') setToolMode('zone');
      else if (key === 't') setToolMode('note');
      else if (key === 'f') setToolMode((t) => (t === 'fail' ? 'select' : 'fail'));
      else if (key === 'u' && state.traceUnderlay.imageDataUrl) {
        setState((s) => ({ ...s, traceUnderlay: { ...s.traceUnderlay, visible: !s.traceUnderlay.visible } }));
      } else if (e.key === 'Delete' || e.key === 'Backspace') handleDeleteSelection();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGraph, commitGraph, handleCopy, handleDeleteSelection, handleDuplicateSelection, handleExport, handlePaste, modal, openFromFile, saveToFile, selection.nodeIds, state.gridSize, state.perspective, state.traceUnderlay.imageDataUrl, stepHistory]);

  const handleLoadTemplate = (tpl: ArchitectureTemplate, mode: 'replace' | 'merge') => {
    setCompared(null);
    if (mode === 'replace') {
      replaceRoot(tpl.graph, (prev) => ({
        metadata: { ...prev.metadata, title: tpl.name },
        subCanvases: tpl.subCanvases ?? {},
      }));
      notify(`Loaded template: ${tpl.name}`);
    } else {
      commitGraph((g) => mergeGraphs(g, tpl.graph, otherGraphs));
      fit();
      notify(`Merged template: ${tpl.name}`);
    }
  };

  /** Replaces the main canvas, whichever canvas is open now, and keeps the change undoable. */
  const replaceRoot = (graph: CanvasGraph, patch: (prev: ProjectState) => Partial<ProjectState>) => {
    setCompared(null);
    fit();
    setIsolatedNodeId(null);
    setHistory((h) => ({ past: [...h.past.slice(-49), { canvasId: 'root', graph: state.rootGraph, project: snapshot(state) }], future: [] }));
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
      commitGraph((cur) => mergeGraphs(cur, g, otherGraphs));
      fit();
    }
    notify(msg);
  };

  const handleSaveMilestone = (name: string) => {
    const m: VersionMilestone = {
      id: newId('ms'),
      name,
      timestamp: new Date().toLocaleString(),
      author: state.metadata.author,
      summary: `${activeGraph.nodes.length} nodes / ${activeGraph.links.length} links`,
      graph: structuredClone(activeGraph),
      canvasId: canvasId(state),
    };
    setState((prev) => ({ ...prev, milestones: [m, ...prev.milestones] }));
    notify(`Saved milestone "${name}"`);
  };

  const handleCompareMilestone = (m: VersionMilestone) => {
    const home = homeOf(state, m);
    const changes = compareGraphs(m.graph, canvasOf(state, home));
    setState((s) => showCanvas(s, home));
    setCompared(m);
    const count = (kind: GraphChange['change']) => changes.filter((c) => c.change === kind).length;
    notify(changes.length ? `Diff vs "${m.name}": +${count('added')} added, ~${count('changed')} modified, −${count('removed')} removed` : `No differences from "${m.name}".`);
  };

  const handleRestoreMilestone = (m: VersionMilestone) => {
    const home = homeOf(state, m);
    const graph = { ...structuredClone(m.graph), id: canvasOf(state, home).id };
    setHistory((h) => ({ past: [...h.past.slice(-49), { canvasId: home, graph: canvasOf(state, home) }], future: [] }));
    setState((s) => showCanvas(withCanvas(s, home, graph), home));
    setSelection(NOTHING);
    setCompared(null);
    fit();
    notify(`Restored milestone "${m.name}"`);
  };

  /** Runs a whole-canvas action and says so only when it changed something. */
  const runOnCanvas = (action: (g: CanvasGraph) => CanvasGraph, done: string, nothing = 'There are no nodes on this canvas yet.') => {
    const next = activeGraph.nodes.length ? action(activeGraph) : activeGraph;
    if (next === activeGraph) return notify(nothing);
    commitGraph(() => next);
    notify(done);
  };
  const autoArrange = () => {
    runOnCanvas(autoLayout, 'Arranged zones, nodes and links.');
    fit();
  };
  const autoAddress = () => runOnCanvas((g) => runAutoIpam(g, otherGraphs), 'Assigned unique IPv4/IPv6 addresses and /31 links across the project.');
  const fixOne = (g: CanvasGraph, fixType: string) => applyValidationFix(g, fixType, (x) => runAutoIpam(x, otherGraphs), otherGraphs);

  const showPath = useCallback((nodeIds: string[], linkIds: string[]) => setSelection({ ...NOTHING, nodeIds, linkIds }), []);

  const handleApplyFix = (fixType: string) => {
    commitGraph((g) => fixOne(g, fixType));
    notify('Applied standards auto-fix.');
  };

  const handleFixAll = () => {
    let cur = activeGraph;
    // One fix can uncover the next, for example a new link that needs a larger MTU
    for (let round = 0; round < 6; round++) {
      const fixes = [...new Set(validateGraph(cur).flatMap((f) => (f.fixType ? [f.fixType] : [])))];
      if (!fixes.length) break;
      // Each fix must still be needed when its turn comes
      for (const f of fixes) if (validateGraph(cur).some((x) => x.fixType === f)) cur = fixOne(cur, f);
    }
    commitGraph(() => cur);
    const left = validateGraph(cur).length;
    notify(left ? `Applied the automatic fixes. ${left} finding(s) need your decision.` : 'Applied the automatic fixes. No findings are left.');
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
    <div className="h-dvh w-screen flex flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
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
        saveStatus={saveStatus}
        onOpenProjects={() => setModal('projects')}
        onSaveFile={saveToFile}
        onOpenTemplates={() => setModal('templates')}
        onOpenImport={() => setModal('import')}
        onOpenExport={() => setModal('export')}
        onToggleValidation={() => {
          setTrayTab('validation');
          setTrayOpen(true);
        }}
        onAutoIpam={autoAddress}
        onAutoVlanVrf={() => runOnCanvas(runAutoVlanVrf, 'Provisioned standard telecom VRFs & 802.1Q VLAN blocks.')}
        onGeoHa={() => runOnCanvas((g) => runGeoHaDuplicate(g, selection.nodeIds, otherGraphs), 'Cloned Geo-HA 1+1 redundant pair(s).', 'Select the nodes to duplicate first.')}
        onAutoLayout={autoArrange}
        view={{ gridSize: state.gridSize, snapToGrid: state.snapToGrid, showTitleBlock: state.showTitleBlock, showMinimap: state.showMinimap }}
        onView={(patch) => setState((s) => ({ ...s, ...patch }))}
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
        lang={lang}
        onToggleLang={toggleLang}
        onTour={() => answerTour(true)}
        onShortcuts={() => setModal('shortcuts')}
        onOpenWizard={() => setModal('wizard')}
        onFailureMode={() => setToolMode('fail')}
      />

      {saveStatus === 'failed' && (
        <div role="alert" className="no-print flex items-center justify-center gap-3 px-3 py-1.5 bg-amber-500 text-slate-950 text-xs font-medium">
          Your latest changes are not saved. This browser's storage is full or blocked.
          <button onClick={saveToFile} className="px-2 py-0.5 rounded bg-slate-950 text-white">Save to file</button>
        </div>
      )}

      {/* Middle 3-Pane Workspace */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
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
            const spot = freeSpot(activeGraph, 200, 180);
            paste({ nodes: [{ ...sp.templateNode, id: newId('sp'), ...spot }], links: [], containers: [], annotations: [] }, 0);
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
          diffOverlay={comparedCanvas === activeGraph ? diffOverlay : null}
          onSetPerspective={(p) => setState((s) => ({ ...s, perspective: p }))}
          onSetToolMode={setToolMode}
          onSetVisualStyle={(v) => setState((s) => ({ ...s, visualStyle: v }))}
          onSetFlowFilter={setFlowFilter}
          onSelect={(sel) => {
            setSelection(sel);
            if (sel.nodeIds.length === 0 && sel.linkIds.length === 0 && !sel.containerId && !sel.annotationId) {
              setInspectorOpen(false);
            }
          }}
          onBeginMove={beginMove}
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
            commitGraph((g) => moveZone(g, id, x, y), false);
          }}
          onBendLink={(id, bend) => commitGraph((g) => ({ ...g, links: g.links.map((l) => (l.id === id ? { ...l, ...bend } : l)) }), false)}
          onMoveNote={(id, x, y) => commitGraph((g) => ({ ...g, annotations: g.annotations.map((a) => (a.id === id ? { ...a, x, y } : a)) }), false)}
          onDropLibraryElement={(elId, wx, wy, zoneId) => {
            addElementAt(elId, wx, wy, zoneId);
            setDraggingEl(null);
          }}
          onCreateLink={createLink}
          onSpawnNextHop={handleSpawnNextHop}
          onRenameNode={(id, name) =>
            commitGraph((g) => g.nodes.find((n) => n.id === id)?.name === name ? g : ({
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
              links: g.links.map((l) => (l.id === id ? patchLink(l, patch) : l)),
            }))
          }
          onDeleteSelection={handleDeleteSelection}
          onDuplicateSelection={handleDuplicateSelection}
          onSaveToScratchpad={(node) => {
            const { id: _id, x: _x, y: _y, zoneId: _z, ...rest } = node;
            setScratchpad((prev) => [
              { id: newId('sp'), label: node.name, type: node.type, templateNode: rest },
              ...prev.slice(0, 11),
            ]);
            notify(`Saved "${node.name}" to Scratchpad.`);
          }}
          onToggleIsolate={setIsolatedNodeId}
          onOpenInspector={() => setInspectorOpen(true)}
          onDrillDown={handleDrillDown}
          onNavigateBreadcrumb={handleNavigateBreadcrumb}
          onAutoLayout={autoArrange}
          onUpdateTrace={(patch) =>
            setState((s) => ({ ...s, traceUnderlay: { ...s.traceUnderlay, ...patch } }))
          }
          onAddNote={(x, y) =>
            commitGraph((g) => ({
              ...g,
              annotations: [
                ...g.annotations,
                { id: newId('ann'), x, y, text: 'Architecture note (double-click to edit)', fontSize: 12 },
              ],
            }))
          }
          onUpdateNote={(id, text) =>
            commitGraph((g) => g.annotations.find((a) => a.id === id)?.text === text ? g : ({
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
          onClearDiff={() => setCompared(null)}
          failure={failure}
          impact={impact}
          onFail={toggleFailure}
          fitRequest={fitRequest}
          onOpenWizard={() => setModal('wizard')}
          overlay={
            toolMode === 'fail' ? (
              <FailurePanel graph={activeGraph} failure={failure} impact={impact} onChange={setFailure} onClose={() => setToolMode('select')} />
            ) : selection.nodeIds.length > 1 && (
              <SelectionBar
                count={selection.nodeIds.length}
                onArrange={handleArrange}
                onEdit={() => setInspectorOpen(true)}
                onDuplicate={handleDuplicateSelection}
                onDelete={handleDeleteSelection}
              />
            )
          }
        />

        <InspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          selectedNodes={selection.nodeIds.length > 1 ? activeGraph.nodes.filter((n) => selection.nodeIds.includes(n.id)) : []}
          innerLinks={activeGraph.links.filter((l) => selection.nodeIds.includes(l.sourceId) && selection.nodeIds.includes(l.targetId))}
          onBulkEdit={handleBulkEdit}
          selectedNode={selectedNode}
          selectedLink={selectedLink}
          selectedContainer={selectedContainer}
          selectedNote={selectedNote}
          onUpdateNote={(id, patch) => commitGraph((g) => ({ ...g, annotations: g.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)) }), true, id)}
          findings={findings}
          onUpdateNode={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
            }), true, id)
          }
          onUpdateLink={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              links: g.links.map((l) => (l.id === id ? patchLink(l, patch) : l)),
            }), true, id)
          }
          onUpdateContainer={(id, patch) =>
            commitGraph((g) => ({
              ...g,
              containers: g.containers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
            }), true, id)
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
        isDark={state.theme === 'dark'}
        onShowPath={showPath}
        capacity={state.capacity ?? DEFAULT_CAPACITY}
        onCapacity={(capacity) => setState((s) => ({ ...s, capacity }))}
        onApplyCapacity={(g) => {
          commitGraph(() => g);
          notify('Updated link capacity and load.');
        }}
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
          }), true, id)
        }
        onUpdateLink={(id, patch) =>
          commitGraph((g) => ({
            ...g,
            links: g.links.map((l) => (l.id === id ? patchLink(l, patch) : l)),
          }), true, id)
        }
        onApplyDsl={(next) => {
          commitGraph(() => next);
          notify('Applied DSL edits to canvas.');
        }}
        onSaveMilestone={handleSaveMilestone}
        onCompareMilestone={handleCompareMilestone}
        onRestoreMilestone={handleRestoreMilestone}
        onDeleteMilestone={(id) => {
          if (compared?.id === id) setCompared(null);
          setState((s) => ({ ...s, milestones: s.milestones.filter((m) => m.id !== id) }));
        }}
        diff={diffOverlay}
        others={otherGraphs}
        onApplyRacks={(g) => {
          commitGraph(() => g);
          notify('Moved clashing equipment to free rack units.');
        }}
      />

      {/* Modals */}
      {modal === 'templates' && (
        <TemplatesModal
          templates={templates}
          onClose={() => setModal(null)}
          onLoad={handleLoadTemplate}
          onOpenWizard={() => setModal('wizard')}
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
          otherGraphs={otherGraphs}
          onClose={() => setModal(null)}
          onImportGraph={handleImportGraph}
          onLoadTraceImage={(dataUrl, fileName) => {
            const show = (ratio: number) => setState((s) => ({ ...s, traceUnderlay: { ...s.traceUnderlay, visible: true, locked: true, rotation: 0, width: 960, height: Math.round(960 * ratio), imageDataUrl: dataUrl, fileName } }));
            const img = new Image();
            img.onload = () => show(img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.5625);
            img.onerror = () => show(0.5625);
            img.src = dataUrl;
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
            if (a === 'tour') setTimeout(() => answerTour(true));
            if (a === 'lang') toggleLang();
            if (a === 'wizard') setTimeout(() => setModal('wizard'));
            if (a === 'fail') setToolMode('fail');
            if (a === 'export-netbox') handleExport('netbox');
            if (a === 'export-gnpy') handleExport('gnpy');
            if (a === 'callflow' || a === 'capacity') { setTrayTab(a); setTrayOpen(true); }
            if (a === 'export-containerlab') handleExport('containerlab');
            if (a === 'validate') { setTrayTab('validation'); setTrayOpen(true); }
            if (a === 'ipam') autoAddress();
            if (a === 'projects') setTimeout(() => setModal('projects'));
            if (a === 'save-file') saveToFile();
            if (a === 'open-file') openFromFile();
            if (a === 'layout') autoArrange();
            if (a === 'export-pptx') handleExport('pptx');
            if (a === 'export-vsdx') handleExport('vsdx');
            if (a === 'export-pdf') handleExport('pdf');
            if (a === 'export-xml') handleExport('xml');
            if (a === 'export-json') handleExport('json');
          }}
        />
      )}
      {modal === 'projects' && (
        <ProjectsModal
          currentId={projectId}
          onClose={() => setModal(null)}
          onOpen={openProject}
          onNew={newProject}
          onDuplicate={duplicateProject}
          onDelete={removeProject}
          onOpenFile={openFromFile}
          onSaveFile={saveToFile}
        />
      )}
      {modal === 'wizard' && (
        <WizardModal
          onClose={() => setModal(null)}
          onCreate={(g, name) => {
            replaceRoot(g, (prev) => ({ metadata: { ...prev.metadata, title: name }, subCanvases: {} }));
            setModal(null);
            notify(`Created "${name}".`);
          }}
        />
      )}
      {modal === 'shortcuts' && <ShortcutsModal onClose={() => setModal(null)} />}

      {tour && <Tour onClose={() => setTour(false)} />}
      {tourOffer && !tour && !modal && (
        <div data-testid="tour-offer" className="no-print fixed top-16 end-3 z-40 w-72 max-w-[calc(100vw-1.5rem)] p-3.5 rounded-xl bg-white dark:bg-[#172235] border border-violet-300 dark:border-violet-500 shadow-xl text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">New here?</div>
          <p className="mt-1 text-slate-600 dark:text-slate-300">Take a one-minute tour of the main tools.</p>
          <div className="mt-2.5 flex gap-1.5">
            <button onClick={() => answerTour(true)} className="px-3 py-1.5 rounded-md bg-violet-700 hover:bg-violet-800 text-white font-semibold">Start tour</button>
            <button onClick={() => answerTour(false)} className="px-3 py-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">No thanks</button>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-12 end-5 z-50 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
