import React, { useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Presentation,
  Search,
  Sparkles,
  Upload,
  X,
  Copy,
  Container,
  Server,
  Waves,
  Workflow,
} from 'lucide-react';
import { openVisio, VisioFile, VisioPage } from '../io/visioReader';
import { ArchitectureTemplate, CanvasGraph, ElementDefinition } from '../types/network';
import { ELEMENT_LIBRARY } from '../data/library';
import {
  autoVectorizePhoto,
  inspectPptxFile,
  parseCsvToGraph,
  parseJsonProject,
  parsePdfFile,
  parsePptxSlideToGraph,
  parseXmlToGraph,
  PdfPageResult,
  PptxInfo,
  ProjectRestore,
  readCsv,
} from '../io/importers';
import type { ExportFormat } from '../io/exporters';
import { t } from '../i18n';
import { looksLikeNetbox, netboxToGraph } from '../io/netbox';
import { readZip } from '../io/zipUtils';
import { parseDsl } from '../engine/dsl';
import { MAX_IMPORT_BYTES, safeImageDataUrl } from '../io/security';

export const TemplatesModal: React.FC<{
  templates: ArchitectureTemplate[];
  onClose: () => void;
  onLoad: (tpl: ArchitectureTemplate, mode: 'replace' | 'merge') => void;
  onStartBlank: () => void;
  onOpenWizard: () => void;
}> = ({ templates, onClose, onLoad, onStartBlank, onOpenWizard }) => {
  const [q, setQ] = useState('');
  const filtered = useMemo(
    () =>
      templates.filter(
        (t) =>
          !q.trim() ||
          `${t.name} ${t.domain} ${t.description} ${t.standards.join(' ')}`
            .toLowerCase()
            .includes(q.toLowerCase())
      ),
    [templates, q]
  );

  return (
    <ModalShell title="Architecture Templates (18 E2E Blueprints)" onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-56 max-w-md me-auto">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by 5G, Open RAN, VoNR, AI-RAN, 6G, IP/MPLS, MEF..."
            className="w-full ps-8 pe-3 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] focus:outline-none focus:border-sky-500"
          />
        </div>
        <button onClick={onOpenWizard} className="px-3 py-1.5 text-xs font-semibold rounded-md bg-violet-700 hover:bg-violet-800 text-white">
          Start wizard
        </button>
        <button
          onClick={() => {
            onStartBlank();
            onClose();
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#354b6e] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
        >
          Blank Canvas
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto pe-1">
        {filtered.map((t) => (
          <div
            key={t.id}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-[#24334b] bg-slate-50/70 dark:bg-[#0b111c]/60 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="text-[11px] text-sky-600 dark:text-sky-400 font-medium">{t.domain}</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{t.name}</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{t.description}</p>
              <div className="text-[10.5px] font-mono-tab text-slate-500 dark:text-slate-400 mt-2">
                {t.graph.nodes.length} nodes · {t.graph.links.length} links · {t.standards.slice(0, 3).join(', ')}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { onLoad(t, 'replace'); onClose(); }}
                className="flex-1 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                Replace Canvas
              </button>
              <button
                onClick={() => { onLoad(t, 'merge'); onClose(); }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#354b6e] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45] text-xs font-medium"
              >
                Merge
              </button>
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
};

export const ImportModal: React.FC<{
  currentGraph: CanvasGraph;
  otherGraphs: CanvasGraph[];
  onClose: () => void;
  onImportGraph: (g: CanvasGraph, mode: 'replace' | 'merge', msg: string, project?: ProjectRestore) => void;
  onLoadTraceImage: (dataUrl: string, fileName: string) => void;
}> = ({ currentGraph, otherGraphs, onClose, onImportGraph, onLoadTraceImage }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [mergeMode, setMergeMode] = useState<'replace' | 'merge'>('replace');

  // Pending PPTX slide selection state
  const [pptxPending, setPptxPending] = useState<PptxInfo | null>(null);
  const [pdfPending, setPdfPending] = useState<PdfPageResult[] | null>(null);
  const [visioPending, setVisioPending] = useState<VisioFile | null>(null);

  // Pending Photo choice state
  const [photoPending, setPhotoPending] = useState<{ dataUrl: string; fileName: string } | null>(null);

  const importPdfPage = (p: PdfPageResult, fileName: string) => {
    if (p.graph) onImportGraph(p.graph, mergeMode, `Imported ${p.graph.nodes.length} nodes & ${p.graph.links.length} links from PDF page ${p.index}`);
    else if (p.image) onLoadTraceImage(p.image, fileName);
    onClose();
  };

  const importVisioPage = (v: VisioFile, p: VisioPage) => {
    const g = v.read(p);
    onImportGraph(g, mergeMode, `Imported ${g.nodes.length} nodes & ${g.links.length} links from ${p.name}`);
    onClose();
  };

  /** NetBox data comes as several files, or as one ZIP. */
  const importNetbox = async (files: Array<{ name: string; text: string }>) => {
    const graph = netboxToGraph(
      files.flatMap((f): Array<{ name: string; rows?: string[][]; json?: unknown }> => {
        if (/\.csv$/i.test(f.name)) return [{ name: f.name, rows: readCsv(f.text) }];
        if (/\.json$/i.test(f.name)) return [{ name: f.name, json: JSON.parse(f.text) as unknown }];
        return [];
      })
    );
    onImportGraph(graph, mergeMode, `Imported ${graph.nodes.length} devices and ${graph.links.length} links from NetBox`);
    onClose();
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 1) return handleFile(files[0]);
    if (!files.length) return;
    setError('');
    setStatus(`Reading ${files.length} files...`);
    if (fileRef.current) fileRef.current.value = '';
    try {
      if (files.length > 50) throw new Error('Too many files selected at once (limit: 50 files).');
      const totalSize = files.reduce((sum, f) => sum + f.size, 0);
      if (totalSize > MAX_IMPORT_BYTES) {
        throw new Error(`Combined files are too large to import safely (${Math.round(totalSize / (1024 * 1024))} MB; limit 100 MB).`);
      }
      if (!files.every((f) => /\.(csv|json|txt)$/i.test(f.name))) throw new Error('Several files at once are only for CSV tables and NetBox data. Import other files one by one.');
      const read = await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() })));
      // A node table and a link table make one design
      if (read.every((f) => /\.csv$/i.test(f.name) && !looksLikeNetbox(readCsv(f.text)[0] ?? []))) {
        const graph = parseCsvToGraph(read);
        onImportGraph(graph, mergeMode, `Imported ${graph.nodes.length} nodes & ${graph.links.length} links from CSV`);
        onClose();
        return;
      }
      await importNetbox(read);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'These files could not be read.');
      setStatus('');
    }
  };

  const handleFile = async (file: File) => {
    setError('');
    setPptxPending(null);
    setPdfPending(null);
    setVisioPending(null);
    setPhotoPending(null);
    if (fileRef.current) fileRef.current.value = ''; // lets the same file be chosen again
    setStatus(`Reading ${file.name}...`);
    const ext = file.name.toLowerCase().split('.').pop() ?? '';

    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error(`This file is too large to import safely (${Math.round(file.size / (1024 * 1024))} MB; limit 100 MB).`);
      }
      if (ext === 'json') {
        const text = await file.text();
        let api: { results?: unknown[] } | null;
        try {
          api = JSON.parse(text.replace(/^\ufeff/, '') || 'null') as { results?: unknown[] } | null;
        } catch {
          throw new Error('This file is not valid JSON.');
        }
        if (Array.isArray(api?.results)) return await importNetbox([{ name: file.name, text }]);
        const { graph, project } = parseJsonProject(text);
        onImportGraph(graph, mergeMode, `Imported ${graph.nodes.length} nodes & ${graph.links.length} links from ${file.name}`, project);
        onClose();
      } else if (ext === 'xml' || ext === 'drawio') {
        const text = await file.text();
        const { graph, metadata } = await parseXmlToGraph(text);
        onImportGraph(graph, mergeMode, `Imported ${graph.nodes.length} nodes & ${graph.links.length} links from ${file.name}`, metadata && { metadata });
        onClose();
      } else if (ext === 'csv') {
        const text = await file.text();
        if (looksLikeNetbox(readCsv(text)[0] ?? [])) return await importNetbox([{ name: file.name, text }]);
        const graph = parseCsvToGraph([{ name: file.name, text }]);
        onImportGraph(graph, mergeMode, `Imported ${graph.nodes.length} nodes & ${graph.links.length} links from CSV`);
        onClose();
      } else if (ext === 'dsl' || ext === 'txt') {
        const text = await file.text();
        // Replace keeps what the text names; Merge adds the text as a second design
        const base = mergeMode === 'merge' ? { ...currentGraph, nodes: [], links: [], containers: [], annotations: [] } : currentGraph;
        const { graph, problems } = parseDsl(text, base, mergeMode === 'merge' ? [currentGraph, ...otherGraphs] : otherGraphs);
        if (problems.length) throw new Error(problems.slice(0, 6).join('\n') + (problems.length > 6 ? `\n+${problems.length - 6}` : ''));
        onImportGraph(graph, mergeMode, `Applied DSL from ${file.name}`);
        onClose();
      } else if (ext === 'zip') {
        const dec = new TextDecoder();
        await importNetbox([...(await readZip(await file.arrayBuffer()))].map(([name, data]) => ({ name, text: dec.decode(data) })));
      } else if (ext === 'pptx') {
        const info = await inspectPptxFile(file);
        if (info.slides.length === 1) {
          const g = parsePptxSlideToGraph(info.files, info.slides[0].xmlPath, info.slideW, info.slideH, info.slides[0].title);
          onImportGraph(g, mergeMode, `Imported PPTX slide (${g.nodes.length} elements)`);
          onClose();
        } else {
          setPptxPending(info);
          setStatus(`Found ${info.slides.length} slides. Pick a slide to import.`);
        }
      } else if (['vsdx', 'vsdm', 'vstx', 'vstm', 'vsd'].includes(ext)) {
        const v = await openVisio(file);
        if (v.pages.length === 1) importVisioPage(v, v.pages[0]);
        else {
          setVisioPending(v);
          setStatus(`Found ${v.pages.length} pages. Pick a page to import.`);
        }
      } else if (ext === 'pdf') {
        const pages = (await parsePdfFile(file)).filter((p) => p.graph || p.image);
        if (!pages.length) throw new Error('No diagram shapes or pictures were found in this PDF.');
        if (pages.length === 1) importPdfPage(pages[0], file.name);
        else {
          setPdfPending(pages);
          setStatus(`Found ${pages.length} pages with content. Pick a page to import.`);
        }
      } else if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) {
        const reader = new FileReader();
        reader.onload = () => {
          const safeUrl = safeImageDataUrl(reader.result);
          if (!safeUrl) {
            setError('This image format or content could not be verified safely.');
            setStatus('');
            return;
          }
          setPhotoPending({ dataUrl: safeUrl, fileName: file.name });
          setStatus('Choose how to import this photo:');
        };
        reader.readAsDataURL(file);
      } else {
        setError(`Unsupported file extension ".${ext}". Supported: Visio, PPTX, PDF, JSON, XML, Draw.io, CSV, DSL, PNG, JPG, WebP, SVG.`);
        setStatus('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file.');
      setStatus('');
    }
  };

  return (
    <ModalShell title="Multi-Format Import (Visio · PPTX · PDF · XML · JSON · Photos)" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">All parsing runs 100% locally in your browser.</span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0b111c] p-0.5 rounded-md">
            <button onClick={() => setMergeMode('replace')} className={`px-2 py-0.5 rounded text-[11px] font-medium ${mergeMode === 'replace' ? 'bg-sky-600 text-white' : 'text-slate-500'}`}>Replace</button>
            <button onClick={() => setMergeMode('merge')} className={`px-2 py-0.5 rounded text-[11px] font-medium ${mergeMode === 'merge' ? 'bg-sky-600 text-white' : 'text-slate-500'}`}>Merge</button>
          </div>
        </div>

        {/* File Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(Array.from(e.dataTransfer.files ?? []));
          }}
          onClick={() => fileRef.current?.click()}
          className="border-2 border-dashed border-slate-300 dark:border-[#354b6e] hover:border-sky-500 rounded-xl p-8 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-[#0b111c]/60"
        >
          <Upload className="w-7 h-7 text-sky-500 mx-auto mb-2" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Drop a file or click to browse</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tab">
            .vsdx · .pptx · .pdf · .json · .xml · .drawio · .csv · .dsl · .zip · .png · .jpg · .webp · .svg
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">From NetBox: choose the exported Devices, Cables, Interfaces and IP Addresses files together, or one ZIP.</div>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            multiple
            accept=".zip,.vsdx,.vsdm,.vstx,.vsd,.pptx,.pdf,.json,.xml,.drawio,.csv,.dsl,.txt,.png,.jpg,.jpeg,.webp,.svg"
            onChange={(e) => {
              handleFiles(Array.from(e.target.files ?? []));
            }}
          />
        </div>

        {/* PPTX Multi-Slide Picker */}
        {pptxPending && (
          <div className="space-y-2 border-t border-slate-200 dark:border-[#24334b] pt-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Select PPTX Slide to Import</div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {pptxPending.slides.map((sl) => (
                <button
                  key={sl.xmlPath}
                  onClick={() => {
                    try {
                      setError('');
                      const g = parsePptxSlideToGraph(pptxPending.files, sl.xmlPath, pptxPending.slideW, pptxPending.slideH, sl.title);
                      onImportGraph(g, mergeMode, `Imported ${g.nodes.length} nodes & ${g.links.length} links from slide ${sl.index}`);
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'This slide could not be read.');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#24334b] hover:border-sky-500 flex items-center justify-between text-xs text-start"
                >
                  <span className="font-medium truncate">Slide {sl.index}: {sl.title}</span>
                  <span className="font-mono-tab text-[11px] text-slate-500">{sl.shapeCount} shapes</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Visio Page Picker */}
        {visioPending && (
          <div className="space-y-2 border-t border-slate-200 dark:border-[#24334b] pt-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Select Visio Page to Import</div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {visioPending.pages.map((p, i) => (
                <button
                  key={p.path}
                  onClick={() => {
                    try {
                      setError('');
                      importVisioPage(visioPending, p);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'This page could not be read.');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#24334b] hover:border-sky-500 flex items-center justify-between text-xs text-start"
                >
                  <span className="font-medium truncate">Page {i + 1}: {p.name}</span>
                  <span className="font-mono-tab text-[11px] text-slate-500 shrink-0 ms-3">{p.shapeCount} shapes</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PDF Page Picker */}
        {pdfPending && (
          <div className="space-y-2 border-t border-slate-200 dark:border-[#24334b] pt-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Select PDF Page to Import</div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {pdfPending.map((p) => (
                <button
                  key={p.index}
                  onClick={() => importPdfPage(p, `PDF page ${p.index}`)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#24334b] hover:border-sky-500 flex items-center justify-between text-xs text-start"
                >
                  <span className="font-medium truncate">Page {p.index}: {p.title}</span>
                  <span className="font-mono-tab text-[11px] text-slate-500 shrink-0 ms-3">
                    {p.graph ? `${p.graph.nodes.length} nodes, ${p.graph.links.length} links` : 'picture to trace'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Photo Import Mode Picker */}
        {photoPending && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 dark:border-[#24334b] pt-3">
            <button
              onClick={() => {
                onLoadTraceImage(photoPending.dataUrl, photoPending.fileName);
                onClose();
              }}
              className="p-3.5 text-start rounded-xl border border-slate-200 dark:border-[#24334b] hover:border-sky-500 bg-slate-50 dark:bg-[#0b111c]"
            >
              <ImageIcon className="w-5 h-5 text-sky-500 mb-1.5" />
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Calibrated Trace Underlay</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Places photo behind canvas so you can trace with standard SVG icons.</p>
            </button>
            <button
              onClick={async () => {
                setStatus('Vectorizing image...');
                try {
                  const g = await autoVectorizePhoto(photoPending.dataUrl, photoPending.fileName);
                  onLoadTraceImage(photoPending.dataUrl, photoPending.fileName);
                  onImportGraph(g, mergeMode, `Found ${g.nodes.length} boxes in ${photoPending.fileName}. Set each element type in the Inspector.`);
                  onClose();
                } catch (err) {
                  setStatus('');
                  setError(err instanceof Error ? err.message : 'This picture could not be read.');
                }
              }}
              className="p-3.5 text-start rounded-xl border border-slate-200 dark:border-[#24334b] hover:border-emerald-500 bg-slate-50 dark:bg-[#0b111c]"
            >
              <Sparkles className="w-5 h-5 text-emerald-500 mb-1.5" />
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Auto-Vectorize Regions</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Detects diagram boxes with Canvas2D and places editable elements on top.</p>
            </button>
          </div>
        )}

        {status && <div className="text-xs text-sky-600 dark:text-sky-400">{status}</div>}
        {error && <div className="text-xs text-red-500 whitespace-pre-line">{error}</div>}
      </div>
    </ModalShell>
  );
};

export const ExportModal: React.FC<{
  onClose: () => void;
  onExport: (fmt: ExportFormat) => void;
}> = ({ onClose, onExport }) => {
  const cards: Array<{ fmt: Parameters<typeof onExport>[0]; title: string; sub: string; icon: React.ReactNode }> = [
    { fmt: 'pptx', title: 'PowerPoint (.pptx)', sub: 'Cover + HLD + LLD + editable table', icon: <Presentation className="w-5 h-5 text-orange-500" /> },
    { fmt: 'pdf', title: 'Multi-Page PDF (.pdf)', sub: 'A4 Landscape HLD, LLD & Standards Audit', icon: <FileText className="w-5 h-5 text-red-500" /> },
    { fmt: 'vsdx', title: 'Visio Drawing (.vsdx)', sub: 'HLD + LLD pages, glued links, layers, Shape Data', icon: <Workflow className="w-5 h-5 text-blue-600" /> },
    { fmt: 'xml', title: 'NetArch XML (.xml)', sub: 'Lossless telecom topology XML', icon: <FileCode2 className="w-5 h-5 text-sky-500" /> },
    { fmt: 'drawio', title: 'Draw.io XML (.drawio.xml)', sub: 'Round-trip diagrams.net format', icon: <FileCode2 className="w-5 h-5 text-indigo-400" /> },
    { fmt: 'json', title: 'Project Archive (.json)', sub: 'Full state, sub-canvases & milestones', icon: <FileJson className="w-5 h-5 text-emerald-500" /> },
    { fmt: 'html', title: 'Standalone HTML Report', sub: 'Single-file interactive HLD/LLD viewer', icon: <Globe className="w-5 h-5 text-sky-400" /> },
    { fmt: 'png', title: 'PNG Image (2× HD)', sub: 'Crisp raster for docs & slides', icon: <FileImage className="w-5 h-5 text-pink-500" /> },
    { fmt: 'png4x', title: 'PNG Print (4× 600 DPI)', sub: 'A3 poster engineering resolution', icon: <FileImage className="w-5 h-5 text-rose-500" /> },
    { fmt: 'jpeg', title: 'JPEG Photo (.jpg)', sub: 'Light-background compact photo', icon: <ImageIcon className="w-5 h-5 text-amber-500" /> },
    { fmt: 'clipboard', title: 'Copy PNG to Clipboard', sub: 'Instant paste (Ctrl+Shift+C)', icon: <Copy className="w-5 h-5 text-slate-400" /> },
    { fmt: 'svg', title: 'Vector SVG (.svg)', sub: 'Clean scalable engineering vector', icon: <FileImage className="w-5 h-5 text-teal-500" /> },
    { fmt: 'csv', title: 'CSV IP Plan & BOM', sub: 'Every node field, one table for Excel', icon: <FileSpreadsheet className="w-5 h-5 text-emerald-400" /> },
    { fmt: 'csv-links', title: 'CSV Link Matrix', sub: 'Every link field, one table for Excel', icon: <FileSpreadsheet className="w-5 h-5 text-emerald-600" /> },
    { fmt: 'netbox', title: 'NetBox Import Files (.zip)', sub: 'Sites, racks, devices, cables, IPs and VLANs', icon: <Server className="w-5 h-5 text-sky-600" /> },
    { fmt: 'containerlab', title: 'Containerlab Topology (.clab.yml)', sub: 'Run the IP design as a lab on SR Linux', icon: <Container className="w-5 h-5 text-violet-500" /> },
    { fmt: 'gnpy', title: 'GNPy Optical Files (.zip)', sub: 'Check OSNR of the DWDM lines with GNPy', icon: <Waves className="w-5 h-5 text-orange-500" /> },
    { fmt: 'md', title: 'Markdown LLD Report', sub: 'Git & Confluence documentation', icon: <FileText className="w-5 h-5 text-slate-400" /> },
  ];

  return (
    <ModalShell title="Export Suite" onClose={onClose} wide>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {cards.map((c) => (
          <button
            key={c.fmt}
            onClick={() => { onExport(c.fmt); onClose(); }}
            className="p-3 rounded-xl border border-slate-200 dark:border-[#24334b] hover:border-sky-500 bg-slate-50/70 dark:bg-[#0b111c]/60 flex items-start gap-3 text-start transition-colors"
          >
            <span className="mt-0.5 shrink-0">{c.icon}</span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">{c.title}</span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{c.sub}</span>
            </span>
          </button>
        ))}
      </div>
    </ModalShell>
  );
};

export const CommandPalette: React.FC<{
  onClose: () => void;
  onInsertElement: (el: ElementDefinition) => void;
  onAction: (action: string) => void;
}> = ({ onClose, onInsertElement, onAction }) => {
  const [q, setQ] = useState('');
  const quickActions = [
    { id: 'hld', label: 'Switch to HLD View' },
    { id: 'lld', label: 'Switch to LLD View' },
    { id: 'tour', label: 'Guided Tour' },
    { id: 'lang', label: 'العربية / English' },
    { id: 'wizard', label: 'Start Wizard: build a first design' },
    { id: 'fail', label: 'Failure Simulation' },
    { id: 'projects', label: 'Open Projects' },
    { id: 'save-file', label: 'Save Project to File' },
    { id: 'open-file', label: 'Open Project File' },
    { id: 'validate', label: 'Open Standards Validation Panel' },
    { id: 'ipam', label: 'Run Auto-IPAM CIDR Planner' },
    { id: 'layout', label: 'Auto-Layout: tidy zones, nodes and links' },
    { id: 'export-pptx', label: 'Export PowerPoint (.pptx)' },
    { id: 'export-vsdx', label: 'Export Visio Drawing (.vsdx)' },
    { id: 'export-pdf', label: 'Export Multi-Page PDF (.pdf)' },
    { id: 'export-xml', label: 'Export XML (.netarch.xml)' },
    { id: 'export-netbox', label: 'Export NetBox Import Files (.zip)' },
    { id: 'export-containerlab', label: 'Export Containerlab Topology (.clab.yml)' },
    { id: 'export-gnpy', label: 'Export GNPy Optical Files (.zip)' },
    { id: 'callflow', label: 'Call Flows: registration, PDU session, handover, VoNR' },
    { id: 'capacity', label: 'Capacity Calculator' },
    { id: 'export-json', label: 'Export Project JSON (.netarch.json)' },
  ].filter((a) => !q || `${a.label} ${t(a.label)}`.toLowerCase().includes(q.toLowerCase()));

  const matchingEls = ELEMENT_LIBRARY.filter(
    (e) =>
      !q ||
      `${e.label} ${e.shortCode} ${e.standardRef} ${e.aliases.join(' ')}`
        .toLowerCase()
        .includes(q.toLowerCase())
  ).slice(0, 12);

  return (
    <ModalShell title="Quick Insert & Command Palette (Ctrl+K or /)" onClose={onClose}>
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // Enter runs the first match
          if (matchingEls[0]) onInsertElement(matchingEls[0]);
          else if (quickActions[0]) onAction(quickActions[0].id);
          else return;
          onClose();
        }}
        placeholder="Type element (AMF, gNB, O-DU, P-CSCF, PTP) or command..."
        className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#0b111c] border border-slate-200 dark:border-[#24334b] focus:outline-none focus:border-sky-500 mb-3"
      />
      <div className="max-h-72 overflow-y-auto space-y-2">
        {matchingEls.length > 0 && (
          <div>
            <div className="text-[10.5px] font-semibold text-slate-500 px-2 mb-1">Insert Element</div>
            {matchingEls.map((el) => (
              <button
                key={el.id}
                onClick={() => { onInsertElement(el); onClose(); }}
                className="w-full px-2.5 py-1.5 rounded-md flex items-center justify-between text-xs hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">{el.label}</span>
                <span className="font-mono-tab text-[11px] text-slate-500">{el.standardRef}</span>
              </button>
            ))}
          </div>
        )}
        {quickActions.length > 0 && (
          <div>
            <div className="text-[10.5px] font-semibold text-slate-500 px-2 mb-1">Actions</div>
            {quickActions.map((a) => (
              <button
                key={a.id}
                onClick={() => { onAction(a.id); onClose(); }}
                className="w-full px-2.5 py-1.5 rounded-md text-start text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f2d45]"
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ModalShell title="Keyboard Shortcuts" onClose={onClose}>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
      {[
        ['/', 'Quick insert element'],
        ['Ctrl/Cmd + K', 'Command palette'],
        ['V / H / L / Z / T', 'Select / Pan / Connect / Zone / Note'],
        ['F', 'Failure simulation'],
        ['[ / ]', 'Toggle Library / Inspector'],
        ['Ctrl/Cmd + Z / Y', 'Undo / Redo'],
        ['Ctrl/Cmd + D', 'Duplicate selection'],
        ['Ctrl/Cmd + C / X / V', 'Copy / Cut / Paste'],
        ['Ctrl/Cmd + A', 'Select all nodes'],
        ['Drag on canvas', 'Box select (Shift adds)'],
        ['Space + drag', 'Pan canvas'],
        ['Arrow keys', 'Nudge selection (Shift: 1 px)'],
        ['Ctrl/Cmd + S / O', 'Save to file / Open file'],
        ['Delete / Backspace', 'Delete selected item'],
        ['Alt + Click node', 'Focus / Isolate connected path'],
        ['Ctrl/Cmd + Shift + C', 'Copy 2× PNG to clipboard'],
        ['Double-click label', 'Inline rename'],
        ['Double-click DC zone', 'Drill down to LLD sub-canvas'],
        ['?', 'Open shortcuts help'],
      ].map(([k, v]) => (
        <div key={k} className="flex items-center justify-between py-1.5 px-2 rounded bg-slate-50 dark:bg-[#0b111c] border border-slate-200/70 dark:border-[#24334b]">
          <span className="text-slate-600 dark:text-slate-300">{v}</span>
          <kbd className="font-mono-tab text-[10.5px] font-semibold text-sky-600 dark:text-sky-400">{k}</kbd>
        </div>
      ))}
    </div>
  </ModalShell>
);

export const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ title, onClose, wide, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
    onMouseDown={onClose}
  >
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className={`w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} max-h-full flex flex-col rounded-2xl bg-white dark:bg-[#111927] border border-slate-200 dark:border-[#354b6e] shadow-2xl overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#24334b] flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
        <button onClick={onClose} className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2d45]">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 sm:p-5 overflow-y-auto min-h-0">{children}</div>
    </div>
  </div>
);
