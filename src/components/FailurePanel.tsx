import React, { useMemo } from 'react';
import { RotateCcw, X, Zap } from 'lucide-react';
import { isRtl } from '../i18n';
import { CanvasGraph } from '../types/network';
import { Failure, FailureImpact, weakPoints } from '../engine/failure';

interface Props {
  graph: CanvasGraph;
  failure: Failure;
  impact: FailureImpact;
  onChange: (f: Failure) => void;
  onClose: () => void;
}

/** Results of the failure simulation. The design itself is never changed. */
export const FailurePanel: React.FC<Props> = ({ graph, failure, impact, onChange, onClose }) => {
  const nodeName = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.name])), [graph.nodes]);
  const linkName = useMemo(
    () => new Map(graph.links.map((l) => [l.id, `${nodeName.get(l.sourceId)} to ${nodeName.get(l.targetId)} (${l.interfaceName})`])),
    [graph.links, nodeName]
  );
  const weak = useMemo(() => weakPoints(graph), [graph]);
  const failed = [...failure.nodes.map((id) => nodeName.get(id)), ...failure.links.map((id) => linkName.get(id))].filter(Boolean);
  const total = graph.nodes.length;

  return (
    <div
      data-ui-overlay="true"
      data-testid="failure-panel"
      dir={isRtl() ? 'rtl' : 'ltr'}
      className="no-print absolute z-30 inset-x-2 bottom-24 max-h-[38%] md:inset-x-auto md:bottom-auto md:top-14 md:right-3 md:w-72 md:max-h-[calc(100%-8.5rem)] flex flex-col rounded-xl bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#354b6e] shadow-xl text-xs"
    >
      <div className="px-3 py-2 flex items-center justify-between border-b border-slate-200 dark:border-[#24334b]">
        <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
          <Zap className="w-3.5 h-3.5 text-red-500" /> Failure simulation
        </span>
        <span className="flex items-center gap-1">
          {failed.length > 0 && (
            <button onClick={() => onChange({ nodes: [], links: [] })} title="Restore everything" className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={onClose} title="Close failure simulation" className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">
            <X className="w-3.5 h-3.5" />
          </button>
        </span>
      </div>
      <div className="p-3 space-y-3 overflow-y-auto text-slate-700 dark:text-slate-200">
        {failed.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Click a node, a link or a zone to switch it off. Click it again to restore it. Your design is not changed.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Count n={failed.length} label="failed" tone="text-red-600 dark:text-red-400" />
              <Count n={impact.cutOff.length} label="cut off" tone="text-amber-600 dark:text-amber-400" />
              <Count n={total - failure.nodes.length - impact.cutOff.length} label="still working" tone="text-emerald-600 dark:text-emerald-400" />
            </div>
            <List title="Failed" items={failed as string[]} />
            {impact.cutOff.length > 0 ? (
              <List title="Cut off from the rest" items={impact.cutOff.map((id) => nodeName.get(id) ?? id)} />
            ) : (
              <p className="text-emerald-700 dark:text-emerald-400">Everything that still works stays connected.</p>
            )}
          </>
        )}
        {weak.length > 0 ? (
          <div>
            <div className="font-semibold mb-1">Weakest points ({weak.length})</div>
            {weak.slice(0, 6).map((w) => (
              <button
                key={w.id}
                onClick={() => onChange(w.kind === 'node' ? { nodes: [w.id], links: [] } : { nodes: [], links: [w.id] })}
                className="w-full px-1.5 py-1 flex items-center justify-between gap-2 rounded text-start hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
              >
                <span className="truncate">{w.kind === 'node' ? nodeName.get(w.id) : linkName.get(w.id)}</span>
                <span className="shrink-0 font-mono-tab text-[11px] text-amber-600 dark:text-amber-400">cuts {w.cutOff}</span>
              </button>
            ))}
          </div>
        ) : (
          graph.links.length > 0 && <p className="text-emerald-700 dark:text-emerald-400">No single node or link failure cuts anything off.</p>
        )}
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Follows the links drawn on this canvas. A node marked 1+1 is treated as lost with both units. Routing, capacity and switchover time are not modelled.
        </p>
      </div>
    </div>
  );
};

const Count: React.FC<{ n: number; label: string; tone: string }> = ({ n, label, tone }) => (
  <div className="rounded-lg bg-slate-50 dark:bg-[#0b111c] py-1.5">
    <div className={`text-base font-semibold tabular-nums ${tone}`}>{n}</div>
    <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
  </div>
);

const List: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <div>
    <div className="font-semibold mb-0.5">{title}</div>
    <div className="text-slate-600 dark:text-slate-300">{items.slice(0, 12).join(', ')}{items.length > 12 ? ` and ${items.length - 12} more` : ''}</div>
  </div>
);
