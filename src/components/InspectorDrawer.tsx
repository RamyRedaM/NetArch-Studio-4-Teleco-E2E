import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, PanelRightClose, Trash2, Wrench } from 'lucide-react';
import {
  CanvasAnnotation,
  ElementDefinition,
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  PlaneType,
  ValidationFinding,
} from '../types/network';
import { INTERFACE_PRESETS, PLANE_STYLES, PRESET_MAP } from '../data/interfaces';
import { ELEMENT_LIBRARY, ELEMENT_MAP } from '../data/library';
import { BulkPatch } from '../engine/edit';
import { BulkEditor } from './BulkEditor';
import { NumberInput } from './NumberInput';

interface InspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Two or more nodes, or empty. */
  selectedNodes: NetworkNode[];
  innerLinks: NetworkLink[];
  onBulkEdit: (patch: BulkPatch) => void;
  selectedNode: NetworkNode | null;
  selectedLink: NetworkLink | null;
  selectedContainer: NetworkContainer | null;
  selectedNote: CanvasAnnotation | null;
  onUpdateNote: (id: string, patch: Partial<CanvasAnnotation>) => void;
  findings: ValidationFinding[];
  onUpdateNode: (id: string, patch: Partial<NetworkNode>) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onUpdateContainer: (id: string, patch: Partial<NetworkContainer>) => void;
  onDeleteSelection: () => void;
  onApplyFix: (fixType: string) => void;
}

const INPUT = 'w-full min-w-0 px-2 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500';
const TYPE_GROUPS = ELEMENT_LIBRARY.filter((d) => !d.isContainer).reduce((m, d) => m.set(d.category, [...(m.get(d.category) ?? []), d]), new Map<string, ElementDefinition[]>());

