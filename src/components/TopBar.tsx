import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  FolderOpen,
  Save,
  FileUp,
  LayoutTemplate,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Pencil,
  Wand2,
  Network,
  Copy,
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  Presentation,
  Globe,
  Layers,
  GitBranch,
  History,
  SlidersHorizontal,
  Grid3x3,
  Container,
  MoreVertical,
  Server,
  Zap,
  Waves,
  CircleHelp,
  Keyboard,
  Languages,
  Workflow,
} from 'lucide-react';
import {
  ConditionalFormatting,
  ProjectMetadata,
  ProjectState,
  ThemeMode,
  ViewMode,
} from '../types/network';

import type { ExportFormat } from '../io/exporters';
import foxLogoUrl from '../assets/images/netarch_fox_logo_icon.jpg';

type ViewSettings = Pick<ProjectState, 'gridSize' | 'snapToGrid' | 'showTitleBlock' | 'showMinimap'>;

interface TopBarProps {
  metadata: ProjectMetadata;
  viewMode: ViewMode;
  theme: ThemeMode;
  errorCount: number;
  warningCount: number;
  conditionalFormatting: ConditionalFormatting;
  onUpdateMetadata: (meta: Partial<ProjectMetadata>) => void;
  onSetViewMode: (m: ViewMode) => void;
  onToggleTheme: () => void;
  saveStatus: 'saved' | 'saving' | 'failed';
  onOpenProjects: () => void;
  onSaveFile: () => void;
  onOpenTemplates: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onToggleValidation: () => void;
  onAutoIpam: () => void;
  onAutoVlanVrf: () => void;
  onGeoHa: () => void;
  onAutoLayout: () => void;
  onSaveMilestone: () => void;
  view: ViewSettings;
  onView: (patch: Partial<ViewSettings>) => void;
  onToggleCondFormat: (key: keyof ConditionalFormatting) => void;
  onQuickExport: (fmt: ExportFormat) => void;
  onOpenWizard: () => void;
  onFailureMode: () => void;
  lang: 'en' | 'ar';
  onToggleLang: () => void;
  onTour: () => void;
  onShortcuts: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  metadata,
  viewMode,
  theme,
  errorCount,
  warningCount,
  conditionalFormatting,
  onUpdateMetadata,
  onSetViewMode,
  onToggleTheme,
  saveStatus,
  onOpenProjects,
  onSaveFile,
  onOpenTemplates,
  onOpenImport,
  onOpenExport,
  onToggleValidation,
  onAutoIpam,
  onAutoVlanVrf,
  onGeoHa,
  onAutoLayout,
  onSaveMilestone,
  view,
  onView,
  onToggleCondFormat,
  onQuickExport,
  onOpenWizard,
  onFailureMode,
  lang,
  onToggleLang,
  onTour,
  onShortcuts,
}) => {
  const [openMenu, setOpenMenu] = useState<'meta' | 'auto' | 'export' | 'more' | 'help' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  return (
    <header
      ref={barRef}
      className="no-print h-12 shrink-0 flex items-center justify-between gap-2 xl:gap-4 px-2 sm:px-3.5 bg-[var(--bar)] text-white shadow-sm z-40"
    >
      {/* 1) Brand + Editable Project Title */}
      <div className="relative flex items-center gap-2 xl:gap-3 min-w-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-md bg-white flex items-center justify-center overflow-hidden shadow-sm shrink-0">
            <img
              src={foxLogoUrl}
              alt="NetArch Studio E2E Fox Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="hidden lg:inline text-sm font-semibold tracking-tight text-white whitespace-nowrap">
            NetArch Studio E2E by RamyREDA
          </span>
        </div>
        <span className="hidden lg:inline text-white/40 select-none">/</span>
        <button
          onClick={() => setOpenMenu(openMenu === 'meta' ? null : 'meta')}
          className="group flex items-center gap-1.5 text-xs text-white px-1.5 py-1 rounded hover:bg-white/15 transition-colors min-w-0 max-w-[200px] whitespace-nowrap"
          title="Edit project title & metadata"
        >
          <span translate="no" className="truncate font-medium">{metadata.title}</span>
          <Pencil className="w-3 h-3 opacity-50 group-hover:opacity-100 shrink-0" />
        </button>
        <span
          data-testid="save-status"
          title={saveStatus === 'failed' ? 'Browser storage is full or blocked. Save to a file.' : 'Saved in this browser. Use Ctrl/Cmd + S to save to a file.'}
          className={`${saveStatus === 'failed' ? '' : 'hidden md:inline '}text-[11px] whitespace-nowrap ${saveStatus === 'failed' ? 'text-amber-200 font-semibold' : 'text-white/75'}`}
        >
          {saveStatus === 'failed' ? 'Not saved' : saveStatus === 'saving' ? 'Saving...' : 'Saved'}
        </span>

        {openMenu === 'meta' && (
          <div className="absolute top-11 start-0 w-80 max-w-[calc(100vw-1rem)] p-4 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Project Details</div>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Title</span>
              <input
                value={metadata.title}
                onChange={(e) => onUpdateMetadata({ title: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Subtitle</span>
              <input
                value={metadata.subtitle}
                onChange={(e) => onUpdateMetadata({ subtitle: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Project Code</span>
                <input
                  value={metadata.projectCode}
                  onChange={(e) => onUpdateMetadata({ projectCode: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Confidentiality</span>
                <select
                  value={metadata.confidentiality}
                  onChange={(e) => onUpdateMetadata({ confidentiality: e.target.value as ProjectMetadata['confidentiality'] })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  {['Public', 'Internal', 'Confidential', 'Restricted'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Customer</span>
                <input
                  value={metadata.customer}
                  onChange={(e) => onUpdateMetadata({ customer: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Revision</span>
                <input
                  value={metadata.revision}
                  onChange={(e) => onUpdateMetadata({ revision: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 font-mono-tab"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Author</span>
                <input
                  value={metadata.author}
                  onChange={(e) => onUpdateMetadata({ author: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Date</span>
                <input
                  type="date"
                  value={metadata.date}
                  onChange={(e) => onUpdateMetadata({ date: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 font-mono-tab"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 2) Segmented HLD / LLD Mode Switcher */}
      <div data-tour="mode" dir="ltr" className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/25 shrink-0">
        {(['HLD', 'LLD'] as ViewMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => onSetViewMode(mode)}
            className={`px-2 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === mode
                ? 'bg-white text-[var(--bar)] shadow-sm'
                : 'text-white/85 hover:text-white'
            }`}
            title={mode === 'HLD' ? 'High-Level Design view (clean topology & planes)' : 'Low-Level Design view (IPs, VLANs, ports, MTU, specs)'}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* 3–7) Clean Action Controls */}
      <div className="flex items-center gap-0.5 xl:gap-1.5 shrink-0">
        <button
          onClick={onOpenProjects}
          title="Projects"
          aria-label="Projects"
          className="max-md:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 opacity-80" />
          <span className="hidden xl:inline">Projects</span>
        </button>
        <button
          onClick={onSaveFile}
          title="Save to a file (Ctrl/Cmd + S)"
          aria-label="Save to a file"
          className="max-md:hidden p-1.5 text-white hover:bg-white/15 rounded-md transition-colors shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenTemplates}
          title="Templates"
          aria-label="Templates"
          className="max-md:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <LayoutTemplate className="w-3.5 h-3.5 opacity-80" />
          <span className="hidden xl:inline">Templates</span>
        </button>

        <button
          onClick={onOpenImport}
          title="Import"
          aria-label="Import"
          className="max-md:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FileUp className="w-3.5 h-3.5 opacity-80" />
          <span className="hidden xl:inline">Import</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'auto' ? null : 'auto')}
            data-tour="automate"
            title="Automate"
          aria-label="Automate"
          className="max-md:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5 opacity-80" />
            <span className="hidden xl:inline">Automate</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>
          {openMenu === 'auto' && (
            <div className="absolute end-0 top-10 w-64 max-h-[calc(100dvh-4rem)] overflow-y-auto py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              <MenuBtn icon={<Wand2 className="w-3.5 h-3.5" />} label="Start Wizard" sub="Build a first design from a few answers" onClick={() => { onOpenWizard(); setOpenMenu(null); }} />
              <MenuBtn icon={<Zap className="w-3.5 h-3.5" />} label="Failure Simulation" sub="Switch things off, see what is cut off" onClick={() => { onFailureMode(); setOpenMenu(null); }} />
              <MenuBtn icon={<Network className="w-3.5 h-3.5" />} label="Auto-IPAM CIDR Plan" sub="Conflict-free IPv4/v6 & /31 links" onClick={() => { onAutoIpam(); setOpenMenu(null); }} />
              <MenuBtn icon={<Layers className="w-3.5 h-3.5" />} label="Auto-VLAN & VRF Plan" sub="Standard telecom plane VRFs" onClick={() => { onAutoVlanVrf(); setOpenMenu(null); }} />
              <MenuBtn icon={<GitBranch className="w-3.5 h-3.5" />} label="Geo-HA Pair Duplicator" sub="Clone selected into 1+1 HA pair" onClick={() => { onGeoHa(); setOpenMenu(null); }} />
              <MenuBtn icon={<Sparkles className="w-3.5 h-3.5" />} label="Auto-Layout" sub="Tidy zones, nodes and links" onClick={() => { onAutoLayout(); setOpenMenu(null); }} />
              <MenuBtn icon={<History className="w-3.5 h-3.5" />} label="Save Version Milestone" sub="Snapshot for visual diff" onClick={() => { onSaveMilestone(); setOpenMenu(null); }} />
              <div className="my-1.5 border-t border-slate-200 dark:border-[#24334b]" />
              <div className="px-3 py-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <SlidersHorizontal className="w-3 h-3" /> Conditional Formatting
              </div>
              {([
                ['highlightSpof', 'Highlight SPOF (Single)'],
                ['highlightMtu', 'Highlight MTU < 1550B'],
                ['highlightLifecycle', 'Lifecycle Badges (New/Swap)'],
                ['highlightUtilization', 'High Utilization (80% or more)'],
              ] as Array<[keyof ConditionalFormatting, string]>).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => onToggleCondFormat(k)}
                  className="w-full px-3 py-1.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
                >
                  <span>{lbl}</span>
                  <span className={`font-mono-tab text-[11px] ${conditionalFormatting[k] ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-400'}`}>
                    {conditionalFormatting[k] ? 'On' : 'Off'}
                  </span>
                </button>
              ))}
              <div className="px-3 pt-2 pb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Grid3x3 className="w-3 h-3" /> Canvas View
              </div>
              {([
                ['snapToGrid', 'Snap to Grid'],
                ['showMinimap', 'Minimap'],
                ['showTitleBlock', 'Title Block (also in images)'],
              ] as Array<['snapToGrid' | 'showMinimap' | 'showTitleBlock', string]>).map(([k, lbl]) => (
                <button key={k} onClick={() => onView({ [k]: !view[k] })} className="w-full px-3 py-1.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">
                  <span>{lbl}</span>
                  <span className={`font-mono-tab text-[11px] ${view[k] ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-400'}`}>{view[k] ? 'On' : 'Off'}</span>
                </button>
              ))}
              <label className="px-3 py-1.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-200">
                <span>Grid Size</span>
                <select value={view.gridSize} onChange={(e) => onView({ gridSize: Number(e.target.value) })} className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] font-mono-tab text-[11px]">
                  {[...new Set([10, 20, 40, view.gridSize])].sort((a, b) => a - b).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        <button
          onClick={onToggleValidation}
          data-tour="validate"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            errorCount > 0
              ? 'bg-red-600 text-white hover:bg-red-700'
              : warningCount > 0
              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              : 'text-emerald-200 hover:bg-white/15'
          }`}
          aria-label={errorCount ? `Validate: ${errorCount} errors` : warningCount ? `Validate: ${warningCount} warnings` : 'Validate: pass'}
          title="Open Standards Compliance panel (3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, MEF)"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="max-lg:hidden">Validate · </span>
          {errorCount > 0 ? `${errorCount} err` : warningCount > 0 ? `${warningCount} warn` : 'Pass'}
        </button>

        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            data-tour="export"
            aria-label="Export"
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-semibold text-[var(--bar)] bg-white hover:bg-white/90 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="max-sm:hidden">Export</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>
          {openMenu === 'export' && (
            <div className="absolute end-0 top-10 w-64 max-h-[calc(100dvh-4rem)] overflow-y-auto py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              <MenuBtn icon={<Presentation className="w-3.5 h-3.5 text-orange-500" />} label="PowerPoint (.pptx)" sub="Cover + HLD + LLD + table" onClick={() => { onQuickExport('pptx'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileText className="w-3.5 h-3.5 text-red-500" />} label="Multi-Page PDF (.pdf)" sub="A4 landscape + audit sheet" onClick={() => { onQuickExport('pdf'); setOpenMenu(null); }} />
              <MenuBtn icon={<Workflow className="w-3.5 h-3.5 text-blue-600" />} label="Visio Drawing (.vsdx)" sub="Glued links, layers, Shape Data" onClick={() => { onQuickExport('vsdx'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileCode2 className="w-3.5 h-3.5 text-sky-500" />} label="NetArch XML (.xml)" sub="Lossless topology XML" onClick={() => { onQuickExport('xml'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileCode2 className="w-3.5 h-3.5 text-indigo-400" />} label="Draw.io XML (.drawio.xml)" sub="diagrams.net compatible" onClick={() => { onQuickExport('drawio'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileJson className="w-3.5 h-3.5 text-emerald-500" />} label="Project JSON (.netarch.json)" sub="Full archive & milestones" onClick={() => { onQuickExport('json'); setOpenMenu(null); }} />
              <div className="my-1 border-t border-slate-200 dark:border-[#24334b]" />
              <MenuBtn icon={<FileImage className="w-3.5 h-3.5 text-pink-500" />} label="High-DPI PNG (2×)" sub="Sharp slide-ready raster" onClick={() => { onQuickExport('png'); setOpenMenu(null); }} />
              <MenuBtn icon={<Copy className="w-3.5 h-3.5" />} label="Copy PNG to Clipboard" sub="Ctrl+Shift+C instant paste" onClick={() => { onQuickExport('clipboard'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileImage className="w-3.5 h-3.5 text-teal-500" />} label="Vector SVG (.svg)" sub="Infinite resolution vector" onClick={() => { onQuickExport('svg'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />} label="BOM & IP Plan (.csv)" sub="Every node field, one table for Excel" onClick={() => { onQuickExport('csv'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />} label="Link Matrix (.csv)" sub="Every link field, one table for Excel" onClick={() => { onQuickExport('csv-links'); setOpenMenu(null); }} />
              <MenuBtn icon={<Server className="w-3.5 h-3.5 text-sky-600" />} label="NetBox Import Files (.zip)" sub="Sites, racks, devices, cables, IPs" onClick={() => { onQuickExport('netbox'); setOpenMenu(null); }} />
              <MenuBtn icon={<Container className="w-3.5 h-3.5 text-violet-500" />} label="Containerlab (.clab.yml)" sub="Run the IP design as a lab" onClick={() => { onQuickExport('containerlab'); setOpenMenu(null); }} />
              <MenuBtn icon={<Waves className="w-3.5 h-3.5 text-orange-500" />} label="GNPy Optical Files (.zip)" sub="Check OSNR of the DWDM lines" onClick={() => { onQuickExport('gnpy'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileText className="w-3.5 h-3.5" />} label="Markdown LLD Report (.md)" sub="Git / Confluence report" onClick={() => { onQuickExport('md'); setOpenMenu(null); }} />
              <MenuBtn icon={<Globe className="w-3.5 h-3.5 text-sky-400" />} label="Standalone HTML Report" sub="Single-file interactive report" onClick={() => { onQuickExport('html'); setOpenMenu(null); }} />
              <div className="my-1 border-t border-slate-200 dark:border-[#24334b]" />
              <button
                onClick={() => { onOpenExport(); setOpenMenu(null); }}
                className="w-full px-3 py-1.5 text-start text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
              >
                All export options (4× PNG / JPEG)...
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onToggleTheme}
          className="p-1.5 text-white hover:bg-white/15 rounded-md transition-colors shrink-0"
          title={theme === 'dark' ? 'Switch to Print-Ready Light Mode' : 'Switch to CAD Dark Mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="relative max-md:hidden">
          <button onClick={() => setOpenMenu(openMenu === 'help' ? null : 'help')} aria-label="Help and language" title="Help and language" className="p-1.5 text-white hover:bg-white/15 rounded-md">
            <CircleHelp className="w-4 h-4" />
          </button>
          {openMenu === 'help' && (
            <div className="absolute end-0 top-10 w-60 py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              <MenuBtn icon={<Languages className="w-3.5 h-3.5" />} label={lang === 'ar' ? 'English' : 'العربية'} sub={lang === 'ar' ? 'Switch the interface to English' : 'تغيير لغة الواجهة إلى العربية'} onClick={() => { onToggleLang(); setOpenMenu(null); }} />
              <MenuBtn icon={<CircleHelp className="w-3.5 h-3.5" />} label="Guided Tour" sub="The main tools in one minute" onClick={() => { onTour(); setOpenMenu(null); }} />
              <MenuBtn icon={<Keyboard className="w-3.5 h-3.5" />} label="Keyboard Shortcuts" sub="Or press ?" onClick={() => { onShortcuts(); setOpenMenu(null); }} />
            </div>
          )}
        </div>

        {/* Phones: what does not fit in the bar */}
        <div className="relative md:hidden">
          <button onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')} aria-label="More" title="More" className="p-1.5 text-white hover:bg-white/15 rounded-md">
            <MoreVertical className="w-4 h-4" />
          </button>
          {openMenu === 'more' && (
            <div className="absolute end-0 top-10 w-64 max-h-[calc(100dvh-4rem)] overflow-y-auto py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              {([
                [<FolderOpen className="w-3.5 h-3.5" />, 'Projects', 'Open, create or duplicate', onOpenProjects],
                [<Save className="w-3.5 h-3.5" />, 'Save to a file', 'Keep a copy outside the browser', onSaveFile],
                [<LayoutTemplate className="w-3.5 h-3.5" />, 'Templates', '18 ready designs', onOpenTemplates],
                [<Wand2 className="w-3.5 h-3.5" />, 'Start Wizard', 'Build a first design', onOpenWizard],
                [<FileUp className="w-3.5 h-3.5" />, 'Import', 'Visio, PPTX, PDF, NetBox and more', onOpenImport],
                [<Zap className="w-3.5 h-3.5" />, 'Failure Simulation', 'See what is cut off', onFailureMode],
                [<Sparkles className="w-3.5 h-3.5" />, 'Auto-Layout', 'Tidy zones, nodes and links', onAutoLayout],
                [<Network className="w-3.5 h-3.5" />, 'Auto-IPAM', 'Unique addresses', onAutoIpam],
                [<CircleHelp className="w-3.5 h-3.5" />, 'Guided Tour', 'The main tools in one minute', onTour],
                [<Languages className="w-3.5 h-3.5" />, lang === 'ar' ? 'English' : 'العربية', lang === 'ar' ? 'Switch the interface to English' : 'تغيير لغة الواجهة إلى العربية', onToggleLang],
              ] as Array<[React.ReactNode, string, string, () => void]>).map(([icon, label, sub, run]) => (
                <MenuBtn key={label} icon={icon} label={label} sub={sub} onClick={() => { run(); setOpenMenu(null); }} />
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

const MenuBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  sub: string;
  onClick: () => void;
}> = ({ icon, label, sub, onClick }) => (
  <button
    onClick={onClick}
    className="w-full px-3 py-1.5 flex items-start gap-2.5 text-start hover:bg-slate-100 dark:hover:bg-[#1f2d45] transition-colors"
  >
    <span className="mt-0.5 text-slate-500 dark:text-slate-400 shrink-0">{icon}</span>
    <span className="min-w-0">
      <span className="block text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight">{label}</span>
      <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">{sub}</span>
    </span>
  </button>
);
