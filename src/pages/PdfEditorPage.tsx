import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronRight,
  Copy,
  Eraser,
  FileEdit,
  Highlighter,
  ImagePlus,
  Link2,
  Loader2,
  MousePointer2,
  PenTool,
  Plus,
  RotateCcw,
  RotateCw,
  ScanText,
  Shapes,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../lib/context';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type ToolId = 'edit-text' | 'text' | 'link' | 'image' | 'sign' | 'whiteout' | 'highlight' | 'shape';
type ShapeKind = 'rect' | 'ellipse' | 'line';

interface PdfTextBlock {
  id: string;
  pageIndex: number;
  x: number; // normalized 0..1 relative to page display width
  y: number; // normalized 0..1 relative to top
  w: number;
  h: number;
  text: string;
  fontSizePct: number;
}

interface PdfOverlay {
  id: string;
  pageIndex: number;
  kind: 'text' | 'edit-text' | 'whiteout' | 'highlight' | 'image' | 'shape' | 'link';
  x: number; // 0..1 from left
  y: number; // 0..1 from top
  w: number; // 0..1
  h: number; // 0..1
  text?: string;
  url?: string;
  fontSize?: number; // px at 1.0 scale
  bold?: boolean;
  color?: string;
  dataUrl?: string;
  shapeKind?: ShapeKind;
}

interface PageMeta {
  index: number;
  width: number;
  height: number;
  rotation: number;
}

