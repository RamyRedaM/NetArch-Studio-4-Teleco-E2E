import React, { useEffect, useLayoutEffect, useState } from 'react';
import { X } from 'lucide-react';

const STEPS: Array<{ target: string; title: string; text: string }> = [
  { target: 'library', title: 'Element library', text: 'Drag any of 168 elements onto the canvas, or double-click one to insert it. Search with the / key.' },
  { target: 'toolbar', title: 'Canvas tools', text: 'Select, pan, connect, add zones and notes, tidy the layout, or simulate a failure with the lightning button.' },
  { target: 'mode', title: 'HLD and LLD', text: 'One design, two views. HLD shows a clean topology. LLD adds addresses, VLANs, capacity and MTU.' },
  { target: 'automate', title: 'Automate', text: 'Open the start wizard for a first design, plan addresses and VLANs, or arrange the canvas in one click.' },
  { target: 'validate', title: 'Validation', text: 'Your design is checked against the standards while you work. Click here to see the findings and fix them.' },
  { target: 'tray', title: 'Engineering tabs', text: 'IP plan, link matrix, bill of materials, capacity, call flows, racks and versions are all here.' },
  { target: 'export', title: 'Export', text: 'Create PowerPoint, PDF, NetBox, Containerlab, GNPy and other files. Nothing leaves your computer.' },
];

/** Points at the main parts of the screen, one after the other. */
export const Tour: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const visible = (i: number) => {
    const el = document.querySelector(`[data-tour="${STEPS[i].target}"]`);
    const r = el?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : null;
  };
  const [steps] = useState(() => STEPS.map((_, i) => i).filter((i) => visible(i)));
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const step = STEPS[steps[at]];

  useLayoutEffect(() => {
    const place = () => setBox(visible(steps[at]));
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [at, steps]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Enter' || e.key === 'ArrowRight') setAt((v) => Math.min(steps.length - 1, v + 1));
      else if (e.key === 'ArrowLeft') setAt((v) => Math.max(0, v - 1));
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, steps.length]);

  if (!step || !box) return null;
  const W = Math.min(320, window.innerWidth - 24);
  const H = 176;
  const below = box.bottom + H + 16 < window.innerHeight;
  const above = box.top - H - 16 > 0;
  const top = below ? box.bottom + 12 : above ? box.top - H - 12 : Math.max(12, Math.min(window.innerHeight - H - 12, box.top + 60));
  const beside = !below && !above;
  const wanted = beside ? (box.right + W + 16 < window.innerWidth ? box.right + 12 : box.left - W - 12) : box.left + box.width / 2 - W / 2;
  const left = Math.max(12, Math.min(window.innerWidth - W - 12, wanted));

  return (
    <div className="no-print fixed inset-0 z-[70]" role="dialog" aria-label="Guided tour" data-testid="tour">
      <div
        className="absolute rounded-xl ring-2 ring-violet-400 pointer-events-none"
        style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8, boxShadow: '0 0 0 9999px rgba(11,17,28,0.62)' }}
      />
      <div style={{ left, top, width: W, minHeight: H }} className="absolute flex flex-col p-4 rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</h2>
          <button onClick={onClose} title="Close tour" className="p-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"><X className="w-4 h-4" /></button>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 flex-1">{step.text}</p>
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="font-mono-tab text-slate-500 dark:text-slate-400" dir="ltr">{at + 1} / {steps.length}</span>
          <span className="flex gap-1.5">
            {at > 0 && <button onClick={() => setAt(at - 1)} className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-[#354b6e] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">Back</button>}
            <button autoFocus onClick={() => (at + 1 < steps.length ? setAt(at + 1) : onClose())} className="px-3 py-1.5 rounded-md bg-violet-700 hover:bg-violet-800 text-white font-semibold">
              {at + 1 < steps.length ? 'Next' : 'Finish'}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
};
