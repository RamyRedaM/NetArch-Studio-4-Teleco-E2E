import React, { useState } from 'react';
import { NetworkLink, NetworkNode } from '../types/network';
import { BulkPatch } from '../engine/edit';

type Part = keyof BulkPatch;
interface FieldSpec {
  part: Part;
  key: string;
  label: string;
  options?: string[];
  number?: boolean;
}
const NODE_FIELDS: FieldSpec[] = [
  { part: 'node', key: 'vendor', label: 'Vendor' },
  { part: 'node', key: 'model', label: 'Model / Profile' },
  { part: 'node', key: 'deployment', label: 'Deployment', options: ['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'] },
  { part: 'node', key: 'status', label: 'Lifecycle Status', options: ['Existing', 'New', 'Swap', 'Retire'] },
  { part: 'specs', key: 'redundancy', label: 'Redundancy', options: ['Single', '1+1', 'N+1', 'Geo-HA', 'Active-Active'] },
  { part: 'specs', key: 'site', label: 'Site' },
  { part: 'specs', key: 'dc', label: 'Data Centre' },
  { part: 'specs', key: 'rackId', label: 'Rack' },
  { part: 'ip', key: 'vrf', label: 'VRF' },
  { part: 'ip', key: 'vlans', label: 'VLANs' },
  { part: 'ip', key: 'sliceSnssai', label: 'S-NSSAI' },
  { part: 'specs', key: 'swVersion', label: 'Software Version' },
];
const LINK_FIELDS: FieldSpec[] = [
  { part: 'link', key: 'capacity', label: 'Capacity' },
  { part: 'link', key: 'mtu', label: 'MTU (B)', number: true },
  { part: 'link', key: 'vrf', label: 'VRF' },
];
const box = 'w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500';

/** Changes one or more fields on every selected node. Fields left alone keep their own values. */
export const BulkEditor: React.FC<{
  nodes: NetworkNode[];
  links: NetworkLink[];
  onApply: (patch: BulkPatch) => void;
}> = ({ nodes, links, onApply }) => {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const id = (f: FieldSpec) => `${f.part}.${f.key}`;

  const current = (f: FieldSpec): string | null => {
    const values = new Set(
      f.part === 'link'
        ? links.map((l) => String(l[f.key as keyof NetworkLink] ?? ''))
        : nodes.map((n) => String((f.part === 'node' ? n : f.part === 'ip' ? n.ipConfig : n.specs)[f.key as never] ?? ''))
    );
    return values.size === 1 ? [...values][0] : null;
  };

  const apply = () => {
    const patch: BulkPatch = { node: {}, ip: {}, specs: {}, link: {} };
    for (const f of [...NODE_FIELDS, ...LINK_FIELDS]) {
      const v = draft[id(f)];
      if (v === undefined) continue;
      if (f.number && !(Number(v) > 0)) continue;
      (patch[f.part] as Record<string, unknown>)[f.key] = f.number ? Number(v) : v;
    }
    onApply(patch);
    setDraft({});
  };

  const render = (f: FieldSpec) => {
    const cur = current(f);
    const v = draft[id(f)];
    const changed = v !== undefined;
    const cls = `${box} ${changed ? 'border-sky-500' : 'border-slate-200 dark:border-[#24334b]'}`;
    const set = (value: string) => setDraft((d) => ({ ...d, [id(f)]: value }));
    return (
      <label key={id(f)} className="block space-y-1">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">{f.label}</span>
        {f.options ? (
          <select value={v ?? cur ?? ''} onChange={(e) => set(e.target.value)} className={cls}>
            {cur === null && !changed && <option value="">Mixed</option>}
            {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input type={f.number ? 'number' : 'text'} value={v ?? cur ?? ''} placeholder={cur === null ? 'Mixed' : ''} onChange={(e) => set(e.target.value)} className={cls} />
        )}
      </label>
    );
  };

  const count = Object.keys(draft).length;
  return (
    <>
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">{NODE_FIELDS.map(render)}</div>
        {links.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#24334b] space-y-2">
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">{links.length} link{links.length === 1 ? '' : 's'} between these nodes</div>
            <div className="grid grid-cols-2 gap-2">{LINK_FIELDS.map(render)}</div>
          </div>
        )}
      </div>
      <div className="p-3 border-t border-slate-200 dark:border-[#24334b] flex gap-2">
        <button disabled={!count} onClick={apply} className="flex-1 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium">
          {count ? `Apply ${count} change${count === 1 ? '' : 's'} to ${nodes.length} nodes` : 'Change a field to apply it'}
        </button>
        {count > 0 && <button onClick={() => setDraft({})} className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-[#24334b] text-xs">Reset</button>}
      </div>
    </>
  );
};
