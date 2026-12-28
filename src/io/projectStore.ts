import { ProjectState } from '../types/network';

/** A saved project. IndexedDB holds far more than localStorage, so large trace images fit too. */
export interface ProjectRecord {
  id: string;
  title: string;
  customer: string;
  nodes: number;
  links: number;
  savedAt: number;
  state: ProjectState;
}
export type ProjectSummary = Omit<ProjectRecord, 'state'>;

const STATE_KEY = 'netarch-studio-pro-v1'; // same key as v1.0, so existing work opens as before
const META_KEY = 'netarch-studio-current';

let opening: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('netarch-studio', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' });
      req.result.createObjectStore('summaries', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const tx = (await db()).transaction(['projects', 'summaries'], mode);
  return new Promise<T>((resolve, reject) => {
    const req = work(tx);
    tx.oncomplete = () => resolve(req?.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage is not available.'));
  });
}

export const newProjectId = () => `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function toRecord(id: string, state: ProjectState, savedAt = Date.now()): ProjectRecord {
  return {
    id,
    title: state.metadata.title || 'Untitled',
    customer: state.metadata.customer,
    nodes: state.rootGraph.nodes.length,
    links: state.rootGraph.links.length,
    savedAt,
    state,
  };
}

export async function saveProject(rec: ProjectRecord): Promise<void> {
  const { state: _state, ...summary } = rec;
  await run('readwrite', (tx) => {
    tx.objectStore('projects').put(rec);
    tx.objectStore('summaries').put(summary);
  });
}
export const loadProject = (id: string) => run<ProjectRecord | undefined>('readonly', (tx) => tx.objectStore('projects').get(id));
export const deleteProject = (id: string) =>
  run<void>('readwrite', (tx) => {
    tx.objectStore('projects').delete(id);
    tx.objectStore('summaries').delete(id);
  });
export async function listProjects(): Promise<ProjectSummary[]> {
  const all = await run<ProjectSummary[]>('readonly', (tx) => tx.objectStore('summaries').getAll());
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

/** The project to open when the browser no longer says which one was open: the one saved last. */
export async function lastProject(): Promise<ProjectRecord | undefined> {
  const [last] = await listProjects();
  return last && loadProject(last.id);
}

/** The open project is mirrored in localStorage, because that can be read before the first paint. */
export function readMirror(): { id: string; savedAt: number; state: ProjectState | null; known: boolean } {
  let state: ProjectState | null = null;
  let meta: { id?: string; savedAt?: number } = {};
  try {
    const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as ProjectState | null;
    if (s?.rootGraph && Array.isArray(s.rootGraph.nodes)) state = s;
    meta = JSON.parse(localStorage.getItem(META_KEY) ?? '{}');
  } catch {
    // damaged or blocked storage: start from what could be read
  }
  return { known: !!meta.id, id: meta.id ?? newProjectId(), savedAt: state ? meta.savedAt ?? 0 : 0, state };
}
export function writeMirror(id: string, savedAt: number, state: ProjectState): boolean {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    localStorage.setItem(META_KEY, JSON.stringify({ id, savedAt }));
    return true;
  } catch {
    try {
      // Too large for the mirror: record which project is open, so the full copy is loaded next time
      localStorage.removeItem(STATE_KEY);
      localStorage.setItem(META_KEY, JSON.stringify({ id, savedAt: 0 }));
    } catch {
      // storage is blocked altogether
    }
    return false;
  }
}

/* ------------------------------- Real files ------------------------------- */

interface FilePicker {
  showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (o: object) => Promise<FileSystemFileHandle[]>;
}
const picker = () => window as unknown as FilePicker;
const TYPES = [{ description: 'NetArch project', accept: { 'application/json': ['.json'] } }];
export const isCancel = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export const projectJson = (state: ProjectState) => JSON.stringify(state, null, 2);
export const canSaveInPlace = () => typeof picker().showSaveFilePicker === 'function';

export const pickSaveFile = (suggestedName: string) => picker().showSaveFilePicker!({ suggestedName, types: TYPES });
export async function writeFile(handle: FileSystemFileHandle, text: string) {
  const w = await handle.createWritable();
  await w.write(text);
  await w.close();
}

/** Opens a project file. The handle is null where the browser cannot save back to the same file. */
export async function pickProjectFile(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
  if (picker().showOpenFilePicker) {
    const [handle] = await picker().showOpenFilePicker!({ types: TYPES });
    return { file: await handle.getFile(), handle };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = () => resolve(input.files?.[0] ? { file: input.files[0], handle: null } : null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
