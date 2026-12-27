import React, { useCallback, useEffect, useState } from 'react';
import { Copy, FilePlus2, FolderOpen, Save, Trash2 } from 'lucide-react';
import { ModalShell } from './Modals';
import { listProjects, ProjectSummary } from '../io/projectStore';

interface ProjectsModalProps {
  currentId: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDuplicate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenFile: () => void;
  onSaveFile: () => void;
}

const action = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#24334b] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]';

export const ProjectsModal: React.FC<ProjectsModalProps> = ({ currentId, onClose, onOpen, onNew, onDuplicate, onDelete, onOpenFile, onSaveFile }) => {
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    listProjects()
      .then(setItems)
      .catch(() => setError('This browser is blocking storage, so projects cannot be listed. Use Save to file instead.'));
  }, []);
  useEffect(refresh, [refresh]);

  const act = (work: Promise<void>) => work.then(refresh).catch(() => setError('That change could not be saved.'));

  return (
    <ModalShell title="Projects" onClose={onClose} wide>
      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={onNew} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium">
          <FilePlus2 className="w-3.5 h-3.5" /> New project
        </button>
        <button onClick={onOpenFile} className={action}><FolderOpen className="w-3.5 h-3.5" /> Open file</button>
        <button onClick={onSaveFile} className={action}><Save className="w-3.5 h-3.5" /> Save current to file</button>
      </div>
      {error && <div className="text-xs text-red-500 mb-2">{error}</div>}
      <div className="max-h-[52vh] overflow-y-auto space-y-1.5">
        {items?.map((p) => (
          <div key={p.id} data-project={p.id} className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${p.id === currentId ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/30' : 'border-slate-200 dark:border-[#24334b]'}`}>
            <button onClick={() => onOpen(p.id)} className="flex-1 min-w-0 text-start">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {p.title}
                {p.id === currentId && <span className="ms-2 text-[10.5px] font-medium text-sky-600 dark:text-sky-400">Open now</span>}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {[p.customer, `${p.nodes} nodes`, `${p.links} links`, new Date(p.savedAt).toLocaleString()].filter(Boolean).join(' · ')}
              </div>
            </button>
            {confirmId === p.id ? (
              <span className="flex items-center gap-2 text-[11px] shrink-0">
                <span className="text-slate-600 dark:text-slate-300">Delete for good?</span>
                <button onClick={() => { setConfirmId(null); act(onDelete(p.id)); }} className="px-2 py-1 rounded bg-red-600 text-white font-medium">Delete</button>
                <button onClick={() => setConfirmId(null)} className="px-2 py-1 rounded border border-slate-300 dark:border-[#354b6e]">Keep</button>
              </span>
            ) : (
              <span className="flex items-center gap-1 shrink-0">
                <button title="Duplicate project" onClick={() => act(onDuplicate(p.id))} className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"><Copy className="w-3.5 h-3.5" /></button>
                <button title="Delete project" onClick={() => setConfirmId(p.id)} className="p-1.5 rounded text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"><Trash2 className="w-3.5 h-3.5" /></button>
              </span>
            )}
          </div>
        ))}
        {!items && !error && <div className="py-6 text-center text-xs text-slate-500">Loading projects...</div>}
      </div>
      <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
        Projects are kept in this browser only. Clearing browser data removes them, so save important work to a file.
      </p>
    </ModalShell>
  );
};
