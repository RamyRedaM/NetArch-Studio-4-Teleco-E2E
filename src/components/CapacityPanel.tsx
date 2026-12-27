import React, { useMemo } from 'react';
import { applyCapacity, calculate, CapacityInputs, checkLinks, DEFAULT_CAPACITY, linkFor, RESOURCE_BLOCKS } from '../engine/capacity';
import { CanvasGraph } from '../types/network';

interface Props {
  graph: CanvasGraph;
  inputs: CapacityInputs;
  onChange: (i: CapacityInputs) => void;
  onApply: (g: CanvasGraph) => void;
  onFocus: (ids: string[]) => void;
}

const show = (g: number) => (g >= 100 ? g.toFixed(0) : g >= 10 ? g.toFixed(1) : g.toFixed(2));
const speed = (g: number) => {
  const { speed: s, count } = linkFor(g);
  return `${count > 1 ? `${count}x ` : ''}${s}G`;
};

/** Traffic in, link and UPF sizes out. All assumptions can be changed and are saved with the project. */
export const CapacityPanel: React.FC<Props> = ({ graph, inputs: i, onChange, onApply, onFocus }) => {
  const r = useMemo(() => calculate(i), [i]);
  const checks = useMemo(() => checkLinks(graph, r), [graph, r]);
  const name = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.name])), [graph.nodes]);
  const small = checks.filter((c) => !c.ok).length;
  const changed = JSON.stringify(i) !== JSON.stringify(DEFAULT_CAPACITY);

  const field = (k: keyof CapacityInputs, label: string, unit: string, min: number, max: number, step = 1) => (
    <label key={k} className="flex items-center justify-between gap-2">
      <span className="text-slate-600 dark:text-slate-300">{label}</span>
      <span className="flex items-center gap-1 shrink-0">
        <input
          type="number"
          name={k}
          min={min}
          max={max}
          step={step}
          value={i[k]}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange({ ...i, [k]: Math.min(max, Math.max(min, v)) });
          }}
          className="w-24 px-1.5 py-0.5 text-end font-mono-tab rounded bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] focus:outline-none focus:border-violet-500"
        />
        <span className="w-9 text-[11px] text-slate-500 dark:text-slate-400">{unit}</span>
      </span>
    </label>
  );
  const row = (label: string, value: string, advice: string, hint: string) => (
    <tr className="border-b border-slate-100 dark:border-[#1c2940]" title={hint}>
      <td className="py-1 pe-3 text-slate-600 dark:text-slate-300">{label}</td>
      <td className="py-1 pe-3 text-end font-mono-tab whitespace-nowrap">{value}</td>
      <td className="py-1 text-end font-mono-tab font-semibold text-violet-700 dark:text-violet-300 whitespace-nowrap">{advice}</td>
    </tr>
  );

  return (
    <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1.35fr_1fr_1.35fr] gap-x-7 gap-y-4 text-xs">
      <section>
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">Your assumptions</h3>
          {changed && <button onClick={() => onChange(DEFAULT_CAPACITY)} className="text-[11px] text-violet-700 dark:text-violet-300 hover:underline">Reset</button>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
          {field('subscribers', 'Subscribers', '', 1, 1e9, 1000)}
          {field('gbPerMonth', 'Data each', 'GB/mo', 0.01, 10000)}
          {field('busyHourPct', 'Busy hour share', '%', 1, 100)}
          {field('peakFactor', 'Peak over average', 'x', 1, 10, 0.1)}
          {field('cellsPerSite', 'Cells per site', '', 1, 24)}
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-slate-300">Carrier</span>
            <span className="flex items-center gap-1 shrink-0">
              <select name="bandwidthMhz" value={i.bandwidthMhz} onChange={(e) => onChange({ ...i, bandwidthMhz: Number(e.target.value) })} className="w-24 px-1.5 py-0.5 text-end font-mono-tab rounded bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b]">
                {Object.keys(RESOURCE_BLOCKS).map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <span className="w-9 text-[11px] text-slate-500 dark:text-slate-400">MHz</span>
            </span>
          </label>
          {field('layers', 'Downlink layers', '', 1, 32)}
          {field('averageCellPct', 'Average cell load', '%', 1, 100)}
          {field('overheadPct', 'Tunnel overhead', '%', 0, 100)}
          {field('maxLoadPct', 'Highest load', '%', 10, 100)}
          {field('upfGbps', 'One UPF', 'Gbps', 1, 10000)}
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">The starting values are examples, not a forecast. Replace them with your own traffic figures. Radio: 30 kHz spacing, 256QAM, 75% downlink TDD.</p>
      </section>

      <section>
        <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">Result</h3>
        <table className="w-full" data-testid="capacity-result">
          <tbody>
            {row('Busy hour traffic', `${show(r.averageGbps)} Gbps`, '', 'Subscribers x data per month / 30 days x busy hour share')}
            {row('Peak traffic', `${show(r.peakGbps)} Gbps`, '', 'Busy hour traffic x peak over average')}
            {row('One cell, peak', `${show(r.cellPeakGbps)} Gbps`, '', '3GPP TS 38.306, 4.1.2')}
            {row('Fronthaul 7.2x, per cell', `${show(r.fronthaulGbps)} Gbps`, speed(r.fronthaulGbps), 'Resource blocks x layers x 9-bit block floating point, with headers')}
            {row('Backhaul, per site', `${show(r.backhaulGbps)} Gbps`, speed(r.backhaulGbps), 'One cell at peak, or all cells at average load, with overhead and headroom')}
            {row('N3, all UPFs', `${show(r.coreGbps)} Gbps`, speed(r.coreGbps), 'Peak traffic with overhead and headroom')}
            {row('N6, all UPFs', `${show(r.n6Gbps)} Gbps`, speed(r.n6Gbps), 'Peak traffic with headroom')}
            {row('UPFs needed', '', String(r.upfs), 'Peak traffic / one UPF at the highest load. Add spare units for redundancy.')}
          </tbody>
        </table>
      </section>

      <section className="md:col-span-2 xl:col-span-1">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">Links on this canvas</h3>
          {checks.length > 0 && (
            <button onClick={() => onApply(applyCapacity(graph, checks, i))} className="px-2.5 py-1 rounded-md bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-semibold">
              {small ? 'Raise small links and set load' : 'Set link load'}
            </button>
          )}
        </div>
        {checks.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">No fronthaul, backhaul, N3 or N6 link was recognised on this canvas.</p>
        ) : (
          <table className="w-full">
            <tbody>
              {checks.map((c) => (
                <tr key={c.link.id} onClick={() => onFocus([c.link.id])} className="border-b border-slate-100 dark:border-[#1c2940] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#172235]">
                  <td className="py-1 pe-2">{c.kind}</td>
                  <td className="py-1 pe-2 truncate max-w-40" translate="no">{name.get(c.link.sourceId)} to {name.get(c.link.targetId)}</td>
                  <td className="py-1 pe-2 text-end font-mono-tab whitespace-nowrap">{show(c.neededGbps)} / {c.link.capacity}</td>
                  <td className={`py-1 text-end font-semibold whitespace-nowrap ${c.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{c.ok ? 'Fits' : c.drawnGbps === null ? 'Unknown' : 'Too small'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
};
