import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  Copy,
  PencilLine,
  Trash2,
} from 'lucide-react';
import { ArrangeMode } from '../engine/edit';

const MODES: Array<{ id: ArrangeMode; title: string; icon: React.ReactNode; min: number }> = [
  { id: 'left', title: 'Align left', icon: <AlignStartVertical className="w-4 h-4" />, min: 2 },
  { id: 'center', title: 'Align centres', icon: <AlignCenterVertical className="w-4 h-4" />, min: 2 },
  { id: 'right', title: 'Align right', icon: <AlignEndVertical className="w-4 h-4" />, min: 2 },
  { id: 'top', title: 'Align top', icon: <AlignStartHorizontal className="w-4 h-4" />, min: 2 },
  { id: 'middle', title: 'Align middles', icon: <AlignCenterHorizontal className="w-4 h-4" />, min: 2 },
  { id: 'bottom', title: 'Align bottom', icon: <AlignEndHorizontal className="w-4 h-4" />, min: 2 },
  { id: 'spread-x', title: 'Space evenly across', icon: <AlignHorizontalSpaceBetween className="w-4 h-4" />, min: 3 },
  { id: 'spread-y', title: 'Space evenly down', icon: <AlignVerticalSpaceBetween className="w-4 h-4" />, min: 3 },
];
const btn = 'p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2d45] disabled:opacity-35 disabled:pointer-events-none';
const rule = <div className="w-px h-5 bg-slate-200 dark:bg-[#24334b] mx-1" />;

/** Appears when two or more nodes are selected. */
export const SelectionBar: React.FC<{
  count: number;
  onArrange: (mode: ArrangeMode) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}> = ({ count, onArrange, onEdit, onDuplicate, onDelete }) => (
  <div
    data-ui-overlay="true"
    data-testid="selection-bar"
    className="no-print absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-2 py-1 rounded-xl bg-white/95 dark:bg-[#111927]/95 backdrop-blur border border-slate-200 dark:border-[#24334b] shadow-lg"
  >
    <span className="px-1.5 text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">{count} selected</span>
    {rule}
    {MODES.map((m) => (
      <button key={m.id} title={m.title} aria-label={m.title} disabled={count < m.min} onClick={() => onArrange(m.id)} className={btn}>{m.icon}</button>
    ))}
    {rule}
    <button title="Edit all selected" onClick={onEdit} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-sky-600 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#1f2d45] whitespace-nowrap">
      <PencilLine className="w-3.5 h-3.5" /> Edit all
    </button>
    <button title="Duplicate (Ctrl/Cmd + D)" aria-label="Duplicate" onClick={onDuplicate} className={btn}><Copy className="w-4 h-4" /></button>
    <button title="Delete" aria-label="Delete" onClick={onDelete} className={`${btn} hover:text-red-500`}><Trash2 className="w-4 h-4" /></button>
  </div>
);
