import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, PanelRightClose, Trash2, Wrench } from 'lucide-react';
import {
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  PlaneType,
  ValidationFinding,
} from '../types/network';
import { INTERFACE_PRESETS, PRESET_MAP } from '../data/interfaces';
import { BulkPatch } from '../engine/edit';
import { BulkEditor } from './BulkEditor';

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
  findings: ValidationFinding[];
  onUpdateNode: (id: string, patch: Partial<NetworkNode>) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onUpdateContainer: (id: string, patch: Partial<NetworkContainer>) => void;
  onDeleteSelection: () => void;
  onApplyFix: (fixType: string) => void;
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
    <aside className="no-print max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-40 max-md:shadow-2xl w-[332px] max-w-[92vw] shrink-0 flex flex-col bg-white dark:bg-[#111927] border-l border-slate-200 dark:border-[#24334b] h-full min-h-0 z-20">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#24334b] flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {selectedNode
              ? selectedNode.name
              : selectedLink
              ? `${selectedLink.interfaceName} Interface`
              : selectedContainer
              ? selectedContainer.label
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
                  className="self-start ml-5 flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600 text-white text-[10.5px] font-medium hover:bg-sky-700"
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
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Architecture Notes</span>
                  <textarea
                    rows={3}
                    value={selectedNode.notes}
                    onChange={(e) => onUpdateNode(selectedNode.id, { notes: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </label>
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
                <div className="grid grid-cols-3 gap-2">
                  <NumField label="vCPU" value={selectedNode.specs.vcpu} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, vcpu: v } })} />
                  <NumField label="RAM GB" value={selectedNode.specs.ramGb} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, ramGb: v } })} />
                  <NumField label="Stor TB" value={selectedNode.specs.storageTb} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, storageTb: v } })} />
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
                  <NumField label="Start RU" value={selectedNode.specs.rackRu} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rackRu: v } })} />
                  <NumField label="Height U" value={selectedNode.specs.rackHeightU} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, rackHeightU: Math.max(1, v) } })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="PTP Sync Class" value={selectedNode.specs.ptpSyncClass} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, ptpSyncClass: v } })} mono />
                  <NumField label="Unit Cost (USD)" value={selectedNode.specs.unitCostUsd} onChange={(v) => onUpdateNode(selectedNode.id, { specs: { ...selectedNode.specs, unitCostUsd: v } })} />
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
              </>
            )}

            {linkTab === 'sla' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Capacity" value={selectedLink.capacity} onChange={(v) => onUpdateLink(selectedLink.id, { capacity: v })} mono />
                  <NumField label="Utilization (%)" value={selectedLink.utilizationPct} onChange={(v) => onUpdateLink(selectedLink.id, { utilizationPct: Math.min(100, Math.max(0, v)) })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <NumField label="MTU (B)" value={selectedLink.mtu} onChange={(v) => onUpdateLink(selectedLink.id, { mtu: v })} />
                  <NumField label="Latency ms" value={selectedLink.latencyMs} step={0.01} onChange={(v) => onUpdateLink(selectedLink.id, { latencyMs: v })} />
                  <NumField label="Dist (km)" value={selectedLink.distanceKm} onChange={(v) => onUpdateLink(selectedLink.id, { distanceKm: v })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="QoS / 5QI / DSCP" value={selectedLink.qos} onChange={(v) => onUpdateLink(selectedLink.id, { qos: v })} mono />
                  <Field label="Media" value={selectedLink.media} onChange={(v) => onUpdateLink(selectedLink.id, { media: v })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="MEF Type" value={selectedLink.mefServiceType} onChange={(v) => onUpdateLink(selectedLink.id, { mefServiceType: v })} />
                  <NumField label="CIR Mbps" value={selectedLink.mefCirMbps} onChange={(v) => onUpdateLink(selectedLink.id, { mefCirMbps: v })} />
                  <NumField label="EIR Mbps" value={selectedLink.mefEirMbps} onChange={(v) => onUpdateLink(selectedLink.id, { mefEirMbps: v })} />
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
            <NumField label="Width" value={selectedContainer.width} onChange={(v) => onUpdateContainer(selectedContainer.id, { width: Math.max(120, v) })} />
            <NumField label="Height" value={selectedContainer.height} onChange={(v) => onUpdateContainer(selectedContainer.id, { height: Math.max(100, v) })} />
          </div>
        </div>
      )}

      {!selectedNode && !selectedLink && !selectedContainer && selectedNodes.length < 2 && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400 gap-2">
          <CheckCircle2 className="w-6 h-6 text-slate-400/70" />
          Select any network element, interface link, or zone container to edit IP plans, VLANs, capacity, MTU, and hardware specs.
        </div>
      )}

      {(selectedNode || selectedLink || selectedContainer) && (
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

const NumField: React.FC<{
  label: string;
  value: number;
  step?: number;
  onChange: (v: number) => void;
}> = ({ label, value, step = 1, onChange }) => (
  <label className="block space-y-1">
    <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    <input
      type="number"
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full px-2 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 font-mono-tab"
    />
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
