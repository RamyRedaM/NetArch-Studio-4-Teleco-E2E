import React, { useMemo, useState } from 'react';
import { CanvasGraph } from '../types/network';
import { arrangeRacks, buildRacks, isHardware, RACK_UNITS } from '../engine/rack';

const UNIT = 15;

/** Front view of every rack: each element stands at its start unit with its real height. */
export const RackView: React.FC<{
  graph: CanvasGraph;
  onFocus: (ids: string[]) => void;
  onArrange: (g: CanvasGraph) => void;
}> = ({ graph, onFocus, onArrange }) => {
  const [software, setSoftware] = useState(true);
  const racks = useMemo(() => buildRacks(graph, software), [graph, software]);
  const problems = racks.reduce((s, r) => s + r.problems, 0);
  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={software} onChange={(e) => setSoftware(e.target.checked)} className="accent-sky-500" />
          Show software functions (dashed, take no space)
        </label>
        {problems > 0 && (
          <>
            <span className="font-semibold text-red-600 dark:text-red-400" data-testid="rack-problems">{problems} elements overlap or do not fit</span>
            <button onClick={() => onArrange(arrangeRacks(graph))} className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-semibold">
              Move to Free Units
            </button>
          </>
        )}
        <span className="text-slate-500 dark:text-slate-400">Set the site, data center, rack, start unit and height in the Inspector.</span>
      </div>
      {racks.length === 0 && <div className="py-6 text-xs text-slate-500">No equipment assigned</div>}
      <div className="flex gap-6 items-start overflow-x-auto pb-2">
        {racks.map((r) => (
          <div key={r.key} className="w-64 shrink-0" data-rack={r.key}>
            <div translate="no" className="text-[11px] font-semibold font-mono-tab text-slate-700 dark:text-slate-200 truncate" title={r.key}>{r.key}</div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mb-1.5">{r.usedUnits} of 42 units used</div>
            <div dir="ltr" className="relative border-2 border-slate-300 dark:border-[#354b6e] rounded bg-slate-50 dark:bg-[#0b111c]" style={{ height: RACK_UNITS * UNIT + 4 }}>
              {Array.from({ length: RACK_UNITS }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-b border-slate-200/70 dark:border-[#1c2940] text-[9px] leading-[14px] ps-1 font-mono-tab text-slate-400" style={{ top: (RACK_UNITS - 1 - i) * UNIT, height: UNIT }}>
                  {i + 1}
                </div>
              ))}
              {r.items.map((i) => {
                const top = Math.min(RACK_UNITS, Math.max(i.height, i.bottom + i.height - 1));
                const hardware = isHardware(i.node);
                return (
                  <button
                    key={i.node.id}
                    data-rack-item={i.node.name}
                    data-problem={i.problem || undefined}
                    onClick={() => onFocus([i.node.id])}
                    title={`${i.node.name}: U${i.bottom}${i.height > 1 ? `-U${i.bottom + i.height - 1}` : ''}, ${i.height}U`}
                    style={{ top: (RACK_UNITS - top) * UNIT + 1, height: Math.min(RACK_UNITS, i.height) * UNIT - 2, left: `calc(20px + (100% - 24px) * ${i.lane / i.lanes})`, width: `calc((100% - 24px) / ${i.lanes} - 2px)` }}
                    className={`absolute flex items-center justify-between gap-1 px-1.5 rounded-sm border text-[10px] leading-none overflow-hidden ${
                      i.problem
                        ? 'bg-red-100 dark:bg-red-950 border-red-500 text-red-800 dark:text-red-200'
                        : hardware
                        ? 'bg-white dark:bg-[#1f2d45] border-slate-400 dark:border-[#4a648f] text-slate-800 dark:text-slate-100'
                        : 'bg-sky-50 dark:bg-[#101c2f] border-dashed border-sky-400/70 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span translate="no" className="truncate font-medium">{i.node.name}</span>
                    <span className="font-mono-tab shrink-0">{i.height}U</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
