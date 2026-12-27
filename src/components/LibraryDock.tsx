import React, { useMemo, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Search, Star, Trash2, Bookmark } from 'lucide-react';
import { DomainGroup, ElementDefinition, ScratchpadItem, ThemeMode, VisualStyle } from '../types/network';
import { DOMAIN_GROUPS, ELEMENT_LIBRARY, searchElements } from '../data/library';
import { getElementSvgMarkup } from '../data/svgIcons';

interface LibraryDockProps {
  open: boolean;
  onToggleOpen: () => void;
  theme: ThemeMode;
  visualStyle: VisualStyle;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  scratchpad: ScratchpadItem[];
  onRemoveScratchpad: (id: string) => void;
  onInsertElement: (el: ElementDefinition) => void;
  onInsertScratchpad: (item: ScratchpadItem) => void;
  onStartDragElement: (el: ElementDefinition, e?: React.DragEvent) => void;
}

export const LibraryDock: React.FC<LibraryDockProps> = ({
  open,
  onToggleOpen,
  theme,
  visualStyle,
  favorites,
  onToggleFavorite,
  scratchpad,
  onRemoveScratchpad,
  onInsertElement,
  onInsertScratchpad,
  onStartDragElement,
}) => {
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<DomainGroup>('All');
  const [hovered, setHovered] = useState<ElementDefinition | null>(null);
  const [scratchOpen, setScratchOpen] = useState(true);

  const filtered = useMemo(() => searchElements(query, domain), [query, domain]);

  const favItems = useMemo(
    () => ELEMENT_LIBRARY.filter((e) => favorites.includes(e.id)),
    [favorites]
  );

  if (!open) {
    return (
      <div className="no-print w-10 shrink-0 flex flex-col items-center py-2.5 bg-white dark:bg-[#111927] border-e border-slate-200 dark:border-[#24334b]">
        <button
          onClick={onToggleOpen}
          className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
          title="Open Element Library ([)"
          aria-label="Open element library"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <aside data-tour="library" className="no-print max-md:absolute max-md:inset-y-0 max-md:start-0 max-md:z-40 max-md:shadow-2xl w-[276px] max-w-[88vw] shrink-0 flex flex-col bg-white dark:bg-[#111927] border-e border-slate-200 dark:border-[#24334b] h-full min-h-0 md:relative z-20">
      {/* Header + Search */}
      <div className="p-2.5 border-b border-slate-200 dark:border-[#24334b] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Element Library · <span className="font-mono-tab text-slate-500 dark:text-slate-400">{ELEMENT_LIBRARY.length}</span>
          </span>
          <button
            onClick={onToggleOpen}
            className="p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
            title="Collapse Library ([)"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search elements, SDO, alias... (/)"
            className="w-full ps-8 pe-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
          />
        </div>

        {/* Domain Filter Tabs */}
        <div className="flex flex-wrap gap-1">
          {DOMAIN_GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => setDomain(g)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                domain === g
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-[#172235] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#1f2d45]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Stencils */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 min-h-0">
        {/* Favorites & Personal Scratchpad */}
        {(scratchpad.length > 0 || favItems.length > 0) && !query && (
          <div className="border-b border-slate-200 dark:border-[#24334b] pb-2.5">
            <button
              onClick={() => setScratchOpen(!scratchOpen)}
              className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              <span className="flex items-center gap-1.5">
                <Bookmark className="w-3 h-3 text-sky-500" />
                Scratchpad &amp; Favorites ({scratchpad.length + favItems.length})
              </span>
              <span className="text-slate-400">{scratchOpen ? '−' : '+'}</span>
            </button>
            {scratchOpen && (
              <div className="grid grid-cols-2 gap-1.5">
                {scratchpad.map((sp) => (
                  <div
                    key={sp.id}
                    onClick={() => onInsertScratchpad(sp)}
                    className="group relative px-2 py-1.5 rounded-md border border-slate-200 dark:border-[#24334b] bg-slate-50 dark:bg-[#172235] hover:border-sky-500 cursor-pointer flex items-center justify-between gap-1"
                  >
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">{sp.label}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveScratchpad(sp.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-400 shrink-0"
                      title="Remove from Scratchpad"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {favItems.map((el) => (
                  <StencilCard
                    key={`fav-${el.id}`}
                    el={el}
                    isFav
                    isDark={theme === 'dark'}
                    isometric={visualStyle === '2.5d'}
                    onToggleFavorite={onToggleFavorite}
                    onInsert={onInsertElement}
                    onStartDrag={onStartDragElement}
                    onHover={setHovered}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Filtered Elements Grid */}
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 flex items-center justify-between">
            <span>{domain === 'All' ? 'All Categories' : domain}</span>
            <span className="font-mono-tab">{filtered.length}</span>
          </div>
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching elements for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {filtered.map((el) => (
                <StencilCard
                  key={el.id}
                  el={el}
                  isFav={favorites.includes(el.id)}
                  isDark={theme === 'dark'}
                  isometric={visualStyle === '2.5d'}
                  onToggleFavorite={onToggleFavorite}
                  onInsert={onInsertElement}
                  onStartDrag={onStartDragElement}
                  onHover={setHovered}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hover Info Card */}
      {hovered && (
        <div className="absolute start-[282px] bottom-10 w-64 p-3 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl pointer-events-none z-50">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{hovered.label}</div>
          <div className="text-[11px] text-sky-600 dark:text-sky-400 font-mono-tab mt-0.5">{hovered.standardRef}</div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 leading-snug">{hovered.plainEnglishRole}</p>
          {hovered.typicalInterfaces.length > 0 && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono-tab">
              Interfaces: {hovered.typicalInterfaces.slice(0, 4).join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Subtle Footer Hint */}
      <div className="px-2.5 py-2 border-t border-slate-200 dark:border-[#24334b] text-[10.5px] text-slate-500 dark:text-slate-400">
        <span className="pointer-coarse:hidden">Drag any item onto canvas · Double-click to insert</span>
        <span className="hidden pointer-coarse:inline">Tap an item to insert it</span>
      </div>
    </aside>
  );
};

const StencilCard: React.FC<{
  el: ElementDefinition;
  isFav: boolean;
  isDark: boolean;
  isometric: boolean;
  onToggleFavorite: (id: string) => void;
  onInsert: (el: ElementDefinition) => void;
  onStartDrag: (el: ElementDefinition, e?: React.DragEvent) => void;
  onHover: (el: ElementDefinition | null) => void;
}> = ({ el, isFav, isDark, isometric, onToggleFavorite, onInsert, onStartDrag, onHover }) => {
  const svgMarkup = useMemo(
    () => getElementSvgMarkup(el.iconKey, el.accentColor, el.shortCode, isometric, isDark),
    [el.iconKey, el.accentColor, el.shortCode, isometric, isDark]
  );

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/netarch-element', el.id);
        e.dataTransfer.effectAllowed = 'copy';
        onStartDrag(el, e);
      }}
      onDragEnd={() => onHover(null)}
      onDoubleClick={() => onInsert(el)}
      onClick={() => window.matchMedia('(pointer: coarse)').matches && onInsert(el)}
      onMouseEnter={() => onHover(el)}
      onMouseLeave={() => onHover(null)}
      className="group relative flex flex-col items-center p-1.5 rounded-lg border border-slate-200/80 dark:border-[#24334b] bg-slate-50/70 dark:bg-[#0b111c]/60 hover:bg-white dark:hover:bg-[#172235] hover:border-sky-500/70 cursor-grab active:cursor-grabbing transition-colors"
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(el.id);
        }}
        className={`absolute top-1 end-1 p-0.5 rounded transition-opacity ${
          isFav ? 'opacity-100 text-amber-400' : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-amber-400'
        }`}
        title={isFav ? 'Remove favorite' : 'Pin to favorites'}
      >
        <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
      </button>
      <div
        className="w-11 h-11 shrink-0 pointer-events-none"
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      <span className="mt-1 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 text-center leading-tight line-clamp-1 w-full">
        {el.label}
      </span>
    </div>
  );
};
