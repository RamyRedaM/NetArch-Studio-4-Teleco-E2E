import React, { useMemo, useState, useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Gauge,
  GitCompare,
  History,
  Info,
  Network,
  Server,
  Trash2,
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
import { graphToDsl, parseDsl } from '../engine/dsl';
import { GraphChange } from '../engine/edit';
import { CapacityInputs } from '../engine/capacity';
import { CallFlowPanel } from './CallFlowPanel';
import { CapacityPanel } from './CapacityPanel';
import { NumberInput } from './NumberInput';
import { RackView } from './RackView';

export type TrayTab =
  | 'validation'
  | 'ipam'
  | 'links'
  | 'bom'
  | 'dsl'
  | 'callflow'
  | 'capacity'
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
  onDeleteMilestone: (id: string) => void;
  diff: { name: string; changes: GraphChange[] } | null;
  /** The other canvases of the project, whose addresses must not be reused. */
  others: CanvasGraph[];
  onApplyRacks: (g: CanvasGraph) => void;
  isDark: boolean;
  onShowPath: (nodeIds: string[], linkIds: string[]) => void;
  capacity: CapacityInputs;
  onCapacity: (i: CapacityInputs) => void;
  onApplyCapacity: (g: CanvasGraph) => void;
}

const TABS: Array<{ id: TrayTab; label: string; icon: React.ReactNode }> = [
  { id: 'validation', label: 'Standards Validation', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { id: 'ipam', label: 'IP Plan & IPAM', icon: <Network className="w-3.5 h-3.5" /> },
  { id: 'links', label: 'Link Matrix', icon: <Table2 className="w-3.5 h-3.5" /> },
  { id: 'bom', label: 'BOM & Sizing', icon: <Server className="w-3.5 h-3.5" /> },
  { id: 'dsl', label: 'DSL Sync', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'capacity', label: 'Capacity', icon: <Gauge className="w-3.5 h-3.5" /> },
  { id: 'callflow', label: 'Call Flows', icon: <Workflow className="w-3.5 h-3.5" /> },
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
  onDeleteMilestone,
  diff,
  others,
  onApplyRacks,
  isDark,
  onShowPath,
  capacity,
  onCapacity,
  onApplyCapacity,
}) => {
  const [sdoFilter, setSdoFilter] = useState<SdoName | 'All'>('All');
  const [dslText, setDslText] = useState(() => graphToDsl(graph));
  const [dslProblems, setDslProblems] = useState<string[]>([]);
  const [milestoneName, setMilestoneName] = useState('');

  useEffect(() => {
    if (activeTab === 'dsl') {
      setDslText(graphToDsl(graph));
      setDslProblems([]);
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

  return (
    <div
      className={`no-print shrink-0 bg-white dark:bg-[#111927] border-t border-slate-200 dark:border-[#24334b] flex flex-col transition-all z-30 ${
        open ? (['callflow', 'capacity', 'rack', 'dsl', 'versions'].includes(activeTab) ? 'h-[min(400px,52dvh)]' : 'h-[268px]') : 'h-9'
      }`}
    >
      {/* Compact Tab Bar */}
      <div data-tour="tray" className="h-9 shrink-0 px-2 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-[#24334b]/80 overflow-x-auto">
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
                    <tr className="text-start text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                      <th className="py-1.5 px-2 w-20">Severity</th>
                      <th className="py-1.5 px-2 w-24">Standard</th>
                      <th className="py-1.5 px-2 w-36">Spec Ref</th>
                      <th className="py-1.5 px-2">Finding</th>
                      <th className="py-1.5 px-2 text-end w-40">Action</th>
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
                        <td className="py-1.5 px-2 text-end">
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
              <div className="space-y-2 border-e border-slate-200 dark:border-[#24334b] pe-3">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Nodes per VRF</div>
                {vrfRollup.map(([vrf, count]) => (
                  <div key={vrf} className="space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-mono-tab text-slate-700 dark:text-slate-200 truncate">{vrf}</span>
                      <span className="font-mono-tab text-slate-500">{count}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#1f2d45] overflow-hidden">
                      <div className="h-full bg-sky-500" style={{ width: `${(count / graph.nodes.length) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="lg:col-span-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-start text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                      <th className="py-1 px-2">Hostname</th>
                      <th className="py-1 px-2">Mgmt IPv4</th>
                      <th className="py-1 px-2">Loopback</th>
                      <th className="py-1 px-2">Signaling IP</th>
                      <th className="py-1 px-2">User-Plane IP</th>
                      <th className="py-1 px-2">ASN</th>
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
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.signalingIp}</td>
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.userPlaneIp}</td>
                        <td className="py-1 px-2 font-mono-tab text-[11px] text-slate-600 dark:text-slate-300">{n.ipConfig.asn}</td>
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
                  <tr className="text-start text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                    <th className="py-1 px-2">Source</th>
                    <th className="py-1 px-2">Interface</th>
                    <th className="py-1 px-2">Target</th>
                    <th className="py-1 px-2">Plane</th>
                    <th className="py-1 px-2">Capacity</th>
                    <th className="py-1 px-2">MTU (B)</th>
                    <th className="py-1 px-2">Latency (ms)</th>
                    <th className="py-1 px-2">VLAN</th>
                    <th className="py-1 px-2">Load (%)</th>
                    <th className="py-1 px-2">km</th>
                    <th className="py-1 px-2">Media</th>
                    <th className="py-1 px-2">QoS</th>
                    <th className="py-1 px-2">Redundancy</th>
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
                        <NumberInput
                          value={l.mtu}
                          min={1}
                          max={65535}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(v) => onUpdateLink(l.id, { mtu: Math.round(v) })}
                          className="w-16 bg-transparent font-mono-tab text-[11px] focus:outline-none focus:border-b focus:border-sky-500"
                        />
                      </td>
                      <td className="py-1 px-2 font-mono-tab">{l.latencyMs}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.vlanId}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.utilizationPct}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.distanceKm}</td>
                      <td className="py-1 px-2">{l.media}</td>
                      <td className="py-1 px-2 font-mono-tab">{l.qos}</td>
                      <td className="py-1 px-2">{l.redundancy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. BOM & Compute Sizing */}
          {activeTab === 'bom' && (
            <div className="p-3 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pb-2 border-b border-slate-200 dark:border-[#24334b]">
                <Stat label="Total Nodes" value={String(graph.nodes.length)} />
                <Stat label="Total vCPU" value={bomTotals.vcpu.toLocaleString()} />
                <Stat label="Total RAM" value={`${bomTotals.ram.toLocaleString()} GB`} />
                <Stat label="Total Storage" value={`${bomTotals.stor.toLocaleString()} TB`} />
                <Stat label="GPU Nodes" value={String(bomTotals.gpu)} />
                <Stat label="Est. BOM Cost" value={`$${bomTotals.cost.toLocaleString()}`} />
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-start text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24334b]">
                    <th className="py-1 px-2">Hostname</th>
                    <th className="py-1 px-2">Deployment</th>
                    <th className="py-1 px-2">Vendor / Model</th>
                    <th className="py-1 px-2 text-end">vCPU</th>
                    <th className="py-1 px-2 text-end">RAM (GB)</th>
                    <th className="py-1 px-2 text-end">Storage (TB)</th>
                    <th className="py-1 px-2">GPU / Accel</th>
                    <th className="py-1 px-2 text-end">Unit Cost ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {graph.nodes.map((n) => (
                    <tr key={n.id} className="border-b border-slate-100 dark:border-[#1c2940]">
                      <td className="py-1 px-2 font-medium">{n.name}</td>
                      <td className="py-1 px-2 text-slate-500 dark:text-slate-400">{n.deployment}</td>
                      <td className="py-1 px-2 text-slate-600 dark:text-slate-300">{n.vendor} · {n.model}</td>
                      <td className="py-1 px-2 text-end font-mono-tab">{n.specs.vcpu}</td>
                      <td className="py-1 px-2 text-end font-mono-tab">{n.specs.ramGb}</td>
                      <td className="py-1 px-2 text-end font-mono-tab">{n.specs.storageTb}</td>
                      <td className="py-1 px-2 font-mono-tab text-[11px]">{[n.specs.gpuSpec, n.specs.l1Accel].filter(Boolean).join(', ') || '-'}</td>
                      <td className="py-1 px-2 text-end font-mono-tab">${(n.specs.unitCostUsd || 0).toLocaleString()}</td>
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
                  Edit zones, nodes, addresses or links as text, then apply. What you remove here is removed from the canvas.
                </span>
                <button
                  onClick={() => {
                    const { graph: next, problems } = parseDsl(dslText, graph, others);
                    setDslProblems(problems);
                    if (!problems.length) onApplyDsl(next);
                  }}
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
              {dslProblems.length > 0 && (
                <div data-testid="dsl-problems" className="max-h-24 overflow-y-auto text-[11px] text-red-600 dark:text-red-400">
                  <div className="font-semibold">Nothing was applied. Correct these lines first:</div>
                  {dslProblems.map((x) => <div key={x}>{x}</div>)}
                </div>
              )}
            </div>
          )}

          {/* 6. Signalling procedures and drawn links */}
          {activeTab === 'callflow' && <CallFlowPanel graph={graph} isDark={isDark} onShowPath={onShowPath} />}

          {/* Traffic and link sizes */}
          {activeTab === 'capacity' && <CapacityPanel graph={graph} inputs={capacity} onChange={onCapacity} onApply={onApplyCapacity} onFocus={onFocusEntities} />}

          {/* 7. Rack elevation */}
          {activeTab === 'rack' && <RackView graph={graph} onFocus={onFocusEntities} onArrange={onApplyRacks} />}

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
              {diff && (
                <div data-testid="diff" className="rounded-lg border border-amber-400 dark:border-amber-700 p-2.5 text-[11.5px] space-y-1 max-h-52 overflow-y-auto">
                  <div className="font-semibold text-slate-800 dark:text-slate-100"><span>Changes since</span> "<span translate="no">{diff.name}</span>": {diff.changes.length}. <span className="font-normal">Positions are not compared.</span></div>
                  {diff.changes.map((c) => (
                    <div key={`${c.kind}-${c.id}`} className="flex gap-2">
                      <span className={`w-16 shrink-0 font-semibold ${c.change === 'added' ? 'text-emerald-600 dark:text-emerald-400' : c.change === 'removed' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>{c.change}</span>
                      <span className="w-10 shrink-0 text-slate-500">{c.kind}</span>
                      <button translate="no" onClick={() => onFocusEntities([c.id])} className="shrink-0 font-medium text-slate-800 dark:text-slate-100 hover:underline">{c.name}</button>
                      <span translate="no" className="font-mono-tab text-slate-600 dark:text-slate-300 min-w-0 break-words">{c.fields.map((f) => `${f.field}: ${f.from || '-'} → ${f.to || '-'}`).join('; ')}</span>
                    </div>
                  ))}
                </div>
              )}
              {milestones.length === 0 ? (
                <div className="text-xs text-slate-500 py-4">No milestones saved yet. Save a baseline snapshot to compare every node, link, zone and note with it later.</div>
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
                        <button onClick={() => onDeleteMilestone(m.id)} title="Delete milestone" aria-label="Delete milestone" className="p-1 text-slate-500 hover:text-red-500">
                          <Trash2 className="w-3.5 h-3.5" />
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
