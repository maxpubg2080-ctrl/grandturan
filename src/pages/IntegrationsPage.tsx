import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  Copy,
  Facebook,
  FileSpreadsheet,
  Globe,
  Instagram,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';

interface Dept {
  id: number;
  nom: string;
  telegram_holat: string;
  instagram_holat: string;
}

interface AuditRow {
  id: number;
  firma_id: number | null;
  expectedFirma: number;
  firma_nom: string;
  ism: string;
  login: string;
  rol: string;
  telegram_raqam: string;
  telefon: string;
  tg_chat: string;
  session: { firmaId: number; userId: number; file: string; phone: string; name: string; username: string } | null;
  mismatch: boolean;
  duplicate: boolean;
  wrongFirmaFile: boolean;
  totalTgChats: number;
  chatsByPhone: Array<{ masul_id: number; tg_phone: string; cnt: number }>;
}

export function IntegrationsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, user, apiFetch, showToast, refreshAuth } = useApp();
  const isOwner = user?.rol === 'ega';
  const [data, setData] = useState<{
    telegramConnected: boolean;
    telegramId: string;
    myTelegramPhone: string;
    myTelegramLinked: boolean;
    myLogin: string;
    myFirmaId: number;
    myUserId: number;
    mySessionExists: boolean;
    mySessionFile: string;
    mySessionPhone: string;
    mySessionMismatch: boolean;
    twoFaActive: boolean;
    twoFaHasBot: boolean;
    twoFaHasSms: boolean;
    firmBotConfigured?: boolean;
    firmBotMasked?: string;
    firmBotUsername?: string;
    canEditBotToken?: boolean;
    instagramConnected: boolean;
    instagramAccount: string;
    whatsappConnected: boolean;
    whatsappNumber: string;
    emailConnected: boolean;
    emailAddress: string;
    telegramChannel?: string;
    telegramChannelConnected?: boolean;
    facebookAdsId?: string;
    facebookAdsConnected?: boolean;
    departments: Dept[];
  }>({
    telegramConnected: false,
    telegramId: '',
    myTelegramPhone: '',
    myTelegramLinked: false,
    myLogin: '',
    myFirmaId: 0,
    myUserId: 0,
    mySessionExists: false,
    mySessionFile: '',
    mySessionPhone: '',
    mySessionMismatch: false,
    twoFaActive: false,
    twoFaHasBot: false,
    twoFaHasSms: false,
    firmBotConfigured: false,
    firmBotMasked: '',
    firmBotUsername: '',
    canEditBotToken: false,
    instagramConnected: false,
    instagramAccount: '',
    whatsappConnected: false,
    whatsappNumber: '',
    emailConnected: false,
    emailAddress: '',
    telegramChannel: '',
    telegramChannelConnected: false,
    facebookAdsId: '',
    facebookAdsConnected: false,
    departments: [],
  });
  const [audit, setAudit] = useState<{ rows: AuditRow[]; orphanSessions: Array<{ firmaId: number; userId: number; file: string; phone: string }>; serviceCount: number } | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [tgStep, setTgStep] = useState<'phone' | 'code' | '2fa'>('phone');
  const [tgCode, setTgCode] = useState('');
  const [tg2fa, setTg2fa] = useState('');
  const [syncingTg, setSyncingTg] = useState(false);
  const [newDept, setNewDept] = useState('');
  const [channelModal, setChannelModal] = useState<'ig' | 'wa' | null>(null);
  const [channelAccount, setChannelAccount] = useState('');
  const [channelToken, setChannelToken] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);

  // Dedicated Telegram-style inline WhatsApp quick-connect state
  const [waPhoneInput, setWaPhoneInput] = useState('');
  const [waTokenInput, setWaTokenInput] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [waTesting, setWaTesting] = useState(false);

  // Telegram channel & Facebook Ads Manager state
  const [tgChannelInput, setTgChannelInput] = useState('');
  const [savingTgChannel, setSavingTgChannel] = useState(false);
  const [fbModalOpen, setFbModalOpen] = useState(false);
  const [fbAccountId, setFbAccountId] = useState('');
  const [fbToken, setFbToken] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  // Google Sheets integration state
  const [sheets, setSheets] = useState<Array<{ id: number; nom: string; url: string; oxirgi_soni: number; oxirgi_sinx: string }>>([]);
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [sheetName, setSheetName] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetTesting, setSheetTesting] = useState(false);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetSyncId, setSheetSyncId] = useState<number | null>(null);
  const [sheetPreview, setSheetPreview] = useState<{ ok: boolean; count?: number; error?: string } | null>(null);

  // Website chat widget modal
  const [widgetModalOpen, setWidgetModalOpen] = useState(false);

  // Owner Bot menu hook & subscribers broadcast
  const [botSubs, setBotSubs] = useState<{ activeCount: number; totalCount: number }>({ activeCount: 0, totalCount: 0 });
  const [botSyncing, setBotSyncing] = useState(false);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  // Telegram Bot Token quick-connect state
  const [botTokenInput, setBotTokenInput] = useState('');
  const [botTokenBusy, setBotTokenBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<typeof data>('/api/integrations');
      setData(res);
      setPhoneInput(res.myTelegramPhone || '');
      setWaPhoneInput(res.whatsappNumber || '');
      setTgChannelInput(res.telegramChannel || '');
      try {
        const sRows = await apiFetch<Array<{ id: number; nom: string; url: string; oxirgi_soni: number; oxirgi_sinx: string }>>('/api/integrations/sheets');
        setSheets(Array.isArray(sRows) ? sRows : []);
      } catch {
        setSheets([]);
      }
      if (isOwner) {
        const [a, subs] = await Promise.all([
          apiFetch<NonNullable<typeof audit>>('/api/admin/telegram-audit').catch(() => null),
          apiFetch<{ activeCount: number; totalCount: number }>('/api/bot/subscribers').catch(() => null),
        ]);
        if (a) setAudit(a);
        if (subs) setBotSubs({ activeCount: subs.activeCount || 0, totalCount: subs.totalCount || 0 });
      }
    } catch {
      // ignore
    }
  }, [apiFetch, isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnlinkSession = async (firmaId: number, userId: number) => {
    if (!window.confirm(`${t('integ.audit_unlink')}: sessions/${firmaId}_${userId}.session ?`)) return;
    setAuditBusy(true);
    try {
      await apiFetch('/api/admin/telegram-audit/unlink-session', {
        method: 'POST',
        body: JSON.stringify({ firmaId, userId }),
      });
      showToast(t('integ.audit_done'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAuditBusy(false);
    }
  };

  const handlePurgeChats = async (payload: { serviceOnly?: boolean; userId?: number; tgPhone?: string }) => {
    const label = payload.serviceOnly ? t('integ.audit_clean_service') : `${t('integ.audit_purge')} (ID ${payload.userId})`;
    if (!window.confirm(`${label}?`)) return;
    setAuditBusy(true);
    try {
      await apiFetch('/api/admin/telegram-audit/purge-chats', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast(t('integ.audit_done'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAuditBusy(false);
    }
  };

  const mapTgError = (msg: string) => {
    switch (msg) {
      case 'TG_INVALID_PHONE':
        return t('integ.web_err_invalid_phone');
      case 'TG_CODE_INVALID':
        return t('integ.web_err_code_invalid');
      case 'TG_CODE_EXPIRED':
        return t('integ.web_err_code_expired');
      case 'TG_2FA_REQUIRED':
        return t('integ.web_err_2fa_required');
      case 'TG_2FA_INVALID':
        return t('integ.web_err_2fa_invalid');
      case 'PHONE_ALREADY_LINKED':
        return t('integ.web_err_phone_linked');
      case 'TG_API_MISSING':
        return t('integ.web_err_api_missing');
      case 'TELETHON_MISSING':
        return t('integ.web_err_telethon');
      default:
        return t('errors.server');
    }
  };

  const handleSendTgCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const res = await apiFetch<{ ok: boolean; phone: string }>('/api/telegram/link/start', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setPhoneInput(res.phone || phoneInput.trim());
      setTgCode('');
      setTg2fa('');
      setTgStep('code');
      showToast(t('integ.web_code_sent'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(mapTgError(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleVerifyTgCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await apiFetch<{ ok: boolean; phone: string }>('/api/telegram/link/verify', {
        method: 'POST',
        body: JSON.stringify({ code: tgCode.trim(), password: tg2fa }),
      });
      setTgStep('phone');
      setTgCode('');
      setTg2fa('');
      showToast(t('integ.web_linked_ok'));
      await refreshAuth();
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TG_2FA_REQUIRED') {
        setTgStep('2fa');
      }
      showToast(mapTgError(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleSyncTgChats = async () => {
    setSyncingTg(true);
    try {
      await apiFetch('/api/telegram/link/sync', { method: 'POST' });
      showToast(t('integ.web_sync_ok'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSyncingTg(false);
    }
  };

  const unlinkMyTelegram = async () => {
    setSavingPhone(true);
    try {
      await apiFetch('/api/telegram/link', { method: 'DELETE' });
      setPhoneInput('');
      setTgStep('phone');
      setTgCode('');
      setTg2fa('');
      await refreshAuth();
      await load();
      showToast(t('integ.web_unlinked_ok'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingPhone(false);
    }
  };

  const openChannelModal = (ch: 'ig' | 'wa') => {
    setChannelModal(ch);
    setChannelAccount(ch === 'ig' ? data.instagramAccount || '' : data.whatsappNumber || '');
    setChannelToken('');
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelModal) return;
    setSavingChannel(true);
    try {
      const url = channelModal === 'ig' ? '/api/integrations/instagram' : '/api/integrations/whatsapp';
      const body =
        channelModal === 'ig'
          ? { account: channelAccount.trim(), token: channelToken.trim() }
          : { phone: channelAccount.trim(), token: channelToken.trim() };
      await apiFetch(url, { method: 'POST', body: JSON.stringify(body) });
      showToast(t('common.saved'));
      setChannelModal(null);
      await load();
    } catch (err) {
      const code = (err as Error).message;
      const nice =
        code === 'VALIDATION'
          ? channelModal === 'wa'
            ? 'WhatsApp raqam kamida 9 ta raqamdan iborat bo‘lishi kerak (+998901234567)'
            : 'Instagram @username kiriting'
          : code === 'NO_FIRM'
          ? 'Firma tanlanmagan'
          : t('errors.server');
      showToast(nice);
    } finally {
      setSavingChannel(false);
    }
  };

  const handleDisconnectChannel = async () => {
    if (!channelModal) return;
    setSavingChannel(true);
    try {
      await apiFetch(channelModal === 'ig' ? '/api/integrations/instagram' : '/api/integrations/whatsapp', {
        method: 'DELETE',
      });
      showToast(t('integ.web_unlinked_ok'));
      setChannelModal(null);
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingChannel(false);
    }
  };

  const handleQuickSaveWa = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = waPhoneInput.replace(/\D/g, '');
    if (digits.length < 9) {
      showToast('WhatsApp raqam kamida 9 ta raqamdan iborat bo‘lishi kerak (+998901234567)');
      return;
    }
    setWaBusy(true);
    try {
      await apiFetch('/api/integrations/whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone: waPhoneInput.trim(), token: waTokenInput.trim() }),
      });
      setWaTokenInput('');
      showToast('WhatsApp muvaffaqiyatli ulandi!');
      await load();
    } catch (err) {
      const code = (err as Error).message;
      showToast(code === 'VALIDATION' ? 'WhatsApp raqamni to‘g‘ri kiriting (+998901234567)' : t('errors.server'));
    } finally {
      setWaBusy(false);
    }
  };

  const handleQuickDisconnectWa = async () => {
    setWaBusy(true);
    try {
      await apiFetch('/api/integrations/whatsapp', { method: 'DELETE' });
      setWaPhoneInput('');
      setWaTokenInput('');
      showToast(t('integ.web_unlinked_ok'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setWaBusy(false);
    }
  };

  const handleTestWa = async () => {
    setWaTesting(true);
    try {
      await apiFetch('/api/integrations/whatsapp/test', { method: 'POST' });
      showToast('Test xabar Suhbatlar bo‘limiga tushdi!');
    } catch (err) {
      const code = (err as Error).message;
      showToast(code === 'WA_NOT_CONNECTED' ? 'Avval WhatsApp raqamini ulang' : t('errors.server'));
    } finally {
      setWaTesting(false);
    }
  };

  const handleSaveTgChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgChannelInput.trim()) return;
    setSavingTgChannel(true);
    try {
      await apiFetch('/api/integrations/telegram-channel', {
        method: 'POST',
        body: JSON.stringify({ channel: tgChannelInput.trim() }),
      });
      showToast(t('common.saved'));
      await load();
    } catch (err) {
      const code = (err as Error).message;
      showToast(code === 'VALIDATION' ? 'Kanal @username yoki ID kiriting' : code === 'NO_FIRM' ? 'Firma tanlanmagan' : t('errors.server'));
    } finally {
      setSavingTgChannel(false);
    }
  };

  const handleDisconnectTgChannel = async () => {
    setSavingTgChannel(true);
    try {
      await apiFetch('/api/integrations/telegram-channel', { method: 'DELETE' });
      setTgChannelInput('');
      showToast(t('integ.web_unlinked_ok'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingTgChannel(false);
    }
  };

  const handleSaveFbAds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbAccountId.trim()) return;
    setSavingFb(true);
    try {
      await apiFetch('/api/integrations/facebook-ads', {
        method: 'POST',
        body: JSON.stringify({ accountId: fbAccountId.trim(), token: fbToken.trim() }),
      });
      showToast(t('common.saved'));
      setFbModalOpen(false);
      setFbToken('');
      await load();
    } catch (err) {
      const code = (err as Error).message;
      showToast(code === 'VALIDATION' ? 'Ad Account ID kiriting (masalan: act_123456)' : code === 'NO_FIRM' ? 'Firma tanlanmagan' : t('errors.server'));
    } finally {
      setSavingFb(false);
    }
  };

  const handleDisconnectFbAds = async () => {
    setSavingFb(true);
    try {
      await apiFetch('/api/integrations/facebook-ads', { method: 'DELETE' });
      setFbAccountId('');
      setFbToken('');
      setFbModalOpen(false);
      showToast(t('integ.web_unlinked_ok'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingFb(false);
    }
  };

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.trim()) return;
    try {
      await apiFetch('/api/integrations/department', { method: 'POST', body: JSON.stringify({ nom: newDept }) });
      setNewDept('');
      showToast(t('common.saved'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const deleteDept = async (id: number) => {
    try {
      await apiFetch(`/api/integrations/department/${id}`, { method: 'DELETE' });
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleTestSheet = async () => {
    if (!sheetUrl.trim()) return;
    setSheetTesting(true);
    setSheetPreview(null);
    try {
      const res = await apiFetch<{ ok: boolean; count?: number; error?: string }>('/api/integrations/sheets/test', {
        method: 'POST',
        body: JSON.stringify({ url: sheetUrl.trim() }),
      });
      setSheetPreview(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SHEET_FETCH_FAILED';
      setSheetPreview({ ok: false, error: msg });
    } finally {
      setSheetTesting(false);
    }
  };

  const handleAddSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrl.trim()) return;
    setSheetSaving(true);
    try {
      const res = await apiFetch<{ id: number; imported?: number; totalRows?: number }>('/api/integrations/sheets', {
        method: 'POST',
        body: JSON.stringify({ nom: sheetName.trim() || 'Google Sheets Lid', url: sheetUrl.trim() }),
      });
      showToast(`${t('common.saved')} (+${res.imported || 0})`);
      setSheetModalOpen(false);
      setSheetName('');
      setSheetUrl('');
      setSheetPreview(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(msg === 'INVALID_SHEET_URL' ? "To'g'ri Google Sheets havolasini kiriting" : t('errors.server'));
    } finally {
      setSheetSaving(false);
    }
  };

  const handleSyncSheet = async (id: number) => {
    setSheetSyncId(id);
    try {
      const res = await apiFetch<{ ok: boolean; imported?: number; totalRows?: number }>(`/api/integrations/sheets/${id}/sync`, {
        method: 'POST',
      });
      showToast(`Yuklandi: +${res.imported || 0} (Jami: ${res.totalRows || 0})`);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(msg === 'SHEET_NOT_PUBLIC' ? 'Jadval "Havola orqali hammaga ochiq" bo\'lishi kerak' : t('errors.server'));
    } finally {
      setSheetSyncId(null);
    }
  };

  const handleDeleteSheet = async (id: number) => {
    if (!window.confirm("Ushbu Google Sheets ulanishini o'chirmoqchimisiz?")) return;
    try {
      await apiFetch(`/api/integrations/sheets/${id}`, { method: 'DELETE' });
      showToast(t('common.deleted'));
      await load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleBotMenuSync = async () => {
    setBotSyncing(true);
    try {
      const res = await apiFetch<{ ok: boolean; error?: string }>('/api/bot/menu-sync', { method: 'POST' });
      showToast(res.ok ? 'Bot menyusi va CRM tugmasi yangilandi!' : res.error || t('errors.server'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(msg === 'NO_BOT_TOKEN' ? 'TG_BOT_TOKEN topilmadi' : t('errors.server'));
    } finally {
      setBotSyncing(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    if (!window.confirm(`${botSubs.activeCount} ta faol obunachiga xabar yuborilsinmi?`)) return;
    setBroadcasting(true);
    try {
      const res = await apiFetch<{ ok: boolean; sent: number; total: number }>('/api/bot/broadcast', {
        method: 'POST',
        body: JSON.stringify({ text: broadcastText.trim() }),
      });
      showToast(`Yuborildi: ${res.sent} / ${res.total}`);
      setBroadcastText('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(msg === 'NO_BOT_TOKEN' ? 'TG_BOT_TOKEN topilmadi' : t('errors.server'));
    } finally {
      setBroadcasting(false);
    }
  };

  const handleSaveBotToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const tok = botTokenInput.trim();
    if (!tok) return;
    setBotTokenBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; firmBotUsername?: string }>('/api/integrations/bot-token', {
        method: 'POST',
        body: JSON.stringify({ token: tok }),
      });
      setBotTokenInput('');
      showToast(res.firmBotUsername ? `Bot ulandi: @${res.firmBotUsername}` : t('integ.bot_token_saved'));
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(
        msg === 'INVALID_BOT_TOKEN_FORMAT' || msg === 'INVALID_BOT_TOKEN'
          ? t('integ.bot_token_invalid')
          : t('errors.server')
      );
    } finally {
      setBotTokenBusy(false);
    }
  };

  const handleRemoveBotToken = async () => {
    if (!window.confirm(t('integ.bot_token_confirm_remove'))) return;
    setBotTokenBusy(true);
    try {
      await apiFetch('/api/integrations/bot-token', { method: 'DELETE' });
      showToast(t('common.saved'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setBotTokenBusy(false);
    }
  };

  const widgetFirmId = data.myFirmaId || user?.firma_id || 1;
  const widgetEndpoint = `${window.location.origin}/api/public/widget/${widgetFirmId}`;
  const widgetSnippet = `<!-- GrandTuran CRM Chat Widget -->
<script>
(function(){
  var endpoint = ${JSON.stringify(widgetEndpoint)};
  var btn = document.createElement('button');
  btn.textContent = 'Savol bormi?';
  btn.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:9999;padding:12px 18px;border:0;border-radius:999px;background:#2563eb;color:#fff;font:600 14px sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.25)';
  var box = document.createElement('form');
  box.style.cssText = 'display:none;position:fixed;right:20px;bottom:76px;z-index:9999;width:290px;padding:14px;border-radius:14px;background:#0f172a;color:#f8fafc;border:1px solid #334155;font:13px sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.35)';
  box.innerHTML = '<div style="font-weight:700;margin-bottom:8px">GrandTuran Travel</div>'
    + '<input name="name" placeholder="Ismingiz" style="width:100%;box-sizing:border-box;margin-bottom:6px;padding:8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"/>'
    + '<input name="phone" required placeholder="+998 90 123 45 67" style="width:100%;box-sizing:border-box;margin-bottom:6px;padding:8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"/>'
    + '<textarea name="message" rows="2" placeholder="Qaysi tur yoki bilet?" style="width:100%;box-sizing:border-box;margin-bottom:8px;padding:8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"></textarea>'
    + '<button type="submit" style="width:100%;padding:9px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer">Yuborish</button>';
  btn.onclick = function(){ box.style.display = box.style.display === 'none' ? 'block' : 'none'; };
  box.onsubmit = function(e){
    e.preventDefault();
    var fd = new FormData(box);
    fetch(endpoint, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ name:fd.get('name'), phone:fd.get('phone'), message:fd.get('message') }) })
      .then(function(){ box.innerHTML = '<div style="padding:12px;text-align:center;color:#34d399;font-weight:600">Qabul qilindi! Tez orada bog\\'lanamiz.</div>'; });
  };
  document.body.appendChild(btn);
  document.body.appendChild(box);
})();
</script>`;

  const Badge = ({ ok }: { ok: boolean }) => (
    <span className={`text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>
      {ok ? t('integ.connected') : t('integ.not_connected')}
    </span>
  );

  return (
    <div className="space-y-5">
      {/* Top Row: strictly personal Telegram phone binding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Send size={13} /> {t('integ.tg_acc')}
            </div>
            <Badge ok={data.myTelegramLinked || Boolean(data.telegramId)} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('integ.web_easy_hint')}
          </p>

          {tgStep === 'phone' ? (
            <form onSubmit={handleSendTgCode} className="space-y-2.5">
              <label htmlFor="my-tg-phone" className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {t('integ.my_phone_label')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="my-tg-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={t('inbox.link_phone_placeholder')}
                  className="gt-input flex-1 min-w-[200px] px-3 py-2 text-sm font-mono-num"
                />
                <button
                  type="submit"
                  disabled={savingPhone || !phoneInput.trim()}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingPhone && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('integ.web_send_code')}</span>
                </button>
                {data.mySessionExists && !data.mySessionMismatch && (
                  <button
                    type="button"
                    disabled={syncingTg}
                    onClick={handleSyncTgChats}
                    className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={13} className={syncingTg ? 'animate-spin' : ''} />
                    <span>{t('integ.web_sync_chats')}</span>
                  </button>
                )}
                {(data.myTelegramLinked || data.mySessionExists) && (
                  <button
                    type="button"
                    disabled={savingPhone}
                    onClick={unlinkMyTelegram}
                    className="gt-btn-secondary px-3 py-2 text-xs text-rose-400 hover:border-rose-400 cursor-pointer"
                  >
                    {t('integ.disconnect_phone')}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyTgCode} className="space-y-3 p-3.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)]">
              <div className="text-xs font-semibold text-[var(--text)] font-mono-num">{phoneInput}</div>
              {tgStep === 'code' && (
                <label className="block space-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('integ.web_code_label')}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={tgCode}
                    onChange={(e) => setTgCode(e.target.value)}
                    placeholder={t('integ.web_code_placeholder')}
                    className="gt-input w-full px-3 py-2 text-sm font-mono-num tracking-widest"
                  />
                </label>
              )}
              {tgStep === '2fa' && (
                <label className="block space-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('integ.web_2fa_label')}</span>
                  <input
                    type="password"
                    required
                    value={tg2fa}
                    onChange={(e) => setTg2fa(e.target.value)}
                    placeholder={t('integ.web_2fa_placeholder')}
                    className="gt-input w-full px-3 py-2 text-sm"
                  />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingPhone && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('integ.web_verify')}</span>
                </button>
                <button
                  type="button"
                  disabled={savingPhone}
                  onClick={() => {
                    setTgStep('phone');
                    setTgCode('');
                    setTg2fa('');
                  }}
                  className="gt-btn-secondary px-3 py-2 text-xs cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          )}

          <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-3">
            <span>{t('integ.my_account_only')}</span>
            {data.myTelegramPhone && <span className="font-mono-num text-[var(--text-secondary)]">{data.myTelegramPhone}</span>}
            {data.telegramId && <span className="font-mono-num">TG ID: {data.telegramId}</span>}
            <span className="font-mono-num">Firma: {data.myFirmaId} · User ID: {data.myUserId}</span>
          </div>

          <div className="pt-3 border-t border-[var(--border)] space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">{t('integ.session_status')}</span>
              {data.mySessionMismatch ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--danger)]">
                  <AlertTriangle size={12} /> {t('integ.session_mismatch')} ({data.mySessionPhone})
                </span>
              ) : data.mySessionExists ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                  <CheckCircle2 size={12} /> {t('integ.session_ok')} {data.mySessionPhone ? `(${data.mySessionPhone})` : ''}
                </span>
              ) : (
                <span className="text-[var(--warning)]">{t('integ.session_missing')}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">2FA</span>
              <span className={data.twoFaActive ? 'text-[var(--success)] font-semibold' : 'text-[var(--text-muted)]'}>
                {data.twoFaActive
                  ? `${t('integ.twofa_active')} (${[data.twoFaHasBot ? 'Telegram Bot' : '', data.twoFaHasSms ? 'SMS' : ''].filter(Boolean).join(' + ')})`
                  : t('integ.twofa_inactive')}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Megaphone size={13} /> {t('integ.tg_channel')}
            </div>
            <Badge ok={Boolean(data.telegramChannelConnected)} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('integ.tg_channel_desc')}
          </p>
          <form onSubmit={handleSaveTgChannel} className="space-y-2.5">
            <input
              type="text"
              value={tgChannelInput}
              onChange={(e) => setTgChannelInput(e.target.value)}
              placeholder="@grandturan_channel yoki https://t.me/..."
              className="gt-input w-full px-3 py-2 text-xs font-mono-num"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingTgChannel || !tgChannelInput.trim()}
                className="gt-btn-primary flex-1 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingTgChannel ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                <span>{t('common.save')}</span>
              </button>
              {data.telegramChannelConnected && (
                <button
                  type="button"
                  disabled={savingTgChannel}
                  onClick={handleDisconnectTgChannel}
                  className="gt-btn-secondary px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
                >
                  {t('mail.disconnect')}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Telegram Bot Token — Quick Connect (owner & boss) */}
      {(data.canEditBotToken || isOwner || user?.rol === 'boshliq') && (
        <div className="gt-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Bot size={14} className="text-[var(--accent)]" /> {t('integ.bot_token_title')}
            </div>
            <Badge ok={Boolean(data.firmBotConfigured)} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('integ.bot_token_desc')}
          </p>
          {data.firmBotConfigured && (
            <div className="flex flex-wrap items-center gap-3 text-xs px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]">
              <CheckCircle2 size={14} className="text-[var(--success)] shrink-0" />
              <span className="font-mono-num text-[var(--text)]">{data.firmBotMasked || '••••••'}</span>
              {data.firmBotUsername && (
                <a
                  href={`https://t.me/${data.firmBotUsername}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--accent)] font-semibold hover:underline"
                >
                  @{data.firmBotUsername}
                </a>
              )}
            </div>
          )}
          <form onSubmit={handleSaveBotToken} className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={botTokenInput}
              onChange={(e) => setBotTokenInput(e.target.value)}
              placeholder={t('integ.bot_token_placeholder')}
              aria-label={t('integ.bot_token_title')}
              className="gt-input flex-1 min-w-[240px] px-3 py-2 text-xs font-mono-num"
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={botTokenBusy || !botTokenInput.trim()}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
            >
              {botTokenBusy ? <Loader2 size={13} className="animate-spin" /> : <Bot size={13} />}
              <span>{t('integ.bot_token_save')}</span>
            </button>
            {data.firmBotConfigured && (
              <button
                type="button"
                disabled={botTokenBusy}
                onClick={handleRemoveBotToken}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
              >
                <Trash2 size={13} />
                <span>{t('mail.disconnect')}</span>
              </button>
            )}
          </form>
        </div>
      )}

      {/* Quick Inline WhatsApp Card (Telegram-style 1-step phone connect) */}
      <div className="gt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <MessageCircle size={14} className="text-emerald-400" /> WhatsApp — Tezkor ulash
          </div>
          <Badge ok={data.whatsappConnected} />
        </div>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Telegram kabi oson: WhatsApp raqamingizni kiriting va <strong>Ulash</strong> tugmasini bosing. Mijozlar uchun tayyor <code className="font-mono-num">wa.me</code> havolasi darhol yaratiladi, avtomatik yozishmalarni Suhbatlarga olish uchun esa pastdagi Meta Cloud API bo‘limidan foydalanishingiz mumkin.
        </p>

        <form onSubmit={handleQuickSaveWa} className="flex flex-wrap items-center gap-2">
          <input
            type="tel"
            value={waPhoneInput}
            onChange={(e) => setWaPhoneInput(e.target.value)}
            placeholder="+998 90 123 45 67"
            aria-label="WhatsApp raqam"
            className="gt-input flex-1 min-w-[200px] px-3 py-2 text-sm font-mono-num"
          />
          <button
            type="submit"
            disabled={waBusy || !waPhoneInput.trim()}
            className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
          >
            {waBusy && <Loader2 size={13} className="animate-spin" />}
            <span>{data.whatsappConnected ? 'Yangilash' : 'Ulash'}</span>
          </button>
          {data.whatsappConnected && (
            <>
              <button
                type="button"
                onClick={() => {
                  const clean = data.whatsappNumber.replace(/\D/g, '');
                  navigator.clipboard?.writeText(`https://wa.me/${clean}`);
                  showToast(t('common.copied'));
                }}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                <Copy size={12} /> wa.me havola
              </button>
              <button
                type="button"
                disabled={waTesting}
                onClick={handleTestWa}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-60"
              >
                {waTesting ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} className="text-emerald-400" />}
                Test xabar
              </button>
              <button
                type="button"
                disabled={waBusy}
                onClick={handleQuickDisconnectWa}
                className="gt-btn-secondary px-3 py-2 text-xs text-rose-400 hover:border-rose-400 cursor-pointer"
              >
                {t('mail.disconnect')}
              </button>
            </>
          )}
        </form>

        {data.whatsappConnected && data.whatsappNumber && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="text-[var(--text-muted)]">Mijoz yozish havolasi:</span>
            <code className="px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)] font-mono-num text-[11px]">
              {`https://wa.me/${data.whatsappNumber.replace(/\D/g, '')}`}
            </code>
          </div>
        )}

        <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-[11px]">
          <summary className="cursor-pointer font-semibold text-[var(--text-secondary)] hover:text-[var(--text)]">
            Avtomatik Meta Cloud API sozlamalari (ixtiyoriy)
          </summary>
          <div className="mt-3 space-y-2.5">
            <label className="block space-y-1 text-[var(--text-muted)]">
              <span>Access Token (Meta Developers → WhatsApp → API Setup)</span>
              <input
                type="password"
                autoComplete="new-password"
                value={waTokenInput}
                onChange={(e) => setWaTokenInput(e.target.value)}
                placeholder="EAA..."
                className="gt-input w-full px-3 py-1.5 text-xs font-mono-num"
              />
            </label>
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-muted)] shrink-0">Webhook:</span>
              <code className="flex-1 truncate px-2 py-1 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[10px]">
                {`${window.location.origin}/api/whatsapp/webhook`}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/api/whatsapp/webhook`);
                  showToast(t('common.copied'));
                }}
                className="gt-btn-secondary p-1.5 cursor-pointer shrink-0"
                aria-label="Copy WhatsApp webhook URL"
              >
                <Copy size={12} />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-muted)] shrink-0">Verify token:</span>
              <code className="flex-1 truncate px-2 py-1 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[10px]">
                gtcrm-wa-verify
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText('gtcrm-wa-verify');
                  showToast(t('common.copied'));
                }}
                className="gt-btn-secondary p-1.5 cursor-pointer shrink-0"
                aria-label="Copy WhatsApp verify token"
              >
                <Copy size={12} />
              </button>
            </div>
          </div>
        </details>
      </div>

      {/* Owner-only Telegram Session Audit & Fix Panel */}
      {isOwner && audit && (
        <div className="gt-card p-6 space-y-4 border-[var(--accent-border)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                <ShieldAlert size={15} className="text-[var(--accent)]" /> {t('integ.audit_title')}
              </div>
              <p className="text-xs text-[var(--text-muted)] max-w-2xl">{t('integ.audit_desc')}</p>
            </div>
            {audit.serviceCount > 0 && (
              <button
                type="button"
                disabled={auditBusy}
                onClick={() => handlePurgeChats({ serviceOnly: true })}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--danger)] cursor-pointer"
              >
                <Trash2 size={13} /> {t('integ.audit_clean_service')} ({audit.serviceCount})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full gt-table text-xs">
              <thead>
                <tr>
                  <th>ID / Firma</th>
                  <th>Akkaunt</th>
                  <th>CRM raqam</th>
                  <th>VPS Sessiya</th>
                  <th className="text-right">TG chatlar</th>
                  <th>Holat</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {audit.rows.map((r) => {
                  const hasIssue = r.mismatch || r.duplicate || r.wrongFirmaFile;
                  return (
                    <tr key={r.id}>
                      <td className="font-mono-num whitespace-nowrap">
                        #{r.id} · F:{r.expectedFirma}
                        <div className="text-[10px] text-[var(--text-muted)]">{r.firma_nom}</div>
                      </td>
                      <td>
                        <div className="font-semibold text-[var(--text)]">{r.ism}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {r.login} · {t(`role.${r.rol}`)}
                        </div>
                      </td>
                      <td className="font-mono-num whitespace-nowrap">
                        <div>{r.telegram_raqam || '—'}</div>
                        {r.tg_chat && <div className="text-[10px] text-[var(--text-muted)]">Bot: {r.tg_chat}</div>}
                      </td>
                      <td className="font-mono-num whitespace-nowrap">
                        {r.session ? (
                          <>
                            <div className="text-[var(--text)]">{r.session.file}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">{r.session.phone || '—'}</div>
                          </>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="text-right font-mono-num">{r.totalTgChats}</td>
                      <td>
                        {hasIssue ? (
                          <span className="inline-flex flex-col gap-0.5 text-[10px] font-bold text-[var(--danger)]">
                            {r.mismatch && <span>{t('integ.audit_mismatch')}</span>}
                            {r.duplicate && <span>{t('integ.audit_duplicate')}</span>}
                            {r.wrongFirmaFile && <span>{t('integ.audit_wrong_firma')}</span>}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-[var(--success)]">{t('integ.audit_ok')}</span>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {r.session && (
                            <button
                              type="button"
                              disabled={auditBusy}
                              onClick={() => handleUnlinkSession(r.session!.firmaId, r.session!.userId)}
                              className="gt-btn-secondary px-2 py-1 text-[10px] text-[var(--danger)] cursor-pointer"
                            >
                              {t('integ.audit_unlink')}
                            </button>
                          )}
                          {r.totalTgChats > 0 && (
                            <button
                              type="button"
                              disabled={auditBusy}
                              onClick={() => handlePurgeChats({ userId: r.id })}
                              className="gt-btn-secondary px-2 py-1 text-[10px] cursor-pointer"
                            >
                              {t('integ.audit_purge')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Google Sheets & Website Widget Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Google Sheets auto-import */}
        <div className="lg:col-span-7 gt-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <FileSpreadsheet size={14} className="text-emerald-400" /> Google Sheets
            </div>
            <Badge ok={sheets.length > 0} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Reklama yoki boshqa tizimdan keladigan lidlar jadvalini ulang. Jadval «Havola orqali hammaga ochiq» (Anyone with the link) bo'lishi kifoya — yangi raqamlar avtomatik CRMga tushadi.
          </p>

          {sheets.length > 0 && (
            <div className="space-y-2">
              {sheets.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--text)] truncate">{s.nom}</div>
                    <div className="text-[10px] text-[var(--text-muted)] font-mono-num">
                      Qatorlar: {s.oxirgi_soni || 0}
                      {s.oxirgi_sinx ? ` · ${s.oxirgi_sinx.slice(0, 16).replace('T', ' ')}` : ''}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={sheetSyncId === s.id}
                      onClick={() => handleSyncSheet(s.id)}
                      className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw size={11} className={sheetSyncId === s.id ? 'animate-spin' : ''} />
                      Yuklash
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSheet(s.id)}
                      aria-label={`O'chirish: ${s.nom}`}
                      className="gt-btn-secondary p-1.5 text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSheetPreview(null);
              setSheetModalOpen(true);
            }}
            className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
          >
            <Plus size={13} /> {sheets.length > 0 ? 'Yana jadval ulash' : 'Google Sheets ulash'}
          </button>
        </div>

        {/* Website Chat Widget */}
        <div className="lg:col-span-5 gt-card p-6 space-y-4 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Globe size={14} className="text-sky-400" /> Sayt (Chat vidjet)
            </div>
            <Badge ok={true} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed flex-1">
            Tayyor kodni nusxalab saytingizga joylashtiring. Mehmon yozgan ism, telefon va savol to'g'ridan-to'g'ri sizning firmangizga yangi lid bo'lib tushadi.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWidgetModalOpen(true)}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
            >
              <Copy size={13} /> Kodni olish
            </button>
          </div>
        </div>
      </div>

      {/* Owner-only Telegram Bot Hook & Subscribers Broadcast */}
      {isOwner && (
        <div className="gt-card p-6 space-y-4 border-[var(--accent-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                <Bot size={15} className="text-[var(--accent)]" /> Telegram Bot Hook & Yangilik tarqatish
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Bot chap tomonidagi «GrandTuran CRM» tugmasini yangilang va obunachilarga aksiya/yangilik yuboring.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono-num text-[var(--text-secondary)] px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]">
                Obunachilar: <strong>{botSubs.activeCount}</strong> / {botSubs.totalCount}
              </span>
              <button
                type="button"
                disabled={botSyncing}
                onClick={handleBotMenuSync}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={13} className={botSyncing ? 'animate-spin' : ''} />
                CRM tugmasini yangilash
              </button>
            </div>
          </div>

          <form onSubmit={handleBroadcast} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={broadcastText}
              onChange={(e) => setBroadcastText(e.target.value)}
              placeholder="Aksiya yoki yangilik matni (barcha faol obunachilarga yuboriladi)..."
              className="gt-input flex-1 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={broadcasting || !broadcastText.trim() || botSubs.activeCount === 0}
              className="gt-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {broadcasting ? <Loader2 size={13} className="animate-spin" /> : <Megaphone size={13} />}
              Yuborish
            </button>
          </form>
        </div>
      )}

      {/* Other Connections */}
      <div className="gt-card p-6 space-y-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.other')}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => openChannelModal('ig')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <Instagram size={16} className="text-pink-400" /> Instagram
              </div>
              {data.instagramAccount && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.instagramAccount}</div>
              )}
            </div>
            <Badge ok={data.instagramConnected} />
          </button>
          <button
            type="button"
            onClick={() => openChannelModal('wa')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <MessageCircle size={16} className="text-emerald-400" /> WhatsApp
              </div>
              {data.whatsappNumber && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.whatsappNumber}</div>
              )}
            </div>
            <Badge ok={data.whatsappConnected} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFbAccountId(data.facebookAdsId || '');
              setFbToken('');
              setFbModalOpen(true);
            }}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <Facebook size={16} className="text-blue-400" /> Facebook Ads
              </div>
              {data.facebookAdsId && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.facebookAdsId}</div>
              )}
            </div>
            <Badge ok={Boolean(data.facebookAdsConnected)} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/pochta')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <Mail size={16} className="text-sky-400" /> Pochta
              </div>
              {data.emailAddress && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.emailAddress}</div>
              )}
            </div>
            <Badge ok={data.emailConnected} />
          </button>
        </div>
      </div>

      {/* Google Sheets Connect Modal */}
      {sheetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAddSheet} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                <FileSpreadsheet size={16} className="text-emerald-400" /> Google Sheets ulash
              </h3>
              <button type="button" onClick={() => setSheetModalOpen(false)} aria-label="Close" className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Jadval nomi</span>
              <input
                type="text"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="Masalan: Fukuok lid 2026"
                className="gt-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Google Sheets havolasi *</span>
              <input
                type="url"
                required
                value={sheetUrl}
                onChange={(e) => {
                  setSheetUrl(e.target.value);
                  setSheetPreview(null);
                }}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            {sheetPreview && (
              <div
                className={`p-2.5 rounded-[var(--radius-sm)] text-xs border ${
                  sheetPreview.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                }`}
              >
                {sheetPreview.ok
                  ? `Ulanish muvaffaqiyatli! Topilgan qatorlar: ${sheetPreview.count || 0}`
                  : sheetPreview.error === 'SHEET_NOT_PUBLIC'
                  ? 'Jadval ochiq emas. Google Sheets → Share → Anyone with the link (Viewer).'
                  : 'Havolani tekshirib qayta urinib ko\'ring.'}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={sheetTesting || !sheetUrl.trim()}
                onClick={handleTestSheet}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-60"
              >
                {sheetTesting && <Loader2 size={13} className="animate-spin" />}
                Tekshirish
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setSheetModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={sheetSaving || !sheetUrl.trim()}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {sheetSaving && <Loader2 size={13} className="animate-spin" />}
                  Ulash
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Website Chat Widget Embed Modal */}
      {widgetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="gt-popover w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                <Globe size={16} className="text-sky-400" /> Sayt uchun chat vidjet kodi
              </h3>
              <button type="button" onClick={() => setWidgetModalOpen(false)} aria-label="Close" className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Quyidagi kodni saytingizdagi <code className="font-mono-num">&lt;/body&gt;</code> tegi oldidan joylashtiring. Firma ID: <strong className="font-mono-num">#{widgetFirmId}</strong>
            </p>
            <textarea
              readOnly
              rows={10}
              value={widgetSnippet}
              className="gt-input w-full px-3 py-2 text-[11px] font-mono-num leading-relaxed"
            />
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setWidgetModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.close')}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(widgetSnippet);
                  showToast(t('common.copied'));
                }}
                className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Copy size={13} /> Nusxalash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Instagram / WhatsApp Connect Modal */}
      {channelModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveChannel} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                {channelModal === 'ig' ? (
                  <>
                    <Instagram size={16} className="text-pink-400" /> {t('integ.ig_connect')}
                  </>
                ) : (
                  <>
                    <MessageCircle size={16} className="text-emerald-400" /> {t('integ.wa_connect')}
                  </>
                )}
              </h3>
              <button type="button" onClick={() => setChannelModal(null)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="text-xs text-[var(--text-muted)] leading-relaxed">
              {channelModal === 'wa'
                ? 'Oson ulash: WhatsApp telefon raqamingizni kiriting. Token ixtiyoriy (Meta Cloud API ishlatsangiz).'
                : 'Oson ulash: Instagram @username kiriting. Token ixtiyoriy (Meta Direct API ishlatsangiz).'}
            </div>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{channelModal === 'ig' ? t('integ.ig_account_label') : t('integ.wa_phone_label')}</span>
              <input
                type={channelModal === 'ig' ? 'text' : 'tel'}
                required
                value={channelAccount}
                onChange={(e) => setChannelAccount(e.target.value)}
                placeholder={channelModal === 'ig' ? '@grandturan_travel' : '+998901234567'}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{t('integ.ch_token_label')}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={channelToken}
                onChange={(e) => setChannelToken(e.target.value)}
                placeholder={t('integ.ch_token_placeholder')}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2 text-[11px]">
              <div className="font-semibold text-[var(--text)]">{t('integ.webhook_label')} (Meta / Cloud API)</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate px-2 py-1 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[10px]">
                  {`${window.location.origin}/api/${channelModal === 'ig' ? 'instagram' : 'whatsapp'}/webhook`}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `${window.location.origin}/api/${channelModal === 'ig' ? 'instagram' : 'whatsapp'}/webhook`
                    );
                    showToast(t('common.copied'));
                  }}
                  className="gt-btn-secondary p-1.5 cursor-pointer shrink-0"
                  aria-label="Copy webhook URL"
                >
                  <Copy size={12} />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[var(--text-muted)] shrink-0">Verify token:</span>
                <code className="flex-1 truncate px-2 py-1 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[10px]">
                  {channelModal === 'ig' ? 'gtcrm-verify' : 'gtcrm-wa-verify'}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(channelModal === 'ig' ? 'gtcrm-verify' : 'gtcrm-wa-verify');
                    showToast(t('common.copied'));
                  }}
                  className="gt-btn-secondary p-1.5 cursor-pointer shrink-0"
                  aria-label="Copy verify token"
                >
                  <Copy size={12} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {(channelModal === 'ig' ? data.instagramConnected : data.whatsappConnected) ? (
                <button
                  type="button"
                  disabled={savingChannel}
                  onClick={handleDisconnectChannel}
                  className="gt-btn-secondary px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
                >
                  {t('mail.disconnect')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setChannelModal(null)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingChannel}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingChannel && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('common.save')}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Facebook Business / Ads Manager Modal */}
      {fbModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveFbAds} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                <Facebook size={16} className="text-blue-400" /> Facebook Business / Ads Manager
              </h3>
              <button type="button" onClick={() => setFbModalOpen(false)} aria-label="Close" className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Facebook reklama kabineti ID (act_...) va ixtiyoriy Access Token kiriting — reklama lidlari CRMga bog'lanadi.
            </p>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Ad Account ID / Business ID</span>
              <input
                type="text"
                required
                value={fbAccountId}
                onChange={(e) => setFbAccountId(e.target.value)}
                placeholder="act_123456789012345"
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Access Token (ixtiyoriy)</span>
              <input
                type="password"
                autoComplete="new-password"
                value={fbToken}
                onChange={(e) => setFbToken(e.target.value)}
                placeholder={data.facebookAdsConnected ? 'Saqlangan (o‘zgartirish uchun yangisini kiriting)' : 'EAA...'}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            <div className="flex items-center justify-between gap-2 pt-1">
              {data.facebookAdsConnected ? (
                <button
                  type="button"
                  disabled={savingFb}
                  onClick={handleDisconnectFbAds}
                  className="gt-btn-secondary px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
                >
                  {t('mail.disconnect')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setFbModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingFb || !fbAccountId.trim()}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingFb && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('common.save')}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Departments grid matching image_cb2abbcc.png */}
      <div className="gt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.departments')}</div>
          <form onSubmit={addDept} className="flex items-center gap-2">
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder={t('integ.dept_placeholder')}
              className="gt-input px-3 py-1.5 text-xs w-56"
            />
            <button type="submit" className="gt-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer">
              <Plus size={13} /> {t('integ.add_dept')}
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {data.departments.map((d) => (
            <div key={d.id} className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                  <Building2 size={14} className="text-[var(--accent)]" /> {d.nom}
                </div>
                <button type="button" onClick={() => deleteDept(d.id)} className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Telegram</span>
                  <Badge ok={d.telegram_holat === 'ulangan'} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Instagram</span>
                  <Badge ok={d.instagram_holat === 'ulangan'} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
