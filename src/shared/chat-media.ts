export type ChatMediaType = 'image' | 'voice' | 'video' | 'call' | 'file' | '';

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_AUDIO_EXT = new Set(['.ogg', '.opus', '.mp3', '.m4a', '.wav', '.webm']);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm']);
const ALLOWED_DOC_EXT = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
  '.zip',
  '.rar',
]);

export const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

export function isSafeMediaFilename(name: string): boolean {
  if (!name || name.length > 180) return false;
  if (name.includes('..') || name.includes('/') || name.includes('\\')) return false;
  return SAFE_MEDIA_FILENAME_RE.test(name);
}

export function classifyChatMedia(
  mimeType: string,
  originalName: string,
  requestedType?: string
): { mediaType: Exclude<ChatMediaType, '' | 'call'>; ext: string } | null {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  const dotIdx = String(originalName || '').lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? originalName.slice(dotIdx).toLowerCase() : '';

  if (requestedType === 'voice' || mime.startsWith('audio/')) {
    if (ALLOWED_AUDIO_EXT.has(rawExt)) {
      return { mediaType: 'voice', ext: rawExt };
    }
    if (mime === 'audio/ogg' || mime === 'audio/opus') return { mediaType: 'voice', ext: '.ogg' };
    if (mime === 'audio/webm') return { mediaType: 'voice', ext: '.webm' };
    if (mime === 'audio/mpeg' || mime === 'audio/mp3') return { mediaType: 'voice', ext: '.mp3' };
    if (mime === 'audio/mp4' || mime === 'audio/x-m4a' || mime === 'audio/m4a') return { mediaType: 'voice', ext: '.m4a' };
    if (mime === 'audio/wav' || mime === 'audio/x-wav') return { mediaType: 'voice', ext: '.wav' };
    return null;
  }

  if (requestedType === 'video' || mime.startsWith('video/') || (ALLOWED_VIDEO_EXT.has(rawExt) && rawExt !== '.webm')) {
    if (ALLOWED_VIDEO_EXT.has(rawExt)) return { mediaType: 'video', ext: rawExt };
    if (mime === 'video/mp4') return { mediaType: 'video', ext: '.mp4' };
    if (mime === 'video/quicktime') return { mediaType: 'video', ext: '.mov' };
    if (mime === 'video/x-m4v') return { mediaType: 'video', ext: '.m4v' };
    if (mime === 'video/webm') return { mediaType: 'video', ext: '.webm' };
    return null;
  }

  if (mime.startsWith('image/') || ALLOWED_IMAGE_EXT.has(rawExt)) {
    if (ALLOWED_IMAGE_EXT.has(rawExt)) return { mediaType: 'image', ext: rawExt };
    if (mime === 'image/jpeg') return { mediaType: 'image', ext: '.jpg' };
    if (mime === 'image/png') return { mediaType: 'image', ext: '.png' };
    if (mime === 'image/webp') return { mediaType: 'image', ext: '.webp' };
    if (mime === 'image/gif') return { mediaType: 'image', ext: '.gif' };
    return null;
  }

  if (ALLOWED_DOC_EXT.has(rawExt)) {
    return { mediaType: 'file', ext: rawExt };
  }
  if (mime === 'application/pdf') return { mediaType: 'file', ext: '.pdf' };
  if (mime === 'text/plain') return { mediaType: 'file', ext: '.txt' };
  if (mime === 'application/zip') return { mediaType: 'file', ext: '.zip' };
  return null;
}

export function chatMediaPreview(mediaType: ChatMediaType, caption: string, mediaName?: string): string {
  const cleanCaption = String(caption || '').trim();
  if (cleanCaption) return cleanCaption;
  if (mediaType === 'image') return '[Rasm]';
  if (mediaType === 'voice') return '[Ovozli xabar]';
  if (mediaType === 'video') return '[Video]';
  if (mediaType === 'call') return "[Qo'ng'iroq]";
  if (mediaType === 'file') {
    const cleanName = String(mediaName || '').trim();
    return cleanName ? `[Fayl: ${cleanName}]` : '[Fayl]';
  }
  return '';
}

export function formatRecordingTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatCallDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (total === 0) return '';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getTelegramDeepLink(
  tashqiId?: string | null,
  username?: string | null,
  phone?: string | null
): { webUrl: string; appUrl: string } | null {
  const cleanUser = String(username || '').trim().replace(/^@+/, '');
  if (/^[a-zA-Z0-9_]{3,64}$/.test(cleanUser)) {
    return {
      webUrl: `https://t.me/${cleanUser}`,
      appUrl: `tg://resolve?domain=${encodeURIComponent(cleanUser)}`,
    };
  }
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  if (cleanPhone.length >= 9 && cleanPhone.length <= 15) {
    return {
      webUrl: `https://t.me/+${cleanPhone}`,
      appUrl: `tg://resolve?phone=${encodeURIComponent(cleanPhone)}`,
    };
  }
  const cleanId = String(tashqiId || '').trim();
  if (/^\d{4,20}$/.test(cleanId) && cleanId !== '777000' && cleanId !== '42777') {
    return {
      webUrl: `tg://user?id=${cleanId}`,
      appUrl: `tg://user?id=${cleanId}`,
    };
  }
  return null;
}

export function getAvatarInitials(name?: string | null): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-sky-600/20 text-sky-600 dark:text-sky-300 border-sky-500/30',
  'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  'bg-amber-600/20 text-amber-700 dark:text-amber-300 border-amber-500/30',
  'bg-violet-600/20 text-violet-700 dark:text-violet-300 border-violet-500/30',
  'bg-rose-600/20 text-rose-700 dark:text-rose-300 border-rose-500/30',
  'bg-cyan-600/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
];

export function getAvatarToneClass(seed?: string | number | null): string {
  const str = String(seed || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
