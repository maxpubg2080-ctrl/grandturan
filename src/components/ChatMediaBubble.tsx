import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Mic } from 'lucide-react';
import { useApp } from '../lib/context';

interface ChatMediaBubbleProps {
  filename: string;
  mediaType: string;
  mediaName?: string;
  isOut: boolean;
  onOpenImage: (url: string, label: string) => void;
}

export function ChatMediaBubble({
  filename,
  mediaType,
  mediaName,
  isOut,
  onOpenImage,
}: ChatMediaBubbleProps) {
  const { authHeaders, t } = useApp();
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setLoading(true);
    setFailed(false);
    setBlobUrl('');

    fetch(`/api/chats/media/${encodeURIComponent(filename)}`, {
      credentials: 'include',
      headers: authHeaders(),
    })
      .then((res) => {
        if (!res.ok) throw new Error('MEDIA_FETCH_FAILED');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filename, authHeaders]);

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 py-2 text-xs opacity-80">
        <Loader2 size={14} className="animate-spin" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  if (failed || !blobUrl) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs opacity-75">
        <FileText size={14} />
        <span>{mediaName || filename}</span>
      </div>
    );
  }

  if (mediaType === 'image') {
    return (
      <button
        type="button"
        onClick={() => onOpenImage(blobUrl, mediaName || t('inbox.photo_label'))}
        aria-label={mediaName || t('inbox.photo_label')}
        className="block overflow-hidden rounded-[var(--radius-sm)] cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-white/60"
      >
        <img
          src={blobUrl}
          alt={mediaName || t('inbox.photo_label')}
          className="max-w-[260px] max-h-[260px] w-auto h-auto object-cover rounded-[var(--radius-sm)]"
        />
      </button>
    );
  }

  if (mediaType === 'video') {
    return (
      <div className="space-y-1.5">
        <video
          controls
          preload="metadata"
          playsInline
          src={blobUrl}
          className="max-w-[280px] max-h-[280px] rounded-[var(--radius-sm)] bg-black/40"
        />
        <a
          href={blobUrl}
          download={mediaName || filename}
          className={`inline-flex items-center gap-1.5 text-[11px] opacity-85 hover:opacity-100 ${
            isOut ? 'text-white' : 'text-[var(--text-secondary)]'
          }`}
        >
          <Download size={12} />
          <span className="truncate max-w-[200px]">{mediaName || t('inbox.video_label')}</span>
        </a>
      </div>
    );
  }

  if (mediaType === 'voice') {
    return (
      <div className="flex items-center gap-2 min-w-[210px] max-w-[280px]">
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
            isOut ? 'bg-white/20 text-white' : 'bg-[var(--accent-weak)] text-[var(--accent)]'
          }`}
        >
          <Mic size={13} />
        </div>
        <audio controls preload="metadata" src={blobUrl} className="w-full h-8 max-w-[230px]" />
      </div>
    );
  }

  return (
    <a
      href={blobUrl}
      download={mediaName || filename}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-xs font-medium transition-opacity hover:opacity-90 ${
        isOut
          ? 'bg-white/15 text-white border border-white/20'
          : 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]'
      }`}
    >
      <FileText size={15} className="shrink-0" />
      <span className="truncate max-w-[190px]">{mediaName || t('inbox.file_label')}</span>
      <Download size={13} className="shrink-0 opacity-80" />
    </a>
  );
}
