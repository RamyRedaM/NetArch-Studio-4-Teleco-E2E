import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, TriangleAlert } from 'lucide-react';
import { bestProcedure, checkFlow, PROCEDURES } from '../engine/callflow';
import { PLANE_STYLES } from '../data/interfaces';
import { CanvasGraph } from '../types/network';

const COL = 150;
const ROW = 34;
const LEFT = 88;

interface Props {
  graph: CanvasGraph;
  isDark: boolean;
  onShowPath: (nodeIds: string[], linkIds: string[]) => void;
}

interface Line {
  from: number;
  to: number;
  label: string;
  sub: string;
  color: string;
  bad?: string;
  onClick?: () => void;
}

/** Signalling procedures, checked against the links that are drawn, plus the plain list of drawn links. */
export const CallFlowPanel: React.FC<Props> = ({ graph, isDark, onShowPath }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const suggested = useMemo(() => bestProcedure(graph), [graph]);
  const id = picked ?? suggested;
  const name = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.name])), [graph.nodes]);
  const flow = useMemo(() => {
    const p = PROCEDURES.find((x) => x.id === id);
    return p ? checkFlow(graph, p) : null;
  }, [graph, id]);

  const { actors, lines } = useMemo((): { actors: Array<{ title: string; sub: string; off?: boolean }>; lines: Line[] } => {
    if (flow) {
      const at = new Map(flow.procedure.roles.map((r, i) => [r, i]));
      return {
        actors: flow.procedure.roles.map((r) => ({ title: r, sub: flow.actors[r]?.name ?? (r === 'UE' ? 'not drawn' : 'missing'), off: !flow.actors[r] && r !== 'UE' })),
        lines: flow.messages.map((x, i) => ({
          from: at.get(x.from)!,
          to: at.get(x.to)!,
          label: `${i + 1}. ${x.text}`,
          sub: x.via,
          color: x.status === 'ok' ? '#7c3aed' : '#dc2626',
          bad: x.status === 'missing' ? 'element missing' : x.status === 'no-path' ? 'no drawn path' : undefined,
          onClick: x.status === 'ok' ? () => { setActive(i); onShowPath(x.path, x.links); } : undefined,
        })),
      };
    }
    const linked = new Set(graph.links.flatMap((l) => [l.sourceId, l.targetId]));
    const nodes = graph.nodes.filter((n) => linked.has(n.id));
    const at = new Map(nodes.map((n, i) => [n.id, i]));
    return {
      actors: nodes.map((n) => ({ title: n.name, sub: '' })),
      lines: graph.links.filter((l) => at.has(l.sourceId) && at.has(l.targetId)).map((l, i) => ({
        from: at.get(l.sourceId)!,
        to: at.get(l.targetId)!,
        label: `${i + 1}. ${l.interfaceName}`,
        sub: l.protocol,
        color: PLANE_STYLES[l.plane]?.color ?? '#38bdf8',
        onClick: () => { setActive(i); onShowPath([], [l.id]); },
      })),
    };
  }, [flow, graph, onShowPath]);

  const ink = isDark ? '#f1f5f9' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#64748b';
  const width = LEFT * 2 + Math.max(0, actors.length - 1) * COL;
  const height = 66 + lines.length * ROW;
  const okCount = flow?.messages.filter((x) => x.status === 'ok').length ?? 0;
  const all = flow?.messages.length ?? 0;
  const broken = flow?.messages.filter((x) => x.status === 'no-path') ?? [];

  const save = () => {
    const svg = document.getElementById('call-flow-svg');
    if (!svg) return;
    const copy = svg.cloneNode(true) as SVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('style', `background:${isDark ? '#0b111c' : '#ffffff'}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([copy.outerHTML], { type: 'image/svg+xml' }));
    a.download = `call-flow-${id}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        {[...PROCEDURES.map((p) => [p.id, p.title]), ['links', 'Drawn links']].map(([k, title]) => (
          <button
            key={k}
            onClick={() => { setPicked(k); setActive(-1); }}
            aria-pressed={id === k}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${id === k ? 'bg-violet-700 text-white' : 'bg-slate-100 dark:bg-[#172235] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#1f2d45]'}`}
          >
            {title}
          </button>
        ))}
        <button onClick={save} className="ms-auto flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-[#354b6e] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">
          <Download className="w-3 h-3" /> Save as SVG
        </button>
      </div>
      {flow ? (
        <div data-testid="flow-result" className="text-[11px] flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
          {okCount === all ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <TriangleAlert className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400" />}
          <span>
            <span>{`${okCount} of ${all} messages have a path on this canvas.`}</span>{' '}
            {flow.missing.length > 0 && <><span>Missing elements:</span> <span translate="no">{flow.missing.join(', ')}</span>. </>}
            {broken.length > 0 && <><span>No drawn path:</span> <span translate="no">{[...new Set(broken.map((b) => `${b.from} to ${b.to}`))].join(', ')}</span>. </>}
            <span>Click a message to see its path.</span> <span>Main steps from</span> <span translate="no">{flow.procedure.spec}</span>.
          </span>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">Every link drawn on this canvas, in drawing order. This is not a 3GPP signalling procedure.</p>
      )}
      {actors.length < 2 ? (
        <div className="py-6 text-center text-xs text-slate-500">Connect at least 2 nodes to list their links here.</div>
      ) : (
        <div className="overflow-x-auto" dir="ltr">
          <svg id="call-flow-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fontFamily="IBM Plex Sans Variable, system-ui, sans-serif">
            {actors.map((a, i) => {
              const x = LEFT + i * COL;
              return (
                <g key={i}>
                  <line x1={x} y1={40} x2={x} y2={height - 6} stroke={a.off ? '#dc2626' : muted} strokeOpacity={0.5} strokeDasharray="4 4" />
                  <rect x={x - 62} y={4} width={124} height={36} rx={6} fill={isDark ? '#172235' : '#f8fafc'} stroke={a.off ? '#dc2626' : '#7c3aed'} strokeWidth={1.2} strokeDasharray={a.off ? '4 3' : undefined} />
                  <text x={x} y={a.sub ? 19 : 26} textAnchor="middle" fill={ink} fontSize={11.5} fontWeight={600}>{a.title.slice(0, 18)}</text>
                  {a.sub && <text x={x} y={33} textAnchor="middle" fill={a.off ? '#dc2626' : muted} fontSize={10}>{a.sub.slice(0, 20)}</text>}
                </g>
              );
            })}
            {lines.map((l, i) => {
              const [x1, x2] = [LEFT + l.from * COL, LEFT + l.to * COL];
              const y = 72 + i * ROW;
              const dir = x2 >= x1 ? 1 : -1;
              return (
                <g key={i} onClick={l.onClick} className={l.onClick ? 'cursor-pointer' : ''} data-message={i + 1} opacity={l.bad ? 0.85 : 1}>
                  <rect x={Math.min(x1, x2)} y={y - 20} width={Math.max(COL, Math.abs(x2 - x1))} height={ROW - 4} fill={active === i ? '#7c3aed' : 'transparent'} fillOpacity={0.12} rx={4} />
                  <line x1={x1} y1={y} x2={x2 - dir * 5} y2={y} stroke={l.color} strokeWidth={1.7} strokeDasharray={l.bad ? '4 4' : undefined} />
                  <polygon points={`${x2},${y} ${x2 - dir * 8},${y - 4} ${x2 - dir * 8},${y + 4}`} fill={l.color} />
                  <text x={Math.min(x1, x2) + 8} y={y - 6} fill={l.bad ? '#dc2626' : ink} fontSize={10.5} fontWeight={500} stroke={isDark ? '#111927' : '#ffffff'} strokeWidth={3} paintOrder="stroke">
                    {l.label}
                    <tspan fill={l.bad ? '#dc2626' : muted} fontWeight={400}>{`  ${l.sub}${l.bad ? `, ${l.bad}` : ''}`}</tspan>
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};
