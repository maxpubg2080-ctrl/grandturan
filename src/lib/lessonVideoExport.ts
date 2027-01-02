/**
 * Pure client-side HTML5 Canvas -> WebM video generator for Academy lessons.
 * Works 100% offline with zero AI or server calls, producing a real playable .webm file.
 */
export interface VideoSlideInput {
  badge: string;
  heading: string;
  caption: string;
  bullets: string[];
}

export async function exportLessonWebmVideo(opts: {
  day: number;
  title: string;
  slides: VideoSlideInput[];
  lang: string;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  const mimeType =
    MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_800_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = () => reject(new Error('RECORD_FAILED'));
  });

  const wrapText = (text: string, maxWidth: number, font: string): string[] => {
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  const drawFrame = (slide: VideoSlideInput, sIdx: number, localP: number) => {
    // Rich dark cosmic gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#070a1c');
    bg.addColorStop(0.55, '#0f1d45');
    bg.addColorStop(1, '#152c6e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle animated glow orb
    const gx = width * (0.78 + Math.sin(localP * Math.PI) * 0.06);
    const gy = height * 0.22;
    const orb = ctx.createRadialGradient(gx, gy, 20, gx, gy, 320);
    orb.addColorStop(0, 'rgba(56,189,248,0.32)');
    orb.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(gx, gy, 320, 0, Math.PI * 2);
    ctx.fill();

    // Header bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(56, 40, 44, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(opts.day), 78, 70);

    ctx.textAlign = 'left';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(opts.title, 118, 70);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`GRAND TURAN CRM · ${opts.lang.toUpperCase()}`, width - 56, 68);

    // Center white slide card
    const cardX = 200;
    const cardY = 148;
    const cardW = width - 400;
    const cardH = 380;
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 24);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f5eff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(slide.badge, cardX + 44, cardY + 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`${sIdx + 1}/${opts.slides.length}`, cardX + cardW - 44, cardY + 56);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(slide.heading.slice(0, 44), cardX + 44, cardY + 114);

    // Bullet bars with progressive highlight
    const activeBullet = Math.min(slide.bullets.length - 1, Math.floor(localP * slide.bullets.length));
    slide.bullets.forEach((b, i) => {
      const by = cardY + 160 + i * 62;
      ctx.fillStyle = i === activeBullet ? '#1f5eff' : '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(cardX + 44, by, cardW - 88, 48, 12);
      ctx.fill();
      ctx.fillStyle = i === activeBullet ? '#ffffff' : '#334155';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(`✓  ${b}`, cardX + 64, by + 32);
    });

    // Bottom caption bar
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath();
    ctx.roundRect(100, 566, width - 200, 96, 16);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    const capLines = wrapText(slide.caption, width - 260, '500 21px system-ui, sans-serif').slice(0, 2);
    capLines.forEach((ln, idx) => {
      ctx.fillText(ln, width / 2, 608 + idx * 30);
    });

    // Progress bar at very bottom
    const totalP = (sIdx + localP) / Math.max(1, opts.slides.length);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, height - 8, width, 8);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, height - 8, width * totalP, 8);
  };

  recorder.start(100);
  const perSlideMs = 3400;
  const stepMs = 80;
  const totalSlides = Math.max(1, opts.slides.length);
  for (let s = 0; s < totalSlides; s++) {
    const slide = opts.slides[s];
    const steps = Math.ceil(perSlideMs / stepMs);
    for (let k = 0; k < steps; k++) {
      drawFrame(slide, s, k / Math.max(1, steps - 1));
      opts.onProgress?.(Math.round(((s * steps + k) / (totalSlides * steps)) * 100));
      await new Promise((r) => window.setTimeout(r, stepMs));
    }
  }
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  opts.onProgress?.(100);
  return stopped;
}
