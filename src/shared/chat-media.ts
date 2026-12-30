export type ChatMediaType = 'image' | 'voice' | 'file' | '';

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_AUDIO_EXT = new Set(['.ogg', '.opus', '.mp3', '.m4a', '.wav', '.webm']);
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
): { mediaType: Exclude<ChatMediaType, ''>; ext: string } | null {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  const dotIdx = String(originalName || '').lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? originalName.slice(dotIdx).toLowerCase() : '';

  if (requestedType === 'voice' || mime.startsWith('audio/')) {
    if (ALLOWED_AUDIO_EXT.has(rawExt)) {
      return { mediaType: requestedType === 'voice' ? 'voice' : 'voice', ext: rawExt };
    }
    if (mime === 'audio/ogg' || mime === 'audio/opus') return { mediaType: 'voice', ext: '.ogg' };
    if (mime === 'audio/webm') return { mediaType: 'voice', ext: '.webm' };
    if (mime === 'audio/mpeg' || mime === 'audio/mp3') return { mediaType: 'voice', ext: '.mp3' };
    if (mime === 'audio/mp4' || mime === 'audio/x-m4a' || mime === 'audio/m4a') return { mediaType: 'voice', ext: '.m4a' };
    if (mime === 'audio/wav' || mime === 'audio/x-wav') return { mediaType: 'voice', ext: '.wav' };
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
