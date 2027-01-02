import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, Mic } from 'lucide-react';
import { useApp } from '../lib/context';

interface ChatMediaBubbleProps {
  filename: string;
  mediaType: string;
  mediaName?: string;
  isOut: boolean;
  onOpenImage: (url: string, label: string) => void;
}

/** Detect legacy DB rows where Telegram stickers/GIFs were stored with generic media types. */
export function resolveRenderMediaType(mediaType: string, filename: string, mediaName?: string, caption?: string): string {
  const mt = String(mediaType || '').toLowerCase();
  const fn = String(filename || '').toLowerCase();
  const mn = String(mediaName || '').toLowerCase();
  const cp = String(caption || '').toLowerCase();
  if (mt === 'sticker' || mn.includes('sticker') || fn.endsWith('.webp') || cp.endsWith('stiker')) {
    return 'sticker';
  }
  if (mt === 'gif' || mn.includes('animation') || mn.endsWith('.gif') || fn.endsWith('.gif') || cp === '[gif]') {
    return 'gif';
  }
  if (mt === 'video_note' || mn.includes('video_note') || cp === '[video xabar]') {
    return 'video_note';
  }
  return mt || 'file';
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
  const [voiceRate, setVoiceRate] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const effectiveType = resolveRenderMediaType(mediaType, filename, mediaName);

  const cycleVoiceRate = () => {
    const next: 1 | 1.5 | 2 = voiceRate === 1 ? 1.5 : voiceRate === 1.5 ? 2 : 1;
    setVoiceRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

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
      <div className={`inline-flex items-center gap-2 py-2 text-xs opacity-75 ${effectiveType === 'sticker' ? 'w-32 h-32 justify-center' : ''}`}>
        <Loader2 size={16} className="animate-spin" />
        {effectiveType !== 'sticker' && <span>{t('common.loading')}</span>}
      </div>
    );
  }

  if (failed || !blobUrl) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs opacity-85 px-3 py-2 pr-14 rounded-2xl bg-black/35 border border-white/10 text-white/90 min-h-[34px]">
        <FileText size={14} className="shrink-0" />
        <span>{effectiveType === 'sticker' ? 'Stiker' : mediaName || filename}</span>
      </div>
    );
  }

  // Telegram-style transparent sticker (NO blue box, NO filename download card)
  if (effectiveType === 'sticker') {
    if (filename.toLowerCase().endsWith('.tgs')) {
      return (
        <div className="px-3 py-2 rounded-2xl bg-black/25 text-xs font-medium text-white/90 inline-flex items-center gap-1.5">
          <span>✨</span>
          <span>{mediaName || 'Stiker'}</span>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onOpenImage(blobUrl, 'Stiker')}
        aria-label="Stiker"
        className="block p-0 bg-transparent border-0 cursor-zoom-in transition-transform duration-150 hover:scale-[1.03] focus:outline-none"
      >
        <img
          src={blobUrl}
          alt="Stiker"
          className="w-auto h-auto max-w-[184px] max-h-[184px] object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)] select-none"
        />
      </button>
    );
  }

  // Telegram-style auto-looping muted GIF
  if (effectiveType === 'gif') {
    const isImageGif = filename.toLowerCase().endsWith('.gif');
    return (
      <div className="relative overflow-hidden rounded-xl max-w-[260px] bg-black/30">
        {isImageGif ? (
          <img src={blobUrl} alt="GIF" className="max-w-[260px] max-h-[260px] w-auto h-auto object-cover block" />
        ) : (
          <video
            autoPlay
            loop
            muted
            playsInline
            src={blobUrl}
            className="max-w-[260px] max-h-[260px] w-auto h-auto object-cover block"
          />
        )}
        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[10px] font-bold tracking-wider text-white">
          GIF
        </span>
      </div>
    );
  }

  // Telegram-style circular round video message (video note)
  if (effectiveType === 'video_note') {
    return (
      <div className="relative w-[216px] h-[216px] rounded-full overflow-hidden ring-2 ring-white/25 shadow-lg bg-black/40">
        <video
          controls
          playsInline
          preload="metadata"
          src={blobUrl}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (effectiveType === 'image') {
    return (
      <button
        type="button"
        onClick={() => onOpenImage(blobUrl, mediaName || t('inbox.photo_label'))}
        aria-label={mediaName || t('inbox.photo_label')}
        className="block overflow-hidden rounded-xl cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-white/60"
      >
        <img
          src={blobUrl}
          alt={mediaName || t('inbox.photo_label')}
          className="max-w-[280px] max-h-[300px] w-auto h-auto object-cover rounded-xl block"
        />
      </button>
    );
  }

  if (effectiveType === 'video') {
    return (
      <div className="relative overflow-hidden rounded-xl bg-black/40">
        <video
          controls
          preload="metadata"
          playsInline
          src={blobUrl}
          className="max-w-[290px] max-h-[300px] rounded-xl block"
        />
      </div>
    );
  }

  if (effectiveType === 'voice') {
    return (
      <div className="flex items-center gap-2 min-w-[230px] max-w-[300px] py-0.5">
        <div
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
            isOut ? 'bg-white/25 text-white' : 'bg-[var(--accent)] text-white'
          }`}
        >
          <Mic size={14} />
        </div>
        <audio
          ref={audioRef}
          controls
          preload="metadata"
          src={blobUrl}
          onPlay={() => {
            if (audioRef.current) audioRef.current.playbackRate = voiceRate;
          }}
          className="w-full h-8 max-w-[210px]"
        />
        <button
          type="button"
          onClick={cycleVoiceRate}
          title="Playback speed"
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono-num shrink-0 cursor-pointer transition-colors ${
            isOut
              ? 'bg-white/20 hover:bg-white/30 text-white'
              : 'bg-white/10 hover:bg-white/20 text-slate-100'
          }`}
        >
          {voiceRate}x
        </button>
      </div>
    );
  }

  return (
    <a
      href={blobUrl}
      download={mediaName || filename}
      className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-opacity hover:opacity-90 ${
        isOut
          ? 'bg-white/15 text-white border border-white/20'
          : 'bg-black/15 text-[var(--text)] border border-[var(--border)]'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
          isOut ? 'bg-white/20 text-white' : 'bg-[var(--accent-weak)] text-[var(--accent)]'
        }`}
      >
        <FileText size={15} />
      </div>
      <span className="truncate max-w-[180px]">{mediaName || t('inbox.file_label')}</span>
      <Download size={13} className="shrink-0 opacity-80" />
    </a>
  );
}
