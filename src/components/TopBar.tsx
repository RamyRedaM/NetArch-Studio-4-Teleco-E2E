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
} from 'lucide-react';
import {
  ConditionalFormatting,
  ProjectMetadata,
  ThemeMode,
  ViewMode,
} from '../types/network';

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
  onToggleCondFormat: (key: keyof ConditionalFormatting) => void;
  onQuickExport: (fmt: 'pdf' | 'pptx' | 'json' | 'xml' | 'drawio' | 'png' | 'svg' | 'csv' | 'md' | 'html' | 'clipboard') => void;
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
  onToggleCondFormat,
  onQuickExport,
}) => {
  const [openMenu, setOpenMenu] = useState<'meta' | 'auto' | 'export' | null>(null);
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
      className="no-print h-12 shrink-0 flex items-center justify-between gap-4 px-3.5 bg-white dark:bg-[#111927] border-b border-slate-200 dark:border-[#24334b] z-40"
    >
      {/* 1) Brand + Editable Project Title */}
      <div className="relative flex items-center gap-3 min-w-0 shrink-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <div className="w-6 h-6 rounded-md bg-sky-600 flex items-center justify-center text-white font-bold text-xs tracking-tight">
            N
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            NetArch Studio Pro
          </span>
        </div>
        <span className="text-slate-300 dark:text-slate-700 select-none">/</span>
        <button
          onClick={() => setOpenMenu(openMenu === 'meta' ? null : 'meta')}
          className="group flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-[#1f2d45] transition-colors max-w-[200px] whitespace-nowrap"
          title="Edit project title & metadata"
        >
          <span className="truncate font-medium">{metadata.title}</span>
          <Pencil className="w-3 h-3 opacity-50 group-hover:opacity-100 shrink-0" />
        </button>
        <span
          data-testid="save-status"
          title={saveStatus === 'failed' ? 'Browser storage is full or blocked. Save to a file.' : 'Saved in this browser. Use Ctrl/Cmd + S to save to a file.'}
          className={`text-[11px] whitespace-nowrap ${saveStatus === 'failed' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}
        >
          {saveStatus === 'failed' ? 'Not saved' : saveStatus === 'saving' ? 'Saving...' : 'Saved'}
        </span>

        {openMenu === 'meta' && (
          <div className="absolute top-11 left-0 w-80 p-4 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50 space-y-3">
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
      <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] shrink-0">
        {(['HLD', 'LLD'] as ViewMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => onSetViewMode(mode)}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === mode
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
            title={mode === 'HLD' ? 'High-Level Design view (clean topology & planes)' : 'Low-Level Design view (IPs, VLANs, ports, MTU, specs)'}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* 3–7) Clean Action Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenProjects}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          Projects
        </button>
        <button
          onClick={onSaveFile}
          title="Save to a file (Ctrl/Cmd + S)"
          aria-label="Save to a file"
          className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenTemplates}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <LayoutTemplate className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          Templates
        </button>

        <button
          onClick={onOpenImport}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FileUp className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          Import
        </button>

        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'auto' ? null : 'auto')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            Automate
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>
          {openMenu === 'auto' && (
            <div className="absolute right-0 top-10 w-64 py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              <MenuBtn icon={<Network className="w-3.5 h-3.5" />} label="Auto-IPAM CIDR Plan" sub="Conflict-free IPv4/v6 & /31 links" onClick={() => { onAutoIpam(); setOpenMenu(null); }} />
              <MenuBtn icon={<Layers className="w-3.5 h-3.5" />} label="Auto-VLAN & VRF Plan" sub="Standard telecom plane VRFs" onClick={() => { onAutoVlanVrf(); setOpenMenu(null); }} />
              <MenuBtn icon={<GitBranch className="w-3.5 h-3.5" />} label="Geo-HA Pair Duplicator" sub="Clone selected into 1+1 HA pair" onClick={() => { onGeoHa(); setOpenMenu(null); }} />
              <MenuBtn icon={<Sparkles className="w-3.5 h-3.5" />} label="E2E 6-Column Auto-Layout" sub="Arrange RAN → Transport → Core → IMS" onClick={() => { onAutoLayout(); setOpenMenu(null); }} />
              <MenuBtn icon={<History className="w-3.5 h-3.5" />} label="Save Version Milestone" sub="Snapshot for visual diff" onClick={() => { onSaveMilestone(); setOpenMenu(null); }} />
              <div className="my-1.5 border-t border-slate-200 dark:border-[#24334b]" />
              <div className="px-3 py-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <SlidersHorizontal className="w-3 h-3" /> Conditional Formatting
              </div>
              {([
                ['highlightSpof', 'Highlight SPOF (Single)'],
                ['highlightMtu', 'Highlight MTU < 1550B'],
                ['highlightLifecycle', 'Lifecycle Badges (New/Swap)'],
                ['highlightUtilization', 'High Utilization (>80%)'],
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
            </div>
          )}
        </div>

        <button
          onClick={onToggleValidation}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            errorCount > 0
              ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
              : warningCount > 0
              ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
          }`}
          title="Open Standards Compliance panel (3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, MEF)"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {errorCount > 0
            ? `Validate · ${errorCount} err`
            : warningCount > 0
            ? `Validate · ${warningCount} warn`
            : 'Validate · Pass'}
        </button>

        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>
          {openMenu === 'export' && (
            <div className="absolute right-0 top-10 w-64 py-1.5 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl z-50">
              <MenuBtn icon={<Presentation className="w-3.5 h-3.5 text-orange-500" />} label="PowerPoint (.pptx)" sub="Cover + HLD + LLD + table" onClick={() => { onQuickExport('pptx'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileText className="w-3.5 h-3.5 text-red-500" />} label="Multi-Page PDF (.pdf)" sub="A4 landscape + audit sheet" onClick={() => { onQuickExport('pdf'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileCode2 className="w-3.5 h-3.5 text-sky-500" />} label="NetArch XML (.xml)" sub="Lossless topology XML" onClick={() => { onQuickExport('xml'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileCode2 className="w-3.5 h-3.5 text-indigo-400" />} label="Draw.io XML (.drawio.xml)" sub="diagrams.net compatible" onClick={() => { onQuickExport('drawio'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileJson className="w-3.5 h-3.5 text-emerald-500" />} label="Project JSON (.netarch.json)" sub="Full archive & milestones" onClick={() => { onQuickExport('json'); setOpenMenu(null); }} />
              <div className="my-1 border-t border-slate-200 dark:border-[#24334b]" />
              <MenuBtn icon={<FileImage className="w-3.5 h-3.5 text-pink-500" />} label="High-DPI PNG (2×)" sub="Sharp slide-ready raster" onClick={() => { onQuickExport('png'); setOpenMenu(null); }} />
              <MenuBtn icon={<Copy className="w-3.5 h-3.5" />} label="Copy PNG to Clipboard" sub="Ctrl+Shift+C instant paste" onClick={() => { onQuickExport('clipboard'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileImage className="w-3.5 h-3.5 text-teal-500" />} label="Vector SVG (.svg)" sub="Infinite resolution vector" onClick={() => { onQuickExport('svg'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />} label="BOM & IP Plan (.csv)" sub="Excel / NetBox friendly" onClick={() => { onQuickExport('csv'); setOpenMenu(null); }} />
              <MenuBtn icon={<FileText className="w-3.5 h-3.5" />} label="Markdown LLD Report (.md)" sub="Git / Confluence report" onClick={() => { onQuickExport('md'); setOpenMenu(null); }} />
              <MenuBtn icon={<Globe className="w-3.5 h-3.5 text-sky-400" />} label="Standalone Offline HTML" sub="Single-file interactive report" onClick={() => { onQuickExport('html'); setOpenMenu(null); }} />
              <div className="my-1 border-t border-slate-200 dark:border-[#24334b]" />
              <button
                onClick={() => { onOpenExport(); setOpenMenu(null); }}
                className="w-full px-3 py-1.5 text-left text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
              >
                All export options (4× PNG / JPEG)...
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onToggleTheme}
          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45] rounded-md transition-colors shrink-0"
          title={theme === 'dark' ? 'Switch to Print-Ready Light Mode' : 'Switch to CAD Dark Mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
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
    className="w-full px-3 py-1.5 flex items-start gap-2.5 text-left hover:bg-slate-100 dark:hover:bg-[#1f2d45] transition-colors"
  >
    <span className="mt-0.5 text-slate-500 dark:text-slate-400 shrink-0">{icon}</span>
    <span className="min-w-0">
      <span className="block text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight">{label}</span>
      <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">{sub}</span>
    </span>
  </button>
);
