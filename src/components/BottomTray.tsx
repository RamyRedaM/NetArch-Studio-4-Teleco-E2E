import React, { useMemo, useState, useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  GitCompare,
  History,
  Info,
  Network,
  Server,
  ShieldCheck,
  Table2,
  Workflow,
  Wrench,
} from 'lucide-react';
import {
  CanvasGraph,
  NetworkLink,
  NetworkNode,
  SdoName,
  ValidationFinding,
  VersionMilestone,
} from '../types/network';
import { applyDslToGraph, graphToDsl } from '../engine/workflows';
import { PLANE_STYLES } from '../data/interfaces';

export type TrayTab =
  | 'validation'
  | 'ipam'
  | 'links'
  | 'bom'
  | 'dsl'
  | 'callflow'
  | 'rack'
  | 'versions';

interface BottomTrayProps {
  open: boolean;
  activeTab: TrayTab;
  onToggleOpen: () => void;
  onSelectTab: (t: TrayTab) => void;
  graph: CanvasGraph;
  findings: ValidationFinding[];
  milestones: VersionMilestone[];
  onFocusEntities: (ids: string[]) => void;
  onApplyFix: (fixType: string) => void;
  onFixAll: () => void;
  onUpdateNode: (id: string, patch: Partial<NetworkNode>) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onApplyDsl: (nextGraph: CanvasGraph) => void;
  onSaveMilestone: (name: string) => void;
  onCompareMilestone: (m: VersionMilestone) => void;
  onRestoreMilestone: (m: VersionMilestone) => void;
}