interface PageCanvasProps {
  pdfBytes: Uint8Array;
  pageMeta: PageMeta;
  zoom: number;
  tool: ToolId;
  fontSize: number;
  color: string;
  bold: boolean;
  shapeKind: ShapeKind;
  overlays: PdfOverlay[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAddOverlay: (ov: PdfOverlay) => void;
  onUpdateOverlay: (id: string, patch: Partial<PdfOverlay>) => void;
  onDeleteOverlay: (id: string) => void;
  onPageAction: (action: 'delete' | 'rotL' | 'rotR' | 'zoomIn' | 'zoomOut' | 'insertAfter') => void;
  canDelete: boolean;
  t: (k: string) => string;
  onRequestLink: (x: number, y: number, pageIndex: number) => void;
}

function uid() {
  return `ov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function InteractivePdfPage({
  pdfBytes,
  pageMeta,
  zoom,
  tool,
  fontSize,
  color,
  bold,
  shapeKind,
  overlays,
  selectedId,
  onSelect,
  onAddOverlay,
  onUpdateOverlay,
  onDeleteOverlay,
  onPageAction,
  canDelete,
  t,
  onRequestLink,
}: PageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ w: 680, h: 960 });
  const [textBlocks, setTextBlocks] = useState<PdfTextBlock[]>([]);
  const [dragRect, setDragRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [movingId, setMovingId] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Render PDF page + extract clickable text blocks for "Matnni tahrirlash"
  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const run = async () => {
      try {
        const copy = new Uint8Array(pdfBytes.length);
        copy.set(pdfBytes);
        const doc = await pdfjsLib.getDocument({ data: copy }).promise;
        if (cancelled) return;
        const page = await doc.getPage(pageMeta.index + 1);
        if (cancelled || !canvasRef.current) return;

        const baseScale = 1.25 * zoom;
        const viewport = page.getViewport({ scale: baseScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        setDims({ w: Math.round(viewport.width), h: Math.round(viewport.height) });

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;

        // Extract text boxes for direct editing
        const tc = await page.getTextContent();
        if (cancelled) return;
        const blocks: PdfTextBlock[] = [];
        for (const raw of tc.items) {
          if (!('str' in raw) || !raw.str || !raw.str.trim()) continue;
          const tx = pdfjsLib.Util.transform(viewport.transform, raw.transform);
          const fontH = Math.max(8, Math.hypot(tx[2], tx[3]));
          const xPx = tx[4];
          const yPx = tx[5] - fontH * 0.85;
          const wPx = Math.max(18, raw.width * baseScale);
          blocks.push({
            id: `tb_${pageMeta.index}_${blocks.length}`,
            pageIndex: pageMeta.index,
            x: xPx / viewport.width,
            y: yPx / viewport.height,
            w: wPx / viewport.width,
            h: (fontH * 1.18) / viewport.height,
            text: raw.str,
            fontSizePct: fontH / baseScale,
          });
        }
        setTextBlocks(blocks);
      } catch {
        // cancelled render
      }
    };
    run();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfBytes, pageMeta.index, pageMeta.rotation, zoom]);

  // Move existing overlay smoothly
  useEffect(() => {
    if (!movingId) return;
    const onMove = (e: MouseEvent) => {
      if (!stageRef.current) return;
      const r = stageRef.current.getBoundingClientRect();
      const dx = (e.clientX - movingId.startX) / r.width;
      const dy = (e.clientY - movingId.startY) / r.height;
      onUpdateOverlay(movingId.id, {
        x: Math.max(0, Math.min(0.95, movingId.origX + dx)),
        y: Math.max(0, Math.min(0.95, movingId.origY + dy)),
      });
    };
    const onUp = () => setMovingId(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [movingId, onUpdateOverlay]);

  const toNorm = (e: React.MouseEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };

  const handleStageMouseDown = (e: React.MouseEvent) => {
    if (e.target !== stageRef.current && e.target !== canvasRef.current) return;
    onSelect(null);
    const pt = toNorm(e);

    if (tool === 'text') {
      const id = uid();
      onAddOverlay({
        id,
        pageIndex: pageMeta.index,
        kind: 'text',
        x: pt.x,
        y: pt.y,
        w: 0.28,
        h: 0.04,
        text: '',
        fontSize,
        bold,
        color,
      });
      onSelect(id);
      return;
    }

    if (tool === 'link') {
      onRequestLink(pt.x, pt.y, pageMeta.index);
      return;
    }

    if (tool === 'whiteout' || tool === 'highlight' || tool === 'shape') {
      setDragRect({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y });
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (!dragRect) return;
    const pt = toNorm(e);
    setDragRect({ ...dragRect, x1: pt.x, y1: pt.y });
  };

  const handleStageMouseUp = () => {
    if (!dragRect) return;
    const x = Math.min(dragRect.x0, dragRect.x1);
    const y = Math.min(dragRect.y0, dragRect.y1);
    const w = Math.abs(dragRect.x1 - dragRect.x0);
    const h = Math.abs(dragRect.y1 - dragRect.y0);
    setDragRect(null);

    if (w < 0.015 && h < 0.01) return;
    const id = uid();
    if (tool === 'whiteout') {
      onAddOverlay({ id, pageIndex: pageMeta.index, kind: 'whiteout', x, y, w, h });
    } else if (tool === 'highlight') {
      onAddOverlay({ id, pageIndex: pageMeta.index, kind: 'highlight', x, y, w, h, color: color === '#111827' ? '#FACC15' : color });
    } else if (tool === 'shape') {
      onAddOverlay({ id, pageIndex: pageMeta.index, kind: 'shape', x, y, w, h, color, shapeKind });
    }
    onSelect(id);
  };

  const pageOverlays = overlays.filter((o) => o.pageIndex === pageMeta.index);
  const cursorClass =
    tool === 'text' || tool === 'link'
      ? 'cursor-text'
      : tool === 'whiteout' || tool === 'highlight' || tool === 'shape'
      ? 'cursor-crosshair'
      : 'cursor-default';

  return (
    <div className="flex flex-col items-center gap-2.5">
      {/* Per-page micro action strip matching image_2f443850.png */}
      <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-sm text-xs">
        <span className="font-mono-num font-semibold text-[var(--accent)] px-1.5">{pageMeta.index + 1}</span>
        <button
          type="button"
          disabled={!canDelete}
          onClick={() => onPageAction('delete')}
          className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] disabled:opacity-35 cursor-pointer"
          title={t('pdf.delete_page')}
        >
          <Trash2 size={14} />
        </button>
        <button
          type="button"
          onClick={() => onPageAction('zoomOut')}
          className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
          title="Zoom out"
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={() => onPageAction('zoomIn')}
          className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
          title="Zoom in"
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          onClick={() => onPageAction('rotL')}
          className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
          title={t('pdf.rotate_left')}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          onClick={() => onPageAction('rotR')}
          className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
          title={t('pdf.rotate_right')}
        >
          <RotateCw size={14} />
        </button>
        <span className="w-px h-4 bg-[var(--border)] mx-0.5" />
        <button
          type="button"
          onClick={() => onPageAction('insertAfter')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-secondary)] font-medium cursor-pointer"
        >
          <Plus size={13} /> {t('pdf.add_page_here')}
        </button>
      </div>

      {/* Interactive Direct-on-Page Canvas Stage */}
      <div
        ref={stageRef}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        style={{ width: dims.w, height: dims.h, maxWidth: '100%' }}
        className={`relative bg-white shadow-2xl rounded-[4px] border border-black/15 select-none overflow-hidden ${cursorClass}`}
      >
        <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />

        {/* Existing PDF Text Blocks overlay when "Matnni tahrirlash" is active */}
        {tool === 'edit-text' &&
          textBlocks.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const id = uid();
                onAddOverlay({
                  id,
                  pageIndex: pageMeta.index,
                  kind: 'edit-text',
                  x: tb.x,
                  y: tb.y,
                  w: Math.max(0.04, tb.w + 0.012),
                  h: Math.max(0.022, tb.h + 0.004),
                  text: tb.text,
                  fontSize: Math.round(Math.max(10, Math.min(36, tb.fontSizePct))),
                  bold: false,
                  color: '#111827',
                });
                onSelect(id);
              }}
              style={{
                left: `${tb.x * 100}%`,
                top: `${tb.y * 100}%`,
                width: `${Math.max(tb.w, 0.02) * 100}%`,
                height: `${Math.max(tb.h, 0.016) * 100}%`,
              }}
              title={tb.text}
              className="absolute border border-dashed border-sky-500/25 hover:border-[#0146D1] hover:bg-[#0146D1]/15 rounded-[2px] cursor-text transition-colors"
            />
          ))}

        {/* Drag preview rectangle */}
        {dragRect && (
          <div
            style={{
              left: `${Math.min(dragRect.x0, dragRect.x1) * 100}%`,
              top: `${Math.min(dragRect.y0, dragRect.y1) * 100}%`,
              width: `${Math.abs(dragRect.x1 - dragRect.x0) * 100}%`,
              height: `${Math.abs(dragRect.y1 - dragRect.y0) * 100}%`,
            }}
            className={`absolute pointer-events-none border-2 border-dashed ${
              tool === 'whiteout'
                ? 'bg-white/95 border-slate-500'
                : tool === 'highlight'
                ? 'bg-yellow-300/45 border-amber-500'
                : 'border-[var(--accent)] bg-[var(--accent)]/10'
            }`}
          />
        )}

        {/* Placed Overlays */}
        {pageOverlays.map((ov) => {
          const isSel = selectedId === ov.id;
          const style: React.CSSProperties = {
            left: `${ov.x * 100}%`,
            top: `${ov.y * 100}%`,
            width: `${ov.w * 100}%`,
            height: ov.kind === 'text' ? 'auto' : `${ov.h * 100}%`,
          };

          const startDrag = (e: React.MouseEvent) => {
            e.stopPropagation();
            onSelect(ov.id);
            setMovingId({ id: ov.id, startX: e.clientX, startY: e.clientY, origX: ov.x, origY: ov.y });
          };

          if (ov.kind === 'whiteout') {
            return (
              <div
                key={ov.id}
                onMouseDown={startDrag}
                style={style}
                className={`absolute bg-white cursor-move ${isSel ? 'ring-2 ring-sky-500' : 'hover:ring-1 hover:ring-slate-400'}`}
              >
                {isSel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOverlay(ov.id);
                    }}
                    className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          }

          if (ov.kind === 'highlight') {
            return (
              <div
                key={ov.id}
                onMouseDown={startDrag}
                style={{ ...style, backgroundColor: `${ov.color || '#FACC15'}66` }}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-amber-500' : ''}`}
              >
                {isSel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOverlay(ov.id);
                    }}
                    className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          }

          if (ov.kind === 'shape') {
            return (
              <div
                key={ov.id}
                onMouseDown={startDrag}
                style={{
                  ...style,
                  border: ov.shapeKind === 'line' ? 'none' : `2.5px solid ${ov.color || '#1F5EFF'}`,
                  borderBottom: ov.shapeKind === 'line' ? `3px solid ${ov.color || '#1F5EFF'}` : undefined,
                  borderRadius: ov.shapeKind === 'ellipse' ? '9999px' : '2px',
                }}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-sky-500 ring-offset-1' : ''}`}
              >
                {isSel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOverlay(ov.id);
                    }}
                    className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          }

          if (ov.kind === 'image' && ov.dataUrl) {
            return (
              <div
                key={ov.id}
                onMouseDown={startDrag}
                style={style}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-sky-500' : 'hover:ring-1 hover:ring-sky-400'}`}
              >
                <img src={ov.dataUrl} alt="" className="w-full h-full object-contain pointer-events-none" />
                {isSel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOverlay(ov.id);
                    }}
                    className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          }

          // Editable text, replaced text, or link
          return (
            <div
              key={ov.id}
              onMouseDown={startDrag}
              style={{
                left: `${ov.x * 100}%`,
                top: `${ov.y * 100}%`,
                minWidth: ov.kind === 'edit-text' ? `${ov.w * 100}%` : 80,
                minHeight: ov.kind === 'edit-text' ? `${ov.h * 100}%` : undefined,
                backgroundColor: ov.kind === 'edit-text' ? '#ffffff' : 'transparent',
                display: 'flex',
                alignItems: 'center',
              }}
              className={`absolute group ${isSel ? 'ring-2 ring-[#0146D1] z-20 rounded-[2px] shadow-sm' : 'hover:ring-1 hover:ring-sky-500 z-10'}`}
            >
              <input
                type="text"
                autoFocus={isSel}
                value={ov.text || ''}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(ov.id);
                }}
                onChange={(e) => onUpdateOverlay(ov.id, { text: e.target.value })}
                placeholder={ov.kind === 'link' ? ov.url : '...'}
                style={{
                  fontSize: `${(ov.fontSize || 12) * zoom * 1.18}px`,
                  fontWeight: ov.bold ? 700 : 400,
                  color: ov.kind === 'link' ? '#1d4ed8' : ov.color || '#111827',
                  textDecoration: ov.kind === 'link' ? 'underline' : 'none',
                  width: `${Math.max(4, (ov.text?.length || 4) + 2)}ch`,
                }}
                className="bg-transparent outline-none px-0.5 py-0 leading-tight max-w-[520px]"
              />
              {isSel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteOverlay(ov.id);
                  }}
                  className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PdfEditorPage() {
  const { t, authHeaders, showToast } = useApp();
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('document.pdf');
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);

  // Active tool ribbon state — default to inline text editing inside uploaded PDFs
  const [tool, setTool] = useState<ToolId>('edit-text');
  const [fontSize, setFontSize] = useState(12);
  const [color, setColor] = useState('#111827');
  const [bold, setBold] = useState(false);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [zoom, setZoom] = useState(1);

  // Overlays & undo stack
  const [overlays, setOverlays] = useState<PdfOverlay[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Signature modal
  const [signOpen, setSignOpen] = useState(false);
  const signCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const signDrawingRef = useRef(false);

  // Link modal
  const [linkDraft, setLinkDraft] = useState<{ x: number; y: number; pageIndex: number; url: string; label: string } | null>(null);

  // OCR text analysis state
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const applyPdfBytes = async (bytes: Uint8Array, nextName?: string) => {
    const doc = await PDFDocument.load(bytes);
    const meta: PageMeta[] = doc.getPages().map((p, idx) => ({
      index: idx,
      width: Math.round(p.getWidth()),
      height: Math.round(p.getHeight()),
      rotation: p.getRotation().angle,
    }));
    setPdfBytes(bytes);
    setPages(meta);
    if (nextName) setFileName(nextName);
  };

  const handleLoadFile = async (file: File) => {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!isPdf && !isImage) {
      showToast('PDF, PNG, JPG, WEBP');
      return;
    }
    setBusy(true);
    try {
      if (isPdf) {
        const buf = new Uint8Array(await file.arrayBuffer());
        await applyPdfBytes(buf, file.name);
      } else {
        // Wrap uploaded image into a single-page PDF so every editor & OCR tool works identically
        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.create();
        let embedded;
        if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
          embedded = await doc.embedPng(rawBytes);
        } else if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
          embedded = await doc.embedJpg(rawBytes);
        } else {
          // Convert WEBP to PNG via canvas
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = reject;
            r.readAsDataURL(file);
          });
          const pngBuf = await new Promise<ArrayBuffer>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              const c = document.createElement('canvas');
              c.width = img.naturalWidth;
              c.height = img.naturalHeight;
              c.getContext('2d')?.drawImage(img, 0, 0);
              c.toBlob((blob) => {
                if (!blob) return reject(new Error('BLOB_ERR'));
                blob.arrayBuffer().then(resolve).catch(reject);
              }, 'image/png');
            };
            img.onerror = reject;
            img.src = dataUrl;
          });
          embedded = await doc.embedPng(pngBuf);
        }
        const pageWidth = 595;
        const pageHeight = Math.round((embedded.height / Math.max(1, embedded.width)) * pageWidth);
        const page = doc.addPage([pageWidth, Math.max(300, pageHeight)]);
        page.drawImage(embedded, { x: 0, y: 0, width: pageWidth, height: Math.max(300, pageHeight) });
        const saved = await doc.save();
        await applyPdfBytes(new Uint8Array(saved), file.name.replace(/\.[^.]+$/, '.pdf'));
      }
      setOverlays([]);
      setSelectedId(null);
      setOcrText('');
      setOcrOpen(false);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeText = async () => {
    if (!pdfBytes) return;
    setOcrOpen(true);
    setOcrLoading(true);
    setOcrText('');
    try {
      const copy = new Uint8Array(pdfBytes.length);
      copy.set(pdfBytes);
      const doc = await pdfjsLib.getDocument({ data: copy }).promise;
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const off = document.createElement('canvas');
      off.width = Math.floor(viewport.width);
      off.height = Math.floor(viewport.height);
      const ctx = off.getContext('2d');
      if (!ctx) throw new Error('NO_CANVAS');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, off.width, off.height);
      await page.render({ canvasContext: ctx, viewport, canvas: off }).promise;
      const dataUrl = off.toDataURL('image/png');
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');

      const res = await fetch('/api/pdf/analyze-text', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ imageBase64: base64, mimeType: 'image/png' }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; text?: string; error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP_${res.status}`);
      setOcrText(json.text || '');
    } catch {
      showToast(t('errors.server'));
    } finally {
      setOcrLoading(false);
    }
  };

  const handleInsertOcrText = () => {
    const clean = ocrText.trim().split('\n')[0] || ocrText.trim();
    if (!clean) return;
    const id = uid();
    addOverlay({
      id,
      pageIndex: 0,
      kind: 'text',
      x: 0.08,
      y: 0.1,
      w: 0.65,
      h: 0.06,
      text: clean.slice(0, 140),
      fontSize: 13,
      bold: false,
      color: '#111827',
    });
    setSelectedId(id);
    setOcrOpen(false);
  };

  const addOverlay = useCallback((ov: PdfOverlay) => {
    setOverlays((prev) => [...prev, ov]);
  }, []);

  const updateOverlay = useCallback((id: string, patch: Partial<PdfOverlay>) => {
    setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }, []);

  const deleteOverlay = useCallback((id: string) => {
    setOverlays((prev) => prev.filter((o) => o.id !== id));
    setSelectedId((s) => (s === id ? null : s));
  }, []);

  const handleUndo = () => {
    setOverlays((prev) => prev.slice(0, -1));
  };

  const handleImagePicked = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const id = uid();
        addOverlay({
          id,
          pageIndex: 0,
          kind: 'image',
          x: 0.35,
          y: 0.25,
          w: 0.26,
          h: 0.14,
          dataUrl: reader.result,
        });
        setSelectedId(id);
      }
    };
    reader.readAsDataURL(file);
  };

  // Signature pad pointer handlers
  const signMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!signDrawingRef.current || !signCanvasRef.current) return;
    const c = signCanvasRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const r = c.getBoundingClientRect();
    ctx.lineTo(e.clientX - r.left, e.clientY - r.top);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  const applySignature = () => {
    if (!signCanvasRef.current) return;
    const dataUrl = signCanvasRef.current.toDataURL('image/png');
    const id = uid();
    addOverlay({
      id,
      pageIndex: 0,
      kind: 'image',
      x: 0.55,
      y: 0.72,
      w: 0.25,
      h: 0.1,
      dataUrl,
    });
    setSelectedId(id);
    setSignOpen(false);
  };

  const handlePageAction = async (pageIndex: number, action: 'delete' | 'rotL' | 'rotR' | 'zoomIn' | 'zoomOut' | 'insertAfter') => {
    if (action === 'zoomIn') return setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))));
    if (action === 'zoomOut') return setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))));
    if (!pdfBytes) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(pdfBytes);
      if (action === 'delete' && doc.getPageCount() > 1) {
        doc.removePage(pageIndex);
        setOverlays((prev) => prev.filter((o) => o.pageIndex !== pageIndex).map((o) => (o.pageIndex > pageIndex ? { ...o, pageIndex: o.pageIndex - 1 } : o)));
      } else if (action === 'rotL') {
        const p = doc.getPage(pageIndex);
        p.setRotation(degrees((p.getRotation().angle - 90 + 360) % 360));
      } else if (action === 'rotR') {
        const p = doc.getPage(pageIndex);
        p.setRotation(degrees((p.getRotation().angle + 90) % 360));
      } else if (action === 'insertAfter') {
        const refP = doc.getPage(pageIndex);
        doc.insertPage(pageIndex + 1, [refP.getWidth(), refP.getHeight()]);
      }
      await applyPdfBytes(await doc.save());
    } finally {
      setBusy(false);
    }
  };

  // Export: burn all overlays into high-res transparent PNG per page -> embed into pdf-lib (supports full Cyrillic + Uzbek Unicode!)
  const handleSaveChanges = async () => {
    if (!pdfBytes) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(pdfBytes);
      const docPages = doc.getPages();

      for (let i = 0; i < docPages.length; i++) {
        const pageOvs = overlays.filter((o) => o.pageIndex === i);
        if (pageOvs.length === 0) continue;

        const page = docPages[i];
        const pw = page.getWidth();
        const ph = page.getHeight();
        const scale = 2; // Crisp 2x raster layer

        const off = document.createElement('canvas');
        off.width = Math.round(pw * scale);
        off.height = Math.round(ph * scale);
        const ctx = off.getContext('2d');
        if (!ctx) continue;
        ctx.scale(scale, scale);

        for (const ov of pageOvs) {
          const ox = ov.x * pw;
          const oy = ov.y * ph;
          const ow = ov.w * pw;
          const oh = ov.h * ph;

          if (ov.kind === 'whiteout') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(ox, oy, ow, oh);
          } else if (ov.kind === 'highlight') {
            ctx.fillStyle = `${ov.color || '#FACC15'}66`;
            ctx.fillRect(ox, oy, ow, oh);
          } else if (ov.kind === 'shape') {
            ctx.strokeStyle = ov.color || '#1F5EFF';
            ctx.lineWidth = 2;
            if (ov.shapeKind === 'ellipse') {
              ctx.beginPath();
              ctx.ellipse(ox + ow / 2, oy + oh / 2, ow / 2, oh / 2, 0, 0, Math.PI * 2);
              ctx.stroke();
            } else if (ov.shapeKind === 'line') {
              ctx.beginPath();
              ctx.moveTo(ox, oy + oh);
              ctx.lineTo(ox + ow, oy + oh);
              ctx.stroke();
            } else {
              ctx.strokeRect(ox, oy, ow, oh);
            }
          } else if (ov.kind === 'image' && ov.dataUrl) {
            await new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => {
                ctx.drawImage(img, ox, oy, ow, oh);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = ov.dataUrl!;
            });
          } else {
            const fSize = ov.fontSize || 12;
            ctx.font = `${ov.bold ? '700' : '400'} ${fSize}px "Plus Jakarta Sans", Arial, sans-serif`;
            const tw = ctx.measureText(ov.text || '').width;
            if (ov.kind === 'edit-text') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(ox - 2, oy - 1, Math.max(ow + 4, tw + 6), Math.max(oh + 3, fSize + 5));
            }
            ctx.fillStyle = ov.kind === 'link' ? '#1d4ed8' : ov.color || '#111827';
            ctx.textBaseline = 'top';
            ctx.fillText(ov.text || '', ox + 1, oy + 1);
            if (ov.kind === 'link' && ov.text) {
              ctx.fillRect(ox + 1, oy + fSize + 2, tw, 1);
            }
          }
        }

        const pngBytes = await fetch(off.toDataURL('image/png')).then((r) => r.arrayBuffer());
        const pngImg = await doc.embedPng(pngBytes);
        page.drawImage(pngImg, { x: 0, y: 0, width: pw, height: ph });
      }

      const saved = await doc.save();
      const copy = new Uint8Array(saved.length);
      copy.set(saved);
      const url = URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setBusy(false);
    }
  };

  const tools: Array<{ id: ToolId; labelKey: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'edit-text', labelKey: 'pdf.tool_edit_text', icon: MousePointer2 },
    { id: 'text', labelKey: 'pdf.tool_text', icon: Type },
    { id: 'link', labelKey: 'pdf.tool_link', icon: Link2 },
    { id: 'image', labelKey: 'pdf.tool_image', icon: ImagePlus },
    { id: 'sign', labelKey: 'pdf.tool_sign', icon: PenTool },
    { id: 'whiteout', labelKey: 'pdf.tool_whiteout', icon: Eraser },
    { id: 'highlight', labelKey: 'pdf.tool_highlight', icon: Highlighter },
    { id: 'shape', labelKey: 'pdf.tool_shape', icon: Shapes },
  ];

  const hintKey =
    tool === 'edit-text'
      ? 'pdf.hint_edit'
      : tool === 'whiteout'
      ? 'pdf.hint_whiteout'
      : tool === 'highlight'
      ? 'pdf.hint_highlight'
      : tool === 'shape'
      ? 'pdf.hint_shape'
      : tool === 'link'
      ? 'pdf.hint_link'
      : 'pdf.hint_text';

  return (
    <div className="space-y-4 pb-20">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImagePicked(f);
          e.target.value = '';
        }}
      />

      {!pdfBytes ? (
        <div className="max-w-xl mx-auto pt-12">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleLoadFile(f);
            }}
            className={`gt-card p-12 sm:p-16 border-2 border-dashed text-center transition-all ${
              dragActive ? 'border-[var(--accent)] bg-[var(--accent-weak)]' : 'border-[var(--border-strong)]'
            }`}
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center mb-5">
              <FileEdit size={28} />
            </div>
            <h2 className="text-lg font-bold text-[var(--text)]">{t('pdf.drop_title')}</h2>
            <div className="mt-5 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="gt-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <Upload size={15} /> {t('pdf.choose_file')}
              </button>
            </div>
            <p className="mt-5 text-xs text-[var(--text-muted)]">{t('pdf.privacy_note')}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* File header strip matching image_2f443850.png */}
          <div className="gt-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-bold text-[var(--text)]">{t('pdf.title')}</span>
              <span className="text-xs font-mono-num text-[var(--text-muted)] truncate">{fileName}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPdfBytes(null);
                setPages([]);
                setOverlays([]);
                setSelectedId(null);
              }}
              className="gt-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              {t('pdf.other_file')}
            </button>
          </div>

          {/* Centered Horizontal Tool Ribbon matching image_2f443850.png */}
          <div className="flex flex-col items-center gap-2 sticky top-16 z-20">
            <div className="gt-card px-2 py-1.5 flex flex-wrap items-center justify-center gap-1 shadow-lg">
              {tools.map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'image') {
                        imageInputRef.current?.click();
                        return;
                      }
                      if (item.id === 'sign') {
                        setSignOpen(true);
                        return;
                      }
                      setTool(item.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent)] text-white border border-[var(--accent)] font-semibold shadow-sm'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] border border-transparent'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{t(item.labelKey)}</span>
                  </button>
                );
              })}

              <span className="w-px h-5 bg-[var(--border)] mx-1" />

              <button
                type="button"
                onClick={handleAnalyzeText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-sky-500/20 text-sky-300 border border-sky-400/35 hover:bg-sky-500/30 cursor-pointer whitespace-nowrap"
              >
                <ScanText size={14} />
                <span>{t('pdf.ocr_btn')}</span>
              </button>

              <button
                type="button"
                disabled={overlays.length === 0}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 size={14} />
                <span>{t('pdf.undo')}</span>
              </button>
            </div>

            {/* Contextual sub-toolbar matching image_2f443850.png */}
            <div className="gt-card px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-xs shadow-md">
              {(tool === 'text' || tool === 'edit-text') && (
                <>
                  <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <span>{t('pdf.size')}</span>
                    <input
                      type="number"
                      min={8}
                      max={64}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value) || 12)}
                      className="gt-input w-14 px-2 py-1 text-xs font-mono-num"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <span>{t('pdf.color')}</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-7 h-7 rounded border border-[var(--border)] bg-transparent cursor-pointer p-0.5"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer">
                    <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} className="accent-[var(--accent)]" />
                    <span className="font-semibold">{t('pdf.bold')}</span>
                  </label>
                  <span className="w-px h-4 bg-[var(--border)]" />
                </>
              )}

              {tool === 'highlight' && (
                <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                  <span>{t('pdf.color')}</span>
                  <input type="color" value={color === '#111827' ? '#FACC15' : color} onChange={(e) => setColor(e.target.value)} className="w-7 h-7 rounded border border-[var(--border)] bg-transparent cursor-pointer p-0.5" />
                </label>
              )}

              {tool === 'shape' && (
                <div className="inline-flex items-center gap-1">
                  {(['rect', 'ellipse', 'line'] as ShapeKind[]).map((sk) => (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => setShapeKind(sk)}
                      className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                        shapeKind === sk ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sk === 'rect' ? '▭' : sk === 'ellipse' ? '◯' : '—'}
                    </button>
                  ))}
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-7 h-7 ml-1 rounded border border-[var(--border)] bg-transparent cursor-pointer p-0.5" />
                </div>
              )}

              <span className="text-[var(--text-muted)]">{t(hintKey)}</span>
            </div>
          </div>

          {/* All PDF Pages Stacked Vertically Centered */}
          <div className="py-4 space-y-8 overflow-x-auto flex flex-col items-center">
            {pages.map((p) => (
              <InteractivePdfPage
                key={`${p.index}-${p.rotation}`}
                pdfBytes={pdfBytes}
                pageMeta={p}
                zoom={zoom}
                tool={tool}
                fontSize={fontSize}
                color={color}
                bold={bold}
                shapeKind={shapeKind}
                overlays={overlays}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onAddOverlay={addOverlay}
                onUpdateOverlay={updateOverlay}
                onDeleteOverlay={deleteOverlay}
                onPageAction={(act) => handlePageAction(p.index, act)}
                canDelete={pages.length > 1}
                t={t}
                onRequestLink={(x, y, pageIndex) => setLinkDraft({ x, y, pageIndex, url: 'https://', label: '' })}
              />
            ))}
          </div>

          {/* Floating Centered Green Save Pill matching image_2f443850.png */}
          <div className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-30">
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveChanges}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-2xl transition-transform active:scale-95 cursor-pointer"
            >
              <span>{busy ? t('app.loading') : t('pdf.save_changes')}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Signature Drawing Modal */}
      {signOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="gt-popover w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)]">{t('pdf.sign_title')}</h3>
              <button type="button" onClick={() => setSignOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <canvas
              ref={signCanvasRef}
              width={400}
              height={160}
              onMouseDown={(e) => {
                signDrawingRef.current = true;
                const ctx = signCanvasRef.current?.getContext('2d');
                const r = signCanvasRef.current?.getBoundingClientRect();
                if (ctx && r) {
                  ctx.beginPath();
                  ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
                }
              }}
              onMouseMove={signMove}
              onMouseUp={() => {
                signDrawingRef.current = false;
              }}
              onMouseLeave={() => {
                signDrawingRef.current = false;
              }}
              className="w-full h-40 bg-white rounded-lg border-2 border-dashed border-slate-300 cursor-crosshair"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const ctx = signCanvasRef.current?.getContext('2d');
                  if (ctx && signCanvasRef.current) ctx.clearRect(0, 0, signCanvasRef.current.width, signCanvasRef.current.height);
                }}
                className="gt-btn-secondary px-3 py-2 text-xs cursor-pointer"
              >
                {t('pdf.sign_clear')}
              </button>
              <button type="button" onClick={applySignature} className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
                {t('pdf.sign_apply')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link URL Modal */}
      {linkDraft && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="gt-popover w-full max-w-sm p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--text)]">{t('pdf.link_url')}</h3>
            <input
              type="text"
              value={linkDraft.label}
              onChange={(e) => setLinkDraft({ ...linkDraft, label: e.target.value })}
              placeholder="Grand Turan"
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={linkDraft.url}
              onChange={(e) => setLinkDraft({ ...linkDraft, url: e.target.value })}
              placeholder="https://grandturan.uz"
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setLinkDraft(null)} className="gt-btn-secondary px-3 py-1.5 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = uid();
                  addOverlay({
                    id,
                    pageIndex: linkDraft.pageIndex,
                    kind: 'link',
                    x: linkDraft.x,
                    y: linkDraft.y,
                    w: 0.25,
                    h: 0.035,
                    text: linkDraft.label || linkDraft.url,
                    url: linkDraft.url,
                    fontSize,
                    color: '#1d4ed8',
                  });
                  setSelectedId(id);
                  setLinkDraft(null);
                }}
                className="gt-btn-primary px-4 py-1.5 text-xs cursor-pointer"
              >
                {t('common.add')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* OCR Text Analysis Modal */}
      {ocrOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="gt-popover w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <ScanText size={16} className="text-[var(--accent)]" />
                {t('pdf.ocr_title')}
              </h3>
              <button type="button" onClick={() => setOcrOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {ocrLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs text-[var(--text-muted)]">
                <Loader2 size={22} className="animate-spin text-[var(--accent)]" />
                <span>{t('pdf.ocr_running')}</span>
              </div>
            ) : (
              <>
                <textarea
                  rows={10}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  placeholder={t('pdf.ocr_empty')}
                  className="gt-input w-full p-3 text-xs font-mono-num leading-relaxed resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => {
                      navigator.clipboard.writeText(ocrText);
                      showToast(t('common.copied'));
                    }}
                    className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-40 cursor-pointer"
                  >
                    <Copy size={13} /> {t('common.copy')}
                  </button>
                  <button
                    type="button"
                    disabled={!ocrText.trim()}
                    onClick={handleInsertOcrText}
                    className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-40 cursor-pointer"
                  >
                    <Type size={13} /> {t('pdf.ocr_insert')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
