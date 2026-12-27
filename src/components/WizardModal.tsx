import React, { useMemo, useState } from 'react';
import { CanvasGraph } from '../types/network';
import { buildDesign, designName, TECHNOLOGIES, WizardAnswers } from '../engine/wizard';
import { ModalShell } from './Modals';

const pill = (on: boolean) =>
  `px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${on ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 dark:border-[#354b6e] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'}`;

/** Asks a few questions and builds a complete first design. */
export const WizardModal: React.FC<{ onClose: () => void; onCreate: (g: CanvasGraph, name: string) => void }> = ({ onClose, onCreate }) => {
  const [a, setA] = useState<WizardAnswers>({ technology: '5g-sa', sites: 3, redundant: true, coreSites: 1, voice: false, vendor: '' });
  const set = (p: Partial<WizardAnswers>) => setA((v) => ({ ...v, ...p }));
  const tech = TECHNOLOGIES.find((t) => t.id === a.technology)!;
  const design = useMemo(() => buildDesign(a), [a]);

  return (
    <ModalShell title="Start wizard" onClose={onClose}>
      <div className="space-y-4 text-xs text-slate-700 dark:text-slate-200">
        <fieldset>
          <legend className="font-semibold mb-1.5">What are you designing?</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {TECHNOLOGIES.map((t) => (
              <button
                key={t.id}
                onClick={() => set({ technology: t.id })}
                aria-pressed={a.technology === t.id}
                className={`p-2.5 rounded-lg border text-left ${a.technology === t.id ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 ring-1 ring-violet-600' : 'border-slate-200 dark:border-[#354b6e] hover:border-violet-400'}`}
              >
                <span className="block font-semibold text-slate-900 dark:text-slate-100">{t.label}</span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">{t.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-3">
          <span className="font-semibold w-28 shrink-0">{tech.siteWord}</span>
          <input type="range" min={1} max={12} value={a.sites} onChange={(e) => set({ sites: Number(e.target.value) })} className="flex-1 accent-violet-600" />
          <span className="w-6 text-right font-mono-tab font-semibold">{a.sites}</span>
        </label>
        <div className="flex items-center gap-3">
          <span className="font-semibold w-28 shrink-0">Redundancy</span>
          <div className="flex gap-1.5">
            <button className={pill(!a.redundant)} aria-pressed={!a.redundant} onClick={() => set({ redundant: false })}>Single</button>
            <button className={pill(a.redundant)} aria-pressed={a.redundant} onClick={() => set({ redundant: true })}>1+1, two paths</button>
          </div>
        </div>
        {tech.core && (
          <div className="flex items-center gap-3">
            <span className="font-semibold w-28 shrink-0">Core sites</span>
            <div className="flex gap-1.5">
              <button className={pill(a.coreSites === 1)} aria-pressed={a.coreSites === 1} onClick={() => set({ coreSites: 1 })}>One</button>
              <button className={pill(a.coreSites === 2)} aria-pressed={a.coreSites === 2} onClick={() => set({ coreSites: 2 })}>Two, geo-redundant</button>
            </div>
          </div>
        )}
        {tech.voice && (
          <label className="flex items-center gap-3 cursor-pointer">
            <span className="font-semibold w-28 shrink-0">Voice</span>
            <input type="checkbox" checked={a.voice} onChange={(e) => set({ voice: e.target.checked })} className="accent-violet-600 w-4 h-4" />
            <span>{a.technology === '4g' ? 'Add IMS for VoLTE' : 'Add IMS for VoNR'}</span>
          </label>
        )}
        <label className="flex items-center gap-3">
          <span className="font-semibold w-28 shrink-0">Main vendor</span>
          <input
            value={a.vendor}
            onChange={(e) => set({ vendor: e.target.value })}
            placeholder="Optional"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] focus:outline-none focus:border-violet-500"
          />
        </label>
        <div className="pt-3 border-t border-slate-200 dark:border-[#24334b] flex items-center justify-between gap-3 flex-wrap">
          <span className="text-slate-500 dark:text-slate-400" data-testid="wizard-count">
            {design.nodes.length} nodes and {design.links.length} links. This replaces the canvas, and you can undo it.
          </span>
          <button onClick={() => onCreate(design, designName(a))} className="px-4 py-2 rounded-md bg-violet-700 hover:bg-violet-800 text-white font-semibold">
            Create design
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