/** What follows from the type changes with it. A model or standard that the user wrote stays. */
function changeType(n: NetworkNode, type: string): Partial<NetworkNode> {
  const [was, def] = [ELEMENT_MAP[n.type], ELEMENT_MAP[type]];
  return {
    type,
    category: def.category,
    standardRef: !was || n.standardRef === was.standardRef ? def.standardRef : n.standardRef,
    model: !was || n.model === was.shortCode ? def.shortCode : n.model,
  };
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  onClose,
  selectedNodes,
  innerLinks,
  onBulkEdit,
  selectedNode,
  selectedLink,
  selectedContainer,
  selectedNote,
  onUpdateNote,
  findings,
  onUpdateNode,
  onUpdateLink,
  onUpdateContainer,
  onDeleteSelection,
  onApplyFix,
}) => {
  const [nodeTab, setNodeTab] = useState<'basics' | 'ip' | 'specs'>('basics');
  const [linkTab, setLinkTab] = useState<'iface' | 'sla' | 'ports'>('iface');

  if (!open) return null;

  const entityId = selectedNode?.id ?? selectedLink?.id ?? selectedContainer?.id ?? '';
  const localFindings = entityId ? findings.filter((f) => f.entityIds.includes(entityId)) : [];

  return (
    <aside className="no-print max-md:absolute max-md:inset-y-0 max-md:end-0 max-md:z-40 max-md:shadow-2xl w-[332px] max-w-[92vw] shrink-0 flex flex-col bg-white dark:bg-[#111927] border-s border-slate-200 dark:border-[#24334b] h-full min-h-0 z-20">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#24334b] flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {selectedNode
              ? selectedNode.name
              : selectedLink
              ? `${selectedLink.interfaceName} Interface`
              : selectedContainer
              ? selectedContainer.label
              : selectedNote
              ? 'Note'
              : selectedNodes.length
              ? `${selectedNodes.length} nodes`
              : 'Inspector'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tab truncate">
            {selectedNode
              ? `${selectedNode.type} · ${selectedNode.standardRef}`
              : selectedLink
              ? `${selectedLink.plane} · ${selectedLink.protocol}`
              : selectedContainer
              ? selectedContainer.containerType
              : selectedNodes.length
              ? 'Only the fields you change are applied'
              : 'Select a node, link, or zone'}
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
          title="Collapse Inspector (])"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Inline entity-scoped standards findings */}
      {localFindings.length > 0 && (
        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#24334b] bg-amber-50/70 dark:bg-amber-950/20 space-y-1.5">
          {localFindings.map((f) => (
            <div key={f.id} className="text-[11px] flex flex-col gap-1">
              <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${f.severity === 'error' ? 'text-red-500' : 'text-amber-500'}`} />
                <span><strong className="font-mono-tab">{f.sdo}</strong> · {f.message}</span>
              </div>
              {f.fixType && (
                <button
                  onClick={() => onApplyFix(f.fixType!)}
                  className="self-start ms-5 flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600 text-white text-[10.5px] font-medium hover:bg-sky-700"
                >
                  <Wrench className="w-3 h-3" /> {f.remediationLabel ?? 'Auto-Fix'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {selectedNodes.length > 1 && (
        <BulkEditor key={selectedNodes.map((n) => n.id).join()} nodes={selectedNodes} links={innerLinks} onApply={onBulkEdit} />
      )}

      {/* Node Inspector */}
      {selectedNode && (
        <>
          <div className="flex border-b border-slate-200 dark:border-[#24334b] px-2 pt-1.5 gap-1">
            {([['basics', 'Basics'], ['ip', 'IP & VLAN'], ['specs', 'Hardware & SDO']] as const).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setNodeTab(id)}
                className={`px-2.5 py-1.5 text-[11.5px] font-medium border-b-2 transition-colors ${
                  nodeTab === id
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {nodeTab === 'basics' && (
              <>
                <Field label="Hostname" value={selectedNode.name} onChange={(v) => onUpdateNode(selectedNode.id, { name: v })} />
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Element Type</span>
                  <select value={selectedNode.type} onChange={(e) => onUpdateNode(selectedNode.id, changeType(selectedNode, e.target.value))} className={INPUT}>
                    {[...TYPE_GROUPS].map(([group, items]) => (
                      <optgroup key={group} label={group}>
                        {items.map((d) => (
                          <option key={d.id} value={d.id}>{d.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <SelectField
                    label="Deployment"
                    value={selectedNode.deployment}
                    options={['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS']}
                    onChange={(v) => onUpdateNode(selectedNode.id, { deployment: v as NetworkNode['deployment'] })}
                  />
                  <SelectField
                    label="Lifecycle Status"
                    value={selectedNode.status}
                    options={['Existing', 'New', 'Swap', 'Retire']}
                    onChange={(v) => onUpdateNode(selectedNode.id, { status: v as NetworkNode['status'] })}
                  />
                </div>
                <Field label="Vendor" value={selectedNode.vendor} onChange={(v) => onUpdateNode(selectedNode.id, { vendor: v })} />
                <Field label="Model / Profile" value={selectedNode.model} onChange={(v) => onUpdateNode(selectedNode.id, { model: v })} />
                <Field label="Cloud / Host Platform" value={selectedNode.cloudPlatform} onChange={(v) => onUpdateNode(selectedNode.id, { cloudPlatform: v })} />
                <Field label="Standards Reference" value={selectedNode.standardRef} onChange={(v) => onUpdateNode(selectedNode.id, { standardRef: v })} mono />
                <TextArea label="Architecture Notes" value={selectedNode.notes} onChange={(v) => onUpdateNode(selectedNode.id, { notes: v })} />
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Custom Fields</div>
                  {selectedNode.customFields.map((f, i) => {
                    const set = (patch: Partial<typeof f> | null) => onUpdateNode(selectedNode.id, { customFields: patch ? selectedNode.customFields.map((x, j) => (j === i ? { ...x, ...patch } : x)) : selectedNode.customFields.filter((_, j) => j !== i) });
                    return (
                      <div key={i} className="flex gap-1.5">
                        <input aria-label="Field name" placeholder="Name" value={f.key} onChange={(e) => set({ key: e.target.value })} className={INPUT} />
                        <input aria-label="Field value" placeholder="Value" value={f.value} onChange={(e) => set({ value: e.target.value })} className={INPUT} />
                        <button onClick={() => set(null)} title="Remove field" aria-label="Remove field" className="px-1 text-slate-500 hover:text-red-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  <button onClick={() => onUpdateNode(selectedNode.id, { customFields: [...selectedNode.customFields, { key: '', value: '' }] })} className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline">
                    + Add field
                  </button>
                </div>
              </>
            )}

            {nodeTab === 'ip' && (
              <>
                <Field label="Management IPv4" value={selectedNode.ipConfig.mgmtIp} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, mgmtIp: v } })} mono placeholder="10.10.0.10/24" />
                <Field label="Management IPv6" value={selectedNode.ipConfig.mgmtIpv6} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, mgmtIpv6: v } })} mono placeholder="fd00:10::10/64" />
                <Field label="Loopback IP" value={selectedNode.ipConfig.loopbackIp} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, loopbackIp: v } })} mono placeholder="10.255.0.10/32" />
                <Field label="Signaling / CP IP" value={selectedNode.ipConfig.signalingIp} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, signalingIp: v } })} mono />
                <Field label="User-Plane IP" value={selectedNode.ipConfig.userPlaneIp} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, userPlaneIp: v } })} mono />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="BGP ASN" value={selectedNode.ipConfig.asn} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, asn: v } })} mono />
                  <Field label="VLAN(s)" value={selectedNode.ipConfig.vlans} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, vlans: v } })} mono />
                </div>
                <Field label="VRF Name" value={selectedNode.ipConfig.vrf} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, vrf: v } })} mono />
                <Field label="Slice S-NSSAI" value={selectedNode.ipConfig.sliceSnssai} onChange={(v) => onUpdateNode(selectedNode.id, { ipConfig: { ...selectedNode.ipConfig, sliceSnssai: v } })} mono placeholder="SST=1 / SD=000001" />
              </>
            )}

            {nodeTab === 'specs' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Capacity" value={selectedNode.specs.capacity} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, capacity: v } })} mono />
                  <SelectField
                    label="Redundancy"
                    value={selectedNode.specs.redundancy}
                    options={['Single', '1+1', 'N+1', 'Geo-HA', 'Active-Active']}
                    onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, redundancy: v as NetworkNode['specs']['redundancy'] } })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Subscribers" value={selectedNode.specs.subscribers} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, subscribers: v } })} mono />
                  <Field label="Software Version" value={selectedNode.specs.swVersion} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, swVersion: v } })} mono />
                </div>
                <Field label="Network Cards" value={selectedNode.specs.nic} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, nic: v } })} mono />
                <div className="grid grid-cols-3 gap-2">
                  <NumField label="vCPU" min={0} value={selectedNode.specs.vcpu} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, vcpu: v } })} />
                  <NumField label="RAM GB" min={0} value={selectedNode.specs.ramGb} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, ramGb: v } })} />
                  <NumField label="Stor TB" min={0} value={selectedNode.specs.storageTb} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, storageTb: v } })} />
                </div>
                <Field label="GPU / AI Accelerator" value={selectedNode.specs.gpuSpec} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, gpuSpec: v } })} placeholder="e.g. 4x GH200 MIG" />
                <Field label="L1 FEC Acceleration" value={selectedNode.specs.l1Accel} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, l1Accel: v } })} placeholder="e.g. Inline ACC100" />
                <div className="flex gap-4 pt-1">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={selectedNode.specs.rtKernel} onChange={(e) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rtKernel: e.target.checked } })} className="accent-sky-500" />
                    PREEMPT_RT
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={selectedNode.specs.sriovDpdk} onChange={(e) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, sriovDpdk: e.target.checked } })} className="accent-sky-500" />
                    SR-IOV / DPDK
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Site" value={selectedNode.specs.site} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, site: v } })} />
                  <Field label="Data Center" value={selectedNode.specs.dc} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, dc: v } })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Rack ID" value={selectedNode.specs.rackId} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rackId: v } })} mono />
                  <NumField label="Start RU" min={1} max={42} value={selectedNode.specs.rackRu} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rackRu: v } })} />
                  <NumField label="Height U" min={1} max={42} value={selectedNode.specs.rackHeightU} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rackHeightU: v } })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="PTP Sync Class" value={selectedNode.specs.ptpSyncClass} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, ptpSyncClass: v } })} mono />
                  <NumField label="Unit Cost (USD)" min={0} value={selectedNode.specs.unitCostUsd} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, unitCostUsd: v } })} />
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Link Inspector */}
      {selectedLink && (
        <>
          <div className="flex border-b border-slate-200 dark:border-[#24334b] px-2 pt-1.5 gap-1">
            {([['iface', 'Interface'], ['sla', 'Capacity & SLA'], ['ports', 'Ports & IPs']] as const).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setLinkTab(id)}
                className={`px-2.5 py-1.5 text-[11.5px] font-medium border-b-2 transition-colors ${
                  linkTab === id
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {linkTab === 'iface' && (
              <>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Apply Standards Preset (95+)</span>
                  <select
                    value=""
                    onChange={(e) => {
                      const p = PRESET_MAP[e.target.value];
                      if (!p) return;
                      onUpdateLink(selectedLink.id, {
                        interfaceName: p.name,
                        plane: p.plane,
                        protocol: p.protocol,
                        capacity: p.defaultCapacity,
                        mtu: p.defaultMtu,
                        latencyMs: p.defaultLatencyMs,
                        qos: p.qos,
                        dashed: p.dashed,
                      });
                    }}
                    className="w-full px-2 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Choose preset...</option>
                    {INTERFACE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.plane} · {p.protocol})
                      </option>
                    ))}
                  </select>
                </label>
                <Field label="Interface Label" value={selectedLink.interfaceName} onChange={(v) => onUpdateLink(selectedLink.id, { interfaceName: v })} mono />
                <SelectField
                  label="Plane"
                  value={selectedLink.plane}
                  options={['Control', 'User', 'SBA', 'IMS', 'AI-Plane', 'Mgmt', 'Sync', 'Optical']}
                  onChange={(v) => onUpdateLink(selectedLink.id, { plane: v as PlaneType })}
                />
                <Field label="Protocol" value={selectedLink.protocol} onChange={(v) => onUpdateLink(selectedLink.id, { protocol: v })} mono />
                <div className="grid grid-cols-2 gap-2">
                  <SelectField
                    label="Routing"
                    value={selectedLink.routing}
                    options={['orthogonal', 'bezier', 'straight', 'sba-bus']}
                    onChange={(v) => onUpdateLink(selectedLink.id, { routing: v as NetworkLink['routing'] })}
                  />
                  <SelectField
                    label="Arrows"
                    value={selectedLink.arrow}
                    options={['both', 'forward', 'none']}
                    onChange={(v) => onUpdateLink(selectedLink.id, { arrow: v as NetworkLink['arrow'] })}
                  />
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={selectedLink.dashed} onChange={(e) => onUpdateLink(selectedLink.id, { dashed: e.target.checked })} className="accent-sky-500" />
                  Dashed stroke
                </label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                    <input type="color" value={selectedLink.customColor || PLANE_STYLES[selectedLink.plane]?.color || '#38bdf8'} onChange={(e) => onUpdateLink(selectedLink.id, { customColor: e.target.value })} className="w-8 h-6 rounded bg-transparent cursor-pointer" />
                    Line color
                  </label>
                  {selectedLink.customColor && (
                    <button onClick={() => onUpdateLink(selectedLink.id, { customColor: undefined })} className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline">Use the plane color</button>
                  )}
                </div>
                <TextArea label="Link Notes" value={selectedLink.notes} onChange={(v) => onUpdateLink(selectedLink.id, { notes: v })} />
              </>
            )}

            {linkTab === 'sla' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Capacity" value={selectedLink.capacity} onChange={(v) => onUpdateLink(selectedLink.id, { capacity: v })} mono />
                  <NumField label="Utilization (%)" min={0} max={100} value={selectedLink.utilizationPct} onChange={(v) => onUpdateLink(selectedLink.id, { utilizationPct: v })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <NumField label="MTU (B)" min={1} max={65535} value={selectedLink.mtu} onChange={(v) => onUpdateLink(selectedLink.id, { mtu: v })} />
                  <NumField label="Latency ms" min={0} value={selectedLink.latencyMs} step={0.01} onChange={(v) => onUpdateLink(selectedLink.id, { latencyMs: v })} />
                  <NumField label="Dist (km)" min={0} value={selectedLink.distanceKm} onChange={(v) => onUpdateLink(selectedLink.id, { distanceKm: v })} />
                </div>
                <NumField label="Optical Budget (dB)" min={0} value={selectedLink.opticalBudgetDb} step={0.5} onChange={(v) => onUpdateLink(selectedLink.id, { opticalBudgetDb: v })} />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="QoS / 5QI / DSCP" value={selectedLink.qos} onChange={(v) => onUpdateLink(selectedLink.id, { qos: v })} mono />
                  <Field label="Media" value={selectedLink.media} onChange={(v) => onUpdateLink(selectedLink.id, { media: v })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="MEF Type" value={selectedLink.mefServiceType} onChange={(v) => onUpdateLink(selectedLink.id, { mefServiceType: v })} />
                  <NumField label="CIR Mbps" min={0} value={selectedLink.mefCirMbps} onChange={(v) => onUpdateLink(selectedLink.id, { mefCirMbps: v })} />
                  <NumField label="EIR Mbps" min={0} value={selectedLink.mefEirMbps} onChange={(v) => onUpdateLink(selectedLink.id, { mefEirMbps: v })} />
                </div>
              </>
            )}

            {linkTab === 'ports' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Src Port" value={selectedLink.srcPortName} onChange={(v) => onUpdateLink(selectedLink.id, { srcPortName: v })} mono />
                  <Field label="Dst Port" value={selectedLink.dstPortName} onChange={(v) => onUpdateLink(selectedLink.id, { dstPortName: v })} mono />
                </div>
                <Field label="Source IP" value={selectedLink.srcIp} onChange={(v) => onUpdateLink(selectedLink.id, { srcIp: v })} mono />
                <Field label="Destination IP" value={selectedLink.dstIp} onChange={(v) => onUpdateLink(selectedLink.id, { dstIp: v })} mono />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="VLAN ID" value={selectedLink.vlanId} onChange={(v) => onUpdateLink(selectedLink.id, { vlanId: v })} mono />
                  <Field label="VRF" value={selectedLink.vrf} onChange={(v) => onUpdateLink(selectedLink.id, { vrf: v })} mono />
                </div>
                <Field label="Redundancy" value={selectedLink.redundancy} onChange={(v) => onUpdateLink(selectedLink.id, { redundancy: v })} />
              </>
            )}
          </div>
        </>
      )}

      {/* Container Inspector */}
      {selectedContainer && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          <Field label="Zone Label" value={selectedContainer.label} onChange={(v) => onUpdateContainer(selectedContainer.id, { label: v })} />
          <Field label="Container Type" value={selectedContainer.containerType} onChange={(v) => onUpdateContainer(selectedContainer.id, { containerType: v })} />
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Zone Color</span>
            <input type="color" value={selectedContainer.color} onChange={(e) => onUpdateContainer(selectedContainer.id, { color: e.target.value })} className="w-full h-8 rounded bg-transparent cursor-pointer" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <NumField label="Width" min={120} value={selectedContainer.width} onChange={(v) => onUpdateContainer(selectedContainer.id, { width: v })} />
            <NumField label="Height" min={100} value={selectedContainer.height} onChange={(v) => onUpdateContainer(selectedContainer.id, { height: v })} />
          </div>
          {([
            ['region', 'Region'],
            ['vrf', 'VRF Name'],
            ['snssai', 'Slice S-NSSAI'],
            ['cloudVendor', 'Cloud Vendor'],
            ['complianceProfile', 'Compliance Profile'],
          ] as const).map(([k, label]) => (
            <Field key={k} label={label} value={selectedContainer.metadata[k] ?? ''} onChange={(v) => onUpdateContainer(selectedContainer.id, { metadata: { ...selectedContainer.metadata, [k]: v || undefined } })} />
          ))}
        </div>
      )}

      {selectedNote && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          <TextArea label="Note Text" value={selectedNote.text} onChange={(v) => onUpdateNote(selectedNote.id, { text: v })} />
          <NumField label="Text Size" min={8} max={48} value={selectedNote.fontSize} onChange={(v) => onUpdateNote(selectedNote.id, { fontSize: v })} />
          <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
            <input type="color" value={selectedNote.color ?? '#475569'} onChange={(e) => onUpdateNote(selectedNote.id, { color: e.target.value })} className="w-8 h-6 rounded bg-transparent cursor-pointer" />
            Text color
          </label>
        </div>
      )}

      {!selectedNode && !selectedLink && !selectedContainer && !selectedNote && selectedNodes.length < 2 && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400 gap-2">
          <CheckCircle2 className="w-6 h-6 text-slate-400/70" />
          Select any network element, interface link, zone or note to edit IP plans, VLANs, capacity, MTU, and hardware specs.
        </div>
      )}

      {(selectedNode || selectedLink || selectedContainer || selectedNote) && (
        <div className="p-3 border-t border-slate-200 dark:border-[#24334b]">
          <button
            onClick={onDeleteSelection}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Selected
          </button>
        </div>
      )}
    </aside>
  );
};

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  mono?: boolean;
  placeholder?: string;
}> = ({ label, value, onChange, mono, placeholder }) => (
  <label className="block space-y-1">
    <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 ${mono ? 'font-mono-tab' : ''}`}
    />
  </label>
);

export const NumField: React.FC<{
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}> = ({ label, ...rest }) => (
  <label className="block space-y-1">
    <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    <NumberInput {...rest} className={`${INPUT} font-mono-tab`} />
  </label>
);

const TextArea: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({ label, value, onChange }) => (
  <label className="block space-y-1">
    <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
  </label>
);

const SelectField: React.FC<{
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}> = ({ label, value, options, onChange }) => (
  <label className="block space-y-1">
    <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-2 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
    >
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  </label>
);
