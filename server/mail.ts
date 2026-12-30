import crypto from 'node:crypto';
import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import { simpleParser } from 'mailparser';

function deriveKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret || 'grandturan-dev-session-secret-2026').digest();
}

export function encryptMailSecret(plain: string, secret: string): string {
  const clean = String(plain || '');
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  const enc = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptMailSecret(payload: string, secret: string): string {
  const raw = String(payload || '');
  if (!raw) return '';
  const parts = raw.split(':');
  if (parts.length !== 3) return '';
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const enc = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function normalizeAppPassword(raw: string): string {
  return String(raw || '').replace(/\s+/g, '').trim();
}

export interface ImapConfig {
  email: string;
  appPassword: string;
  host: string;
  port?: number;
}

export interface SyncedMailItem {
  uid: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  body: string;
  dateIso: string;
  attachmentNames: string;
  seen: boolean;
}

function createImapClient(cfg: ImapConfig) {
  return new ImapFlow({
    host: cfg.host || 'imap.gmail.com',
    port: cfg.port || 993,
    secure: true,
    logger: false,
    auth: {
      user: cfg.email,
      pass: cfg.appPassword,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
  });
}

export async function testImapConnection(cfg: ImapConfig): Promise<void> {
  const client = createImapClient(cfg);
  try {
    await client.connect();
    await client.logout();
  } catch (err) {
    try {
      client.close();
    } catch {
      // ignore
    }
    throw err;
  }
}

export async function syncImapInbox(cfg: ImapConfig, limit = 30): Promise<SyncedMailItem[]> {
  const client = createImapClient(cfg);
  const results: SyncedMailItem[] = [];
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const mailbox = client.mailbox;
      const total = mailbox && typeof mailbox !== 'boolean' ? mailbox.exists : 0;
      if (total <= 0) return [];
      const startSeq = Math.max(1, total - limit + 1);
      const range = `${startSeq}:${total}`;

      for await (const msg of client.fetch(range, {
        uid: true,
        flags: true,
        source: true,
        internalDate: true,
      })) {
        if (!msg.source) continue;
        const parsed = await simpleParser(msg.source);
        const fromFirst = parsed.from?.value?.[0];
        const toFirst = Array.isArray(parsed.to)
          ? parsed.to[0]?.value?.[0]
          : parsed.to?.value?.[0];
        const rawText = String(parsed.text || '').trim();
        const fallbackHtml =
          !rawText && typeof parsed.html === 'string'
            ? parsed.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
            : '';
        const dt = parsed.date || (msg.internalDate instanceof Date ? msg.internalDate : new Date());
        const dateIso = dt.toISOString().replace('T', ' ').slice(0, 16);
        const attachmentNames = (parsed.attachments || [])
          .map((a) => String(a.filename || '').trim())
          .filter(Boolean)
          .slice(0, 5)
          .join(', ');

        results.push({
          uid: `imap:${cfg.email.toLowerCase()}:${msg.uid}`,
          fromEmail: String(fromFirst?.address || '').trim(),
          fromName: String(fromFirst?.name || fromFirst?.address || '').trim(),
          toEmail: String(toFirst?.address || cfg.email).trim(),
          subject: String(parsed.subject || '(Mavzusiz)').trim().slice(0, 240),
          body: (rawText || fallbackHtml || '').slice(0, 8000),
          dateIso,
          attachmentNames,
          seen: Boolean(msg.flags?.has('\\Seen')),
        });
      }
    } finally {
      lock.release();
    }
    await client.logout();
    return results;
  } catch (err) {
    try {
      client.close();
    } catch {
      // ignore
    }
    throw err;
  }
}

export async function sendSmtpMail(opts: {
  email: string;
  appPassword: string;
  smtpHost: string;
  fromName?: string;
  to: string;
  subject: string;
  text: string;
}): Promise<{ messageId: string }> {
  const host = opts.smtpHost || 'smtp.gmail.com';
  const isGmail = host.toLowerCase().includes('gmail');
  const port = isGmail ? 465 : 587;
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user: opts.email,
      pass: opts.appPassword,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
  });

  const info = await transporter.sendMail({
    from: opts.fromName ? `"${opts.fromName.replace(/["\r\n]/g, '')}" <${opts.email}>` : opts.email,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
  });

  return { messageId: String(info.messageId || '') };
}