const TABS: Array<{ id: TrayTab; label: string; icon: React.ReactNode }> = [
  { id: 'validation', label: 'Standards Validation', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { id: 'ipam', label: 'IP Plan & IPAM', icon: <Network className="w-3.5 h-3.5" /> },
  { id: 'links', label: 'Link Matrix', icon: <Table2 className="w-3.5 h-3.5" /> },
  { id: 'bom', label: 'BOM & Sizing', icon: <Server className="w-3.5 h-3.5" /> },
  { id: 'dsl', label: 'DSL Sync', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'callflow', label: 'Link Sequence', icon: <Workflow className="w-3.5 h-3.5" /> },
  { id: 'rack', label: '42U Rack', icon: <Server className="w-3.5 h-3.5" /> },
  { id: 'versions', label: 'Versions', icon: <History className="w-3.5 h-3.5" /> },
];

export const BottomTray: React.FC<BottomTrayProps> = ({
  open,
  activeTab,
  onToggleOpen,
  onSelectTab,
  graph,
  findings,
  milestones,
  onFocusEntities,
  onApplyFix,
  onFixAll,
  onUpdateNode,
  onUpdateLink,
  onApplyDsl,
  onSaveMilestone,
  onCompareMilestone,
  onRestoreMilestone,
}) => {
  const [sdoFilter, setSdoFilter] = useState<SdoName | 'All'>('All');
  const [dslText, setDslText] = useState(() => graphToDsl(graph));
  const [milestoneName, setMilestoneName] = useState('');

  useEffect(() => {
    if (activeTab === 'dsl') {
      setDslText(graphToDsl(graph));
    }
  }, [graph, activeTab]);

  const errCount = findings.filter((f) => f.severity === 'error').length;
  const warnCount = findings.filter((f) => f.severity === 'warning').length;
  const nodeNameById = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n.name])),
    [graph.nodes]
  );

  const filteredFindings = useMemo(
    () => findings.filter((f) => sdoFilter === 'All' || f.sdo === sdoFilter),
    [findings, sdoFilter]
  );

  // VRF CIDR utilization rollup for IPAM tab
  const vrfRollup = useMemo(() => {
    const map = new Map<string, number>();
    graph.nodes.forEach((n) => {
      const k = n.ipConfig.vrf || 'Unassigned';
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return Array.from(map.entries());
  }, [graph.nodes]);

  const bomTotals = useMemo(() => {
    return graph.nodes.reduce(
      (acc, n) => ({
        vcpu: acc.vcpu + (n.specs.vcpu || 0),
        ram: acc.ram + (n.specs.ramGb || 0),
        stor: acc.stor + (n.specs.storageTb || 0),
        cost: acc.cost + (n.specs.unitCostUsd || 0),
        gpu: acc.gpu + (n.specs.gpuSpec ? 1 : 0),
      }),
      { vcpu: 0, ram: 0, stor: 0, cost: 0, gpu: 0 }
    );
  }, [graph.nodes]);

  // Lists the drawn links in sequence form. It is not a signalling procedure (see ROADMAP, v1.3)
  const callFlowSteps = useMemo(() => {
    const linked = new Set(graph.links.flatMap((l) => [l.sourceId, l.targetId]));
    const actors = graph.nodes.filter((n) => linked.has(n.id));
    const actorIdx = new Map(actors.map((a, i) => [a.id, i]));
    const steps = graph.links
      .filter((l) => actorIdx.has(l.sourceId) && actorIdx.has(l.targetId))
      .map((l) => ({
        from: actorIdx.get(l.sourceId)!,
        to: actorIdx.get(l.targetId)!,
        label: `${l.interfaceName} (${l.protocol})`,
        color: PLANE_STYLES[l.plane]?.color ?? '#38bdf8',
      }));
    return { actors, steps };
  }, [graph.nodes, graph.links]);

  return (
    <div
      className={`no-print shrink-0 bg-white dark:bg-[#111927] border-t border-slate-200 dark:border-[#24334b] flex flex-col transition-all z-30 ${
        open ? 'h-[268px]' : 'h-9'
      }`}
    >
      {/* Compact Tab Bar */}
      <div className="h-9 shrink-0 px-2 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-[#24334b]/80 overflow-x-auto">
        <div className="flex items-center gap-0.5 shrink-0">
          {TABS.map((t) => {
            const active = open && activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  if (open && activeTab === t.id) onToggleOpen();
                  else {
                    onSelectTab(t.id);
                    if (!open) onToggleOpen();
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-600/12 text-sky-600 dark:text-sky-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1f2d45]'
                }`}
              >
                {t.icon}
                {t.label}
                {t.id === 'validation' && (errCount > 0 || warnCount > 0) && (
                  <span className={`font-mono-tab text-[10.5px] ${errCount > 0 ? 'text-red-500' : 'text-amber-500'}`}>
                    {errCount}/{warnCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={onToggleOpen}
          className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
          title={open ? 'Collapse Engineering Tray' : 'Expand Engineering Tray'}
        >
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {/* Tray Content */}
      {open && (
        <div className="flex-1 overflow-auto min-h-0">
          {/* 1. Standards Validation */}
          {activeTab === 'validation' && (
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  {(['All', '3GPP', 'ITU', 'ETSI', 'IEEE', 'IETF', 'O-RAN', 'AI-RAN', 'Cloud-RAN', 'vRAN', 'AnyRAN', 'MEF'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSdoFilter(s)}
                      className={`px-2 py-0.5 text-[10.5px] rounded font-medium ${
                        sdoFilter === s
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-[#172235] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#1f2d45]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {findings.some((f) => f.fixType) && (
                  <button
                    onClick={onFixAll}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold"
                  >
                    <Wrench className="w-3 h-3" /> Auto-Fix All Safe Issues
                  </button>
                )}
              </div>

              {filteredFindings.length === 0 ? (
                <div className="py-8 flex flex-col items-center justify-center text-xs text-emerald-600 dark:text-emerald-400 gap-1.5">
                  <CheckCircle2 className="w-6 h-6" />
                  All checked {sdoFilter === 'All' ? '3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN & MEF 3.0' : sdoFilter} rules passed with 0 issues.
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                      <th className="py-1.5 px-2 w-20">Severity</th>
                      <th className="py-1.5 px-2 w-24">Standard</th>
                      <th className="py-1.5 px-2 w-36">Spec Ref</th>
                      <th className="py-1.5 px-2">Finding</th>
                      <th className="py-1.5 px-2 text-right w-40">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFindings.map((f) => (
                      <tr
                        key={f.id}
                        onClick={() => onFocusEntities(f.entityIds)}
                        className="border-b border-slate-100 dark:border-[#1c2940] hover:bg-slate-50 dark:hover:bg-[#172235] cursor-pointer"
                      >
                        <td className="py-1.5 px-2">
                          <span className={`inline-flex items-center gap-1 font-medium ${f.severity === 'error' ? 'text-red-500' : f.severity === 'warning' ? 'text-amber-500' : 'text-sky-500'}`}>
                            {f.severity === 'error' ? <AlertCircle className="w-3.5 h-3.5" /> : f.severity === 'warning' ? <AlertTriangle className="w-3.5 h-3.5" /> : <Info className="w-3.5 h-3.5" />}
                            {f.severity}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 font-mono-tab font-semibold text-slate-800 dark:text-slate-200">{f.sdo}</td>
                        <td className="py-1.5 px-2 font-mono-tab text-slate-500 dark:text-slate-400">{f.specRef}</td>
                        <td className="py-1.5 px-2 text-slate-700 dark:text-slate-200">{f.message}</td>
                        <td className="py-1.5 px-2 text-right">
                          {f.fixType && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onApplyFix(f.fixType!);
                              }}
                              className="px-2 py-0.5 rounded bg-sky-600/15 hover:bg-sky-600 text-sky-600 dark:text-sky-400 hover:text-white text-[11px] font-medium transition-colors"
                            >
                              {f.remediationLabel ?? 'Auto-Fix'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* 2. IP Plan & IPAM CIDR Tree */}
          {activeTab === 'ipam' && (
            <div className="p-3 grid grid-cols-1 lg:grid-cols-4 gap-3">
              <div className="space-y-2 border-r border-slate-200 dark:border-[#24334b] pr-3">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">VRF Prefix Tree (10.0.0.0/8)</div>
                {vrfRollup.map(([vrf, count]) => (
                  <div key={vrf} className="space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-mono-tab text-slate-700 dark:text-slate-200 truncate">{vrf}</span>
                      <span className="font-mono-tab text-slate-500">{count} / 254</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#1f2d45] overflow-hidden">
                      <div className="h-full bg-sky-500" style={{ width: `${Math.min(100, (count / 254) * 100 * 6)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="lg:col-span-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                      <th className="py-1 px-2">Hostname</th>
                      <th className="py-1 px-2">Mgmt IPv4</th>
                      <th className="py-1 px-2">Loopback</th>
                      <th className="py-1 px-2">VRF</th>
                      <th className="py-1 px-2">VLAN</th>
                      <th className="py-1 px-2">S-NSSAI Slice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graph.nodes.map((n) => (
                      <tr key={n.id} className="border-b border-slate-100 dark:border-[#1c2940] hover:bg-slate-50 dark:hover:bg-[#172235]">
                        <td className="py-1 px-2 font-medium text-slate-800 dark:text-slate-100">{n.name}</td>
                        <td className="py-1 px-2">
                          <input value={n.ipConfig.mgmtIp} onChange={(e) => onUpdateNode(n.id, { ipConfig: { ...n.ipConfig, mgmtIp: e.target.value } })} className="w-32 bg-transparent font-mono-tab text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-b focus:border-sky-500" />
                        </td>
                        <td className="py-1 px-2">
                          <input value={n.ipConfig.loopbackIp} onChange={(e) => onUpdateNode(n.id, { ipConfig: { ...n.ipConfig, loopbackIp: e.target.value } })} className="w-32 bg-transparent font-mono-tab text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-b focus:border-sky-500" />
                        </td>
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.vrf}</td>
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.vlans}</td>
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.sliceSnssai}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. Link Matrix */}
          {activeTab === 'links' && (
            <div className="p-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                    <th className="py-1 px-2">Source</th>
                    <th className="py-1 px-2">Interface</th>
                    <th className="py-1 px-2">Target</th>
                    <th className="py-1 px-2">Plane</th>
                    <th className="py-1 px-2">Capacity</th>
                    <th className="py-1 px-2">MTU (B)</th>
                    <th className="py-1 px-2">Latency (ms)</th>
                    <th className="py-1 px-2">VLAN</th>
                  </tr>
                </thead>
                <tbody>
                  {graph.links.map((l) => (
                    <tr key={l.id} onClick={() => onFocusEntities([l.id])} className="border-b border-slate-100 dark:border-[#1c2940] hover:bg-slate-50 dark:hover:bg-[#172235] cursor-pointer">
                      <td className="py-1 px-2 text-slate-800 dark:text-slate-100">{nodeNameById.get(l.sourceId)}</td>
                      <td className="py-1 px-2 font-mono-tab font-semibold text-sky-600 dark:text-sky-400">{l.interfaceName}</td>
                      <td className="py-1 px-2 text-slate-800 dark:text-slate-100">{nodeNameById.get(l.targetId)}</td>
                      <td className="py-1 px-2 text-slate-600 dark:text-slate-300">{l.plane}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.capacity}</td>
                      <td className="py-1 px-2">
                        <input
                          type="number"
                          value={l.mtu}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => onUpdateLink(l.id, { mtu: Number(e.target.value) })}
                          className="w-16 bg-transparent font-mono-tab text-[11px] focus:outline-none focus:border-b focus:border-sky-500"
                        />
                      </td>
                      <td className="py-1 px-2 font-mono-tab">{l.latencyMs}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.vlanId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. BOM & Compute Sizing */}
          {activeTab === 'bom' && (
            <div className="p-3 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pb-2 border-b border-slate-200 dark:border-[#24334b]">
                <Stat label="Total Nodes" value={String(graph.nodes.length)} />
                <Stat label="Total vCPU" value={bomTotals.vcpu.toLocaleString()} />
                <Stat label="Total RAM" value={`${bomTotals.ram.toLocaleString()} GB`} />
                <Stat label="GPU Nodes" value={String(bomTotals.gpu)} />
                <Stat label="Est. BOM Cost" value={`$${bomTotals.cost.toLocaleString()}`} />
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                    <th className="py-1 px-2">Hostname</th>
                    <th className="py-1 px-2">Deployment</th>
                    <th className="py-1 px-2">Vendor / Model</th>
                    <th className="py-1 px-2 text-right">vCPU</th>
                    <th className="py-1 px-2 text-right">RAM (GB)</th>
                    <th className="py-1 px-2">GPU / Accel</th>
                    <th className="py-1 px-2 text-right">Unit Cost ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {graph.nodes.map((n) => (
                    <tr key={n.id} className="border-b border-slate-100 dark:border-[#1c2940]">
                      <td className="py-1 px-2 font-medium">{n.name}</td>
                      <td className="py-1 px-2 text-slate-500 dark:text-slate-400">{n.deployment}</td>
                      <td className="py-1 px-2 text-slate-600 dark:text-slate-300">{n.vendor} · {n.model}</td>
                      <td className="py-1 px-2 text-right font-mono-tab">{n.specs.vcpu}</td>
                      <td className="py-1 px-2 text-right font-mono-tab">{n.specs.ramGb}</td>
                      <td className="py-1 px-2 font-mono-tab text-[11px]">{n.specs.gpuSpec || n.specs.l1Accel || '—'}</td>
                      <td className="py-1 px-2 text-right font-mono-tab">${(n.specs.unitCostUsd || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. Bi-Directional Architecture DSL */}
          {activeTab === 'dsl' && (
            <div className="p-3 h-full flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bi-directional Architecture DSL — edit zones, nodes, IPs, or links and apply back to canvas.
                </span>
                <button
                  onClick={() => onApplyDsl(applyDslToGraph(dslText, graph))}
                  className="px-3 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  Apply to Canvas
                </button>
              </div>
              <textarea
                value={dslText}
                onChange={(e) => setDslText(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full p-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] font-mono-tab text-[11.5px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500 resize-none"
              />
            </div>
          )}

          {/* 6. Drawn links in sequence form */}
          {activeTab === 'callflow' && (
            <div className="p-3 overflow-x-auto">
              {callFlowSteps.actors.length < 2 ? (
                <div className="py-8 text-center text-xs text-slate-500">Connect at least 2 nodes to list their links here.</div>
              ) : (
                <>
                <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  Every link drawn on this canvas, in drawing order. This is not a 3GPP signalling procedure.
                </p>
                <svg
                  width={Math.max(760, 20 + callFlowSteps.actors.length * 140)}
                  height={64 + callFlowSteps.steps.length * 28}
                >
                  {callFlowSteps.actors.map((a, i) => {
                    const x = 80 + i * 140;
                    return (
                      <g key={a.id}>
                        <rect x={x - 52} y={8} width={104} height={26} rx={6} fill="#172235" stroke="#38bdf8" strokeWidth="1.2" />
                        <text x={x} y={24} textAnchor="middle" fill="#f1f5f9" fontSize="10.5" fontWeight="600">{a.name.slice(0, 14)}</text>
                        <line x1={x} y1={34} x2={x} y2={52 + callFlowSteps.steps.length * 28} stroke="#475569" strokeDasharray="4 4" />
                      </g>
                    );
                  })}
                  {callFlowSteps.steps.map((st, idx) => {
                    const x1 = 80 + st.from * 140;
                    const x2 = 80 + st.to * 140;
                    const y = 58 + idx * 28;
                    const dir = x2 >= x1 ? 1 : -1;
                    return (
                      <g key={idx}>
                        <line x1={x1} y1={y} x2={x2} y2={y} stroke={st.color} strokeWidth="1.8" />
                        <polygon points={`${x2},${y} ${x2 - dir * 7},${y - 4} ${x2 - dir * 7},${y + 4}`} fill={st.color} />
                        <text x={(x1 + x2) / 2} y={y - 5} textAnchor="middle" fill={st.color} fontSize="9.5" fontFamily="ui-monospace,monospace">{st.label}</text>
                      </g>
                    );
                  })}
                </svg>
                </>
              )}
            </div>
          )}

          {/* 7. 42U Rack Elevation View */}
          {activeTab === 'rack' && (
            <div className="p-3 flex gap-6 items-start overflow-x-auto">
              {['RACK-01', 'RACK-02'].map((rackId) => {
                const items = graph.nodes.filter((n) => (n.specs.rackId || 'RACK-01') === rackId || (rackId === 'RACK-01' && !n.specs.rackId));
                return (
                  <div key={rackId} className="w-72 shrink-0">
                    <div className="text-[11px] font-semibold font-mono-tab text-slate-700 dark:text-slate-200 mb-1.5">
                      {rackId} · 42U Elevation
                    </div>
                    <div className="border border-slate-300 dark:border-[#354b6e] rounded-lg bg-slate-50 dark:bg-[#0b111c] p-2 space-y-1 max-h-44 overflow-y-auto">
                      {items.length === 0 ? (
                        <div className="text-[11px] text-slate-400 py-4 text-center">No equipment assigned</div>
                      ) : (
                        items.map((n, i) => (
                          <div
                            key={n.id}
                            className="flex items-center justify-between px-2 py-1 rounded bg-white dark:bg-[#172235] border border-slate-200 dark:border-[#24334b] text-[11px]"
                          >
                            <span className="font-mono-tab text-slate-400">U{40 - i * 2}</span>
                            <span className="font-medium text-slate-800 dark:text-slate-100 truncate mx-2">{n.name}</span>
                            <span className="font-mono-tab text-sky-600 dark:text-sky-400 shrink-0">{n.specs.rackHeightU || 2}U</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 8. Version Milestones & Visual Diff */}
          {activeTab === 'versions' && (
            <div className="p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  value={milestoneName}
                  onChange={(e) => setMilestoneName(e.target.value)}
                  placeholder="Milestone name (e.g. v1.0 HLD Approved)"
                  className="flex-1 max-w-sm px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] focus:outline-none focus:border-sky-500"
                />
                <button
                  onClick={() => {
                    onSaveMilestone(milestoneName.trim() || `Milestone ${milestones.length + 1}`);
                    setMilestoneName('');
                  }}
                  className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  Save Milestone
                </button>
              </div>
              {milestones.length === 0 ? (
                <div className="text-xs text-slate-500 py-4">No milestones saved yet. Save a baseline snapshot to visually compare Added, Removed, and Modified nodes later.</div>
              ) : (
                <div className="space-y-1.5">
                  {milestones.map((m) => (
                    <div key={m.id} className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-[#24334b] bg-slate-50/70 dark:bg-[#172235]">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{m.name}</div>
                        <div className="text-[11px] font-mono-tab text-slate-500 dark:text-slate-400">
                          {m.timestamp} · {m.graph.nodes.length} nodes · {m.graph.links.length} links
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={() => onCompareMilestone(m)} className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600/15 text-amber-600 dark:text-amber-400 text-[11px] font-medium hover:bg-amber-600 hover:text-white transition-colors">
                          <GitCompare className="w-3 h-3" /> Compare Diff
                        </button>
                        <button onClick={() => onRestoreMilestone(m)} className="px-2.5 py-1 rounded bg-slate-200 dark:bg-[#1f2d45] text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-sky-600 hover:text-white transition-colors">
                          Restore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
    <div className="text-sm font-semibold font-mono-tab text-slate-900 dark:text-slate-100">{value}</div>
  </div>
);
