import React, { useState, useEffect, useCallback } from 'react';
import {
  Key,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Play,
  FileText,
  Download,
  ShieldCheck,
  Terminal,
  Trash2,
  RotateCcw,
  Pause,
  Radio,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Building2,
  Users,
  Printer
} from 'lucide-react';
import { GatewayConfig } from '../../types';
import { KhetsiLogo } from '../common/BrandLogos';
import { copyToClipboard } from '../../utils/clipboard';

interface KhetsiWireTrace {
  id: string;
  timestamp: string;
  mode: 'SANDBOX' | 'LIVE';
  direction: 'INBOUND_FROM_KHETSI' | 'OUTBOUND_FROM_PORTAL';
  method: string;
  endpoint: string;
  channel: string;
  authMethod: string;
  authVerified: boolean;
  hmacVerified: boolean | null;
  httpStatus: number;
  latencyMs: number;
  reference?: string;
  msisdn?: string;
  amount?: number;
  requestHeaders: Record<string, string>;
  requestBody: any;
  responseBody: any;
}

interface PendingCheckoutItem {
  checkoutRef: string;
  phoneNumber: string;
  planName: string;
  amount: number;
  siteName: string;
  createdAt: string;
}

interface KhetsiGatewayPanelProps {
  gateway: GatewayConfig;
  onUpdateCredentials: (provider: string, updates: Partial<GatewayConfig>) => void;
  onSyncSplashReminder?: () => void;
}

export const KhetsiGatewayPanel: React.FC<KhetsiGatewayPanelProps> = ({
  gateway,
  onUpdateCredentials
}) => {
  const [activeTab, setActiveTab] = useState<'setup' | 'sandbox' | 'docs'>('setup');
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [liveBaseUrl, setLiveBaseUrl] = useState(
    typeof window !== 'undefined' ? window.location.origin : 'http://169.58.98.92:3000'
  );

  // Server-authoritative Khetsi config & outbound credentials
  const [billerCode, setBillerCode] = useState(gateway.billerCode || 'TCONNECT');
  const [merchantId, setMerchantId] = useState(gateway.merchantId || 'LPB-TCONNECT');
  const [isLive, setIsLive] = useState(Boolean(gateway.isLive));
  const [showOnLiveSplash, setShowOnLiveSplash] = useState(Boolean(gateway.showOnLiveSplash));
  const [requireHmacSignature, setRequireHmacSignature] = useState(Boolean(gateway.requireHmacSignature));
  const [outboundPushUrl, setOutboundPushUrl] = useState(gateway.outboundPushUrl || '');

  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [endpoints, setEndpoints] = useState<Record<string, string>>({});

  // Reveal toggles & feedback
  const [showClientSecret, setShowClientSecret] = useState(false);
  const [showBearerToken, setShowBearerToken] = useState(false);
  const [showHmacSecret, setShowHmacSecret] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Real-Time Sandbox Wire Inspector state
  const [traces, setTraces] = useState<KhetsiWireTrace[]>([]);
  const [pendingCheckouts, setPendingCheckouts] = useState<PendingCheckoutItem[]>([]);
  const [traceStats, setTraceStats] = useState({
    totalRequests: 0,
    verifiedCount: 0,
    sandboxCount: 0,
    liveCount: 0,
    pendingCheckoutsCount: 0,
    settledTransactionsCount: 0,
    totalRevenueLsl: 0
  });
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [isAutoPolling, setIsAutoPolling] = useState(true);

  // Sandbox Simulator state
  const [simChannel, setSimChannel] = useState<'APP' | 'USSD' | 'INTERNET_BANKING'>('APP');
  const [simPhone, setSimPhone] = useState('58123456');
  const [simAmount, setSimAmount] = useState<number>(10);
  const [simCheckoutRef, setSimCheckoutRef] = useState('');
  const [simCustomerName, setSimCustomerName] = useState('Thabo Mokoena');
  const [isSimulating, setIsSimulating] = useState(false);
  const [lastSimResult, setLastSimResult] = useState<any>(null);

  // Documentation Markdown state (External PostBank Spec + Internal T-Connect Runbook)
  const [docAudience, setDocAudience] = useState<'postbank' | 'internal'>('postbank');
  const [docsMarkdown, setDocsMarkdown] = useState('');
  const [internalRunbookMarkdown, setInternalRunbookMarkdown] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(false);

  const handleCopyValue = (id: string, value: string) => {
    void copyToClipboard(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const fetchKhetsiConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/khetsi/config');
      const data = await res.json();
      if (res.ok && data.success && data.config) {
        const c = data.config;
        setLiveBaseUrl(data.liveBaseUrl || window.location.origin);
        setBillerCode(c.billerCode || 'TCONNECT');
        setMerchantId(c.merchantId || 'LPB-TCONNECT');
        setIsLive(Boolean(c.isLive));
        setShowOnLiveSplash(Boolean(c.showOnLiveSplash));
        setRequireHmacSignature(Boolean(c.requireHmacSignature));
        setOutboundPushUrl(c.outboundPushUrl || '');
        setClientId(c.clientId || '');
        setClientSecret(c.clientSecret || '');
        setBearerToken(c.bearerToken || '');
        setWebhookSecret(c.webhookSecret || '');
        setEndpoints(data.endpoints || {});
      }
    } catch {
      // Keep fallback local values if offline
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  const fetchTraces = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/khetsi/traces');
      const data = await res.json();
      if (res.ok && data.success) {
        const nextTraces: KhetsiWireTrace[] = Array.isArray(data.traces) ? data.traces : [];
        setTraces(nextTraces);
        setPendingCheckouts(Array.isArray(data.pendingCheckouts) ? data.pendingCheckouts : []);
        if (data.stats) setTraceStats(data.stats);
        if (nextTraces.length > 0) {
          setSelectedTraceId((prev) =>
            prev && nextTraces.some((t) => t.id === prev) ? prev : nextTraces[0].id
          );
        }
      }
    } catch {}
  }, []);

  const fetchDocs = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const [extRes, intRes] = await Promise.all([
        fetch('/api/v1/khetsi/docs.md'),
        fetch('/api/admin/khetsi/internal-runbook.md')
      ]);
      if (extRes.ok) {
        setDocsMarkdown(await extRes.text());
      }
      if (intRes.ok) {
        setInternalRunbookMarkdown(await intRes.text());
      }
    } catch {} finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    void fetchKhetsiConfig();
    void fetchTraces();
  }, [fetchKhetsiConfig, fetchTraces]);

  // Real-time 2-second Wire Inspector polling while Sandbox tab is active
  useEffect(() => {
    if (!isAutoPolling) return;
    const intervalMs = activeTab === 'sandbox' ? 2000 : 8000;
    const timer = setInterval(() => {
      void fetchTraces();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeTab, isAutoPolling, fetchTraces]);

  useEffect(() => {
    if (activeTab === 'docs' && (!docsMarkdown || !internalRunbookMarkdown)) {
      void fetchDocs();
    }
  }, [activeTab, docsMarkdown, internalRunbookMarkdown, fetchDocs]);

  const handleSaveConfig = async (overrides?: {
    nextIsLive?: boolean;
    nextShowOnLiveSplash?: boolean;
    nextRequireHmac?: boolean;
  }) => {
    setIsSaving(true);
    setFeedback(null);
    const payload = {
      billerCode: billerCode.trim() || 'TCONNECT',
      merchantId: merchantId.trim() || 'LPB-TCONNECT',
      isLive: overrides?.nextIsLive !== undefined ? overrides.nextIsLive : isLive,
      showOnLiveSplash:
        overrides?.nextShowOnLiveSplash !== undefined ? overrides.nextShowOnLiveSplash : showOnLiveSplash,
      requireHmacSignature:
        overrides?.nextRequireHmac !== undefined ? overrides.nextRequireHmac : requireHmacSignature,
      outboundPushUrl: outboundPushUrl.trim()
    };
    try {
      const res = await fetch('/api/admin/khetsi/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', text: data.message || 'Failed to save Khetsi Pay settings.' });
        return;
      }
      setIsLive(payload.isLive);
      setShowOnLiveSplash(payload.showOnLiveSplash);
      setRequireHmacSignature(payload.requireHmacSignature);
      onUpdateCredentials('khetsi', {
        billerCode: payload.billerCode,
        merchantId: payload.merchantId,
        isLive: payload.isLive,
        isSandbox: !payload.isLive,
        status: payload.isLive ? 'operational' : 'testing',
        showOnLiveSplash: payload.showOnLiveSplash,
        requireHmacSignature: payload.requireHmacSignature,
        outboundPushUrl: payload.outboundPushUrl
      });
      setFeedback({
        type: 'success',
        text: `${data.message} Click "One-Click Sync Splash" to push splash page visibility changes to adopted routers.`
      });
      if (docsMarkdown) void fetchDocs();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Network error saving Khetsi Pay settings.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRotateCredentials = async () => {
    setIsRotating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/khetsi/rotate-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'all' })
      });
      const data = await res.json();
      if (res.ok && data.success && data.credentials) {
        setClientId(data.credentials.clientId);
        setClientSecret(data.credentials.clientSecret);
        setBearerToken(data.credentials.bearerToken);
        setWebhookSecret(data.credentials.webhookSecret);
        setConfirmRotate(false);
        setFeedback({
          type: 'success',
          text: 'New PostBank outbound tokens & signing secret generated. Share the updated Onboarding Kit with PostBank.'
        });
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to rotate credentials.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error rotating Khetsi credentials.' });
    } finally {
      setIsRotating(false);
    }
  };

  const handleCopyOnboardingKit = () => {
    const kit = [
      '=== T-CONNECT LESOTHO · KHETSI PAY (POSTBANK) INTEGRATION KIT ===',
      `Environment: ${isLive ? 'LIVE PRODUCTION' : 'SANDBOX TEST'}`,
      `Biller Code: ${billerCode}`,
      `Merchant ID: ${merchantId}`,
      `Base URL: ${liveBaseUrl}`,
      '',
      '--- OUTBOUND AUTHENTICATION CREDENTIALS (ISSUED BY T-CONNECT FOR POSTBANK) ---',
      `Option A (OAuth 2.0 Token Endpoint): POST ${endpoints.oauthToken || `${liveBaseUrl}/api/v1/khetsi/oauth/token`}`,
      `  Client ID: ${clientId}`,
      `  Client Secret: ${clientSecret}`,
      `Option B (Direct Static Bearer Token): Authorization: Bearer ${bearerToken}`,
      `HMAC-SHA256 Signing Secret (X-Khetsi-Signature): ${webhookSecret}`,
      '',
      '--- UNIFIED SINGLE-GATEWAY ENDPOINTS (APP · USSD *120*222# · INTERNET BANKING) ---',
      `1. List Wi-Fi Packages:   GET  ${endpoints.packages || `${liveBaseUrl}/api/v1/khetsi/packages`}`,
      `2. Pre-Payment Validate:  POST ${endpoints.validate || `${liveBaseUrl}/api/v1/khetsi/validate`}`,
      `3. Payment Notify Hook:   POST ${endpoints.webhook || `${liveBaseUrl}/api/v1/khetsi/webhook`}`,
      `4. Transaction Lookup:    GET  ${endpoints.transactionStatus || `${liveBaseUrl}/api/v1/khetsi/transactions/{reference}`}`,
      `5. Reversal / Refund:     POST ${endpoints.reversal || `${liveBaseUrl}/api/v1/khetsi/reversal`}`,
      '',
      '--- LIVE DOCUMENTATION ---',
      `Markdown Guide: ${endpoints.docsMarkdown || `${liveBaseUrl}/api/v1/khetsi/docs.md`}`,
      `OpenAPI 3.0 Spec: ${endpoints.openApiJson || `${liveBaseUrl}/api/v1/khetsi/openapi.json`}`
    ].join('\n');
    handleCopyValue('onboarding-kit', kit);
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSimulating(true);
    setFeedback(null);
    setLastSimResult(null);
    try {
      const res = await fetch('/api/admin/khetsi/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: simChannel,
          phoneNumber: simPhone,
          amount: simAmount,
          checkoutRef: simCheckoutRef.trim() || undefined,
          customerName: simCustomerName.trim() || 'Khetsi Sandbox Tester',
          status: 'SUCCESS'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', text: data.message || 'Sandbox simulation failed.' });
      } else {
        setLastSimResult(data.result);
        setSimCheckoutRef('');
        onUpdateCredentials('khetsi', {
          testPassedOnce: true,
          lastTestStatus: 'success',
          lastTestAt: 'Just now',
          lastTestMessage: `Sandbox ${simChannel} handshake verified (${data.bankReference})`
        });
        await fetchTraces();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error running sandbox simulation.' });
    } finally {
      setIsSimulating(false);
    }
  };

  const handleClearTraces = async () => {
    try {
      await fetch('/api/admin/khetsi/traces', { method: 'DELETE' });
      setTraces([]);
      setSelectedTraceId(null);
      setLastSimResult(null);
      await fetchTraces();
    } catch {}
  };

  const triggerBlobDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const escapeHtml = (input: string) =>
    input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const formatInlineMd = (escaped: string) =>
    escaped
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  const buildPrintableHtml = (docTitle: string, audienceTag: string, markdown: string) => {
    const lines = markdown.split('\n');
    const out: string[] = [];
    let inCode = false;
    let inList = false;
    let inTable = false;
    let tableHeaderDone = false;

    const closeList = () => {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
    };
    const closeTable = () => {
      if (inTable) {
        out.push('</tbody></table>');
        inTable = false;
        tableHeaderDone = false;
      }
    };

    for (const rawLine of lines) {
      if (rawLine.trim().startsWith('```')) {
        closeList();
        closeTable();
        if (!inCode) {
          inCode = true;
          out.push('<pre><code>');
        } else {
          inCode = false;
          out.push('</code></pre>');
        }
        continue;
      }
      if (inCode) {
        out.push(`${escapeHtml(rawLine)}\n`);
        continue;
      }

      const trimmed = rawLine.trim();
      if (!trimmed) {
        closeList();
        closeTable();
        continue;
      }
      if (trimmed === '---') {
        closeList();
        closeTable();
        out.push('<hr />');
        continue;
      }

      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        closeList();
        const cells = trimmed
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        const isSeparator = cells.every((c) => /^:?-+:?$/.test(c));
        if (isSeparator) {
          tableHeaderDone = true;
          continue;
        }
        if (!inTable) {
          inTable = true;
          tableHeaderDone = false;
          out.push('<table><thead><tr>');
          for (const c of cells) out.push(`<th>${formatInlineMd(escapeHtml(c))}</th>`);
          out.push('</tr></thead><tbody>');
        } else {
          out.push('<tr>');
          for (const c of cells) out.push(`<td>${formatInlineMd(escapeHtml(c))}</td>`);
          out.push('</tr>');
        }
        continue;
      }
      closeTable();

      if (trimmed.startsWith('#### ')) {
        closeList();
        out.push(`<h4>${formatInlineMd(escapeHtml(trimmed.slice(5)))}</h4>`);
      } else if (trimmed.startsWith('### ')) {
        closeList();
        out.push(`<h3>${formatInlineMd(escapeHtml(trimmed.slice(4)))}</h3>`);
      } else if (trimmed.startsWith('## ')) {
        closeList();
        out.push(`<h2>${formatInlineMd(escapeHtml(trimmed.slice(3)))}</h2>`);
      } else if (trimmed.startsWith('# ')) {
        closeList();
        out.push(`<h1>${formatInlineMd(escapeHtml(trimmed.slice(2)))}</h1>`);
      } else if (trimmed.startsWith('> ')) {
        closeList();
        out.push(`<blockquote>${formatInlineMd(escapeHtml(trimmed.slice(2)))}</blockquote>`);
      } else if (/^([-*]|\d+\.)\s+/.test(trimmed)) {
        if (!inList) {
          inList = true;
          out.push('<ul>');
        }
        const itemText = trimmed.replace(/^([-*]|\d+\.)\s+/, '');
        out.push(`<li>${formatInlineMd(escapeHtml(itemText))}</li>`);
      } else {
        closeList();
        out.push(`<p>${formatInlineMd(escapeHtml(trimmed))}</p>`);
      }
    }
    closeList();
    closeTable();
    if (inCode) out.push('</code></pre>');
    void tableHeaderDone;

    return [
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" />',
      `<title>${escapeHtml(docTitle)}</title>`,
      '<style>',
      'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;max-width:920px;margin:0 auto;padding:36px 28px;line-height:1.58;font-size:14px;}',
      '.banner{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f766e;padding-bottom:12px;margin-bottom:24px;}',
      '.badge{background:#0f766e;color:#fff;padding:4px 10px;border-radius:4px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;}',
      'h1{font-size:22px;margin:0 0 12px;color:#062825;}h2{font-size:17px;margin:24px 0 10px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:6px;}',
      'h3{font-size:15px;margin:18px 0 8px;color:#0f766e;}h4{font-size:14px;margin:14px 0 6px;}',
      'p,li{margin:6px 0;}ul{padding-left:20px;}hr{border:none;border-top:1px solid #e2e8f0;margin:20px 0;}',
      'blockquote{margin:12px 0;padding:10px 14px;background:#f0fdfa;border-left:4px solid #0f766e;color:#134e4a;font-size:13px;}',
      'code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#f1f5f9;padding:2px 5px;border-radius:4px;font-size:12.5px;}',
      'pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:8px;overflow-x:auto;font-size:12px;line-height:1.5;}',
      'pre code{background:transparent;padding:0;color:inherit;}',
      'table{width:100%;border-collapse:collapse;margin:14px 0;font-size:12.5px;}',
      'th,td{border:1px solid #cbd5e1;padding:7px 10px;text-align:left;vertical-align:top;}',
      'th{background:#f8fafc;font-weight:700;color:#0f172a;}',
      '@media print{body{padding:0;font-size:12px;}pre,table{page-break-inside:avoid;}}',
      '</style></head><body>',
      `<div class="banner"><div><strong>T-Connect Lesotho · Khetsi Pay (PostBank)</strong><div style="font-size:12px;color:#475569;">Generated ${escapeHtml(new Date().toISOString().slice(0, 10))} · Print (Ctrl/Cmd+P) to Save as PDF</div></div><span class="badge">${escapeHtml(audienceTag)}</span></div>`,
      out.join('\n'),
      '</body></html>'
    ].join('\n');
  };

  const handleDownloadDocs = (kind: 'postbank' | 'internal' | 'both') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'postbank') {
      triggerBlobDownload(
        docsMarkdown || '# Khetsi Pay (PostBank) API Documentation\n',
        `Khetsi-Pay-PostBank-External-API-Docs-${stamp}.md`,
        'text/markdown;charset=utf-8'
      );
      return;
    }
    if (kind === 'internal') {
      triggerBlobDownload(
        internalRunbookMarkdown || '# T-Connect Internal Khetsi Pay Operations Runbook\n',
        `TConnect-Internal-Khetsi-Pay-Runbook-${stamp}.md`,
        'text/markdown;charset=utf-8'
      );
      return;
    }
    const combined = [
      internalRunbookMarkdown || '# T-Connect Internal Khetsi Pay Operations Runbook',
      '\n\n---\n\n<!-- PART 2: EXTERNAL PARTNER SPECIFICATION FOR LESOTHO POSTBANK -->\n\n',
      docsMarkdown || '# Khetsi Pay (PostBank) API Documentation'
    ].join('');
    triggerBlobDownload(
      combined,
      `TConnect-and-PostBank-Khetsi-Complete-Docs-Bundle-${stamp}.md`,
      'text/markdown;charset=utf-8'
    );
  };

  const handleDownloadPrintableHtml = (kind: 'postbank' | 'internal') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'postbank') {
      const html = buildPrintableHtml(
        'Khetsi Pay (PostBank) — T-Connect API & Webhook Specification',
        'External · For PostBank / Khetsi Team',
        docsMarkdown || '# Khetsi Pay (PostBank) API Documentation'
      );
      triggerBlobDownload(html, `Khetsi-Pay-PostBank-API-Spec-Printable-${stamp}.html`, 'text/html;charset=utf-8');
    } else {
      const html = buildPrintableHtml(
        'T-Connect Internal Operations & Rollout Runbook — Khetsi Pay',
        'Internal · For T-Connect Team Only',
        internalRunbookMarkdown || '# T-Connect Internal Khetsi Pay Operations Runbook'
      );
      triggerBlobDownload(html, `TConnect-Internal-Khetsi-Runbook-Printable-${stamp}.html`, 'text/html;charset=utf-8');
    }
  };

  const filteredTraces = traces.filter((t) => {
    if (channelFilter === 'ALL') return true;
    return String(t.channel || '').toUpperCase() === channelFilter;
  });
  const selectedTrace = filteredTraces.find((t) => t.id === selectedTraceId) || filteredTraces[0] || null;

  const maskDisplay = (val: string, visible: boolean) => {
    if (!val) return 'Loading...';
    if (visible) return val;
    if (val.length <= 12) return '••••••••••••';
    return `${val.slice(0, 10)}••••••••••••••••${val.slice(-4)}`;
  };

  return (
    <div className="bg-[#0f1422] rounded-xl border border-[#232d42] p-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#1f283d]">
        <div className="flex items-center gap-4">
          <KhetsiLogo className="w-32 h-11 shrink-0" variant="card" />
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Khetsi Pay (PostBank)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Lesotho PostBank Unified API Gateway · App, USSD (*120*222#) &amp; Internet Banking ·{' '}
              <span className={isLive ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {isLive ? 'Live Production' : 'Sandbox Mode'}
              </span>
              {' · '}
              <span className={isLive || showOnLiveSplash ? 'text-emerald-400' : 'text-slate-400'}>
                {isLive || showOnLiveSplash ? 'Visible on Router Splash' : 'Hidden on Live Splash'}
              </span>
            </p>
          </div>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#0a0e17] border border-[#1f283d] rounded-lg self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'setup'
                ? 'bg-[#1b2438] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>Credentials &amp; Setup</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sandbox')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'sandbox'
                ? 'bg-[#0f766e] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Live Sandbox Inspector</span>
            {traces.length > 0 && (
              <span className="ml-1 font-mono tabular-nums text-[11px] opacity-90">({traces.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'docs'
                ? 'bg-[#1b2438] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Docs (Team &amp; PostBank)</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/35 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================
          TAB 1: CREDENTIALS & POSTBANK SETUP
      =================================================================== */}
      {activeTab === 'setup' && (
        <div className="space-y-6">
          {/* Quick Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#1f283d]">
            <div className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              PostBank&apos;s App, USSD (<span className="font-mono text-emerald-300">*120*222#</span>), and Internet
              Banking all call T-Connect through one unified API gateway. Share the outbound credentials below with
              Lesotho PostBank so their gateway can authenticate into T-Connect.
            </div>
            <button
              type="button"
              onClick={handleCopyOnboardingKit}
              className="px-4 py-2 rounded-lg bg-[#f05e17] hover:bg-[#d94c0b] text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedId === 'onboarding-kit' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'onboarding-kit' ? 'Onboarding Kit Copied' : 'Copy PostBank Integration Kit'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Column: Outbound Credentials Issued to PostBank */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Outbound Auth Tokens for PostBank</h3>
                {!confirmRotate ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(true)}
                    className="text-xs text-amber-400 hover:text-amber-300 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Rotate Tokens</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRotating}
                      onClick={() => void handleRotateCredentials()}
                      className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isRotating ? 'Rotating...' : 'Confirm Rotate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRotate(false)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {loadingConfig ? (
                <div className="space-y-3">
                  <div className="h-14 rounded-lg bg-[#141b2d] animate-pulse" />
                  <div className="h-14 rounded-lg bg-[#141b2d] animate-pulse" />
                  <div className="h-14 rounded-lg bg-[#141b2d] animate-pulse" />
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* OAuth 2.0 Client ID */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400 block">OAuth 2.0 Client ID</label>
                    <div className="flex items-center gap-2 bg-[#0a0e17] border border-[#1f283d] rounded-lg px-3 py-2">
                      <code className="text-xs font-mono text-cyan-300 flex-1 truncate">{clientId}</code>
                      <button
                        type="button"
                        onClick={() => handleCopyValue('client-id', clientId)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title="Copy Client ID"
                      >
                        {copiedId === 'client-id' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* OAuth 2.0 Client Secret */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400 block">
                      OAuth 2.0 Client Secret <span className="text-slate-500">· used at POST /api/v1/khetsi/oauth/token</span>
                    </label>
                    <div className="flex items-center gap-2 bg-[#0a0e17] border border-[#1f283d] rounded-lg px-3 py-2">
                      <code className="text-xs font-mono text-amber-300 flex-1 truncate">
                        {maskDisplay(clientSecret, showClientSecret)}
                      </code>
                      <button
                        type="button"
                        onClick={() => setShowClientSecret((v) => !v)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title={showClientSecret ? 'Hide Client Secret' : 'Reveal Client Secret'}
                      >
                        {showClientSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyValue('client-secret', clientSecret)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title="Copy Client Secret"
                      >
                        {copiedId === 'client-secret' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Direct Static Bearer Token */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400 block">
                      Direct Outbound Bearer Token <span className="text-slate-500">· Authorization: Bearer &lt;token&gt;</span>
                    </label>
                    <div className="flex items-center gap-2 bg-[#0a0e17] border border-[#1f283d] rounded-lg px-3 py-2">
                      <code className="text-xs font-mono text-emerald-300 flex-1 truncate">
                        {maskDisplay(bearerToken, showBearerToken)}
                      </code>
                      <button
                        type="button"
                        onClick={() => setShowBearerToken((v) => !v)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title={showBearerToken ? 'Hide Bearer Token' : 'Reveal Bearer Token'}
                      >
                        {showBearerToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyValue('bearer-token', bearerToken)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title="Copy Direct Bearer Token"
                      >
                        {copiedId === 'bearer-token' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* HMAC-SHA256 Signing Secret */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400 block">
                      Webhook HMAC-SHA256 Signing Secret <span className="text-slate-500">· X-Khetsi-Signature header</span>
                    </label>
                    <div className="flex items-center gap-2 bg-[#0a0e17] border border-[#1f283d] rounded-lg px-3 py-2">
                      <code className="text-xs font-mono text-slate-200 flex-1 truncate">
                        {maskDisplay(webhookSecret, showHmacSecret)}
                      </code>
                      <button
                        type="button"
                        onClick={() => setShowHmacSecret((v) => !v)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title={showHmacSecret ? 'Hide Signing Secret' : 'Reveal Signing Secret'}
                      >
                        {showHmacSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyValue('hmac-secret', webhookSecret)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                        title="Copy Signing Secret"
                      >
                        {copiedId === 'hmac-secret' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Environment, Biller Settings & Splash Rollout */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-white">Environment &amp; Rollout Controls</h3>

              {/* Sandbox vs Live Mode */}
              <div className="p-4 rounded-lg bg-[#0a0e17] border border-[#1f283d] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white">Gateway Mode</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Test end-to-end in Sandbox before switching to Live Production.
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-[#121829] rounded-lg border border-[#1f283d]">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveConfig({ nextIsLive: false })}
                      className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        !isLive ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Sandbox
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveConfig({ nextIsLive: true, nextShowOnLiveSplash: true })}
                      className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isLive ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Live
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#1f283d] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white">Show Khetsi Pay on Router Splash</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Enable while in Sandbox to preview on live splash pages, then click One-Click Sync Splash.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveConfig({ nextShowOnLiveSplash: !showOnLiveSplash })}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showOnLiveSplash || isLive
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#121829] text-slate-300 border border-[#232d42] hover:border-slate-500'
                    }`}
                  >
                    {showOnLiveSplash || isLive ? 'Enabled on Splash' : 'Hidden on Splash'}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#1f283d] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white">Strict HMAC-SHA256 Enforcement</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Reject unsigned webhook POSTs without a valid X-Khetsi-Signature header.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveConfig({ nextRequireHmac: !requireHmacSignature })}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      requireHmacSignature
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#121829] text-slate-300 border border-[#232d42] hover:border-slate-500'
                    }`}
                  >
                    {requireHmacSignature ? 'Strict Required' : 'Verify If Present'}
                  </button>
                </div>
              </div>

              {/* Merchant / Biller Code & Optional Outbound Push URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-400 block">PostBank Biller Code</label>
                  <input
                    type="text"
                    value={billerCode}
                    onChange={(e) => setBillerCode(e.target.value)}
                    placeholder="TCONNECT"
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0e17] border border-[#1f283d] text-xs font-mono text-white focus:outline-none focus:border-[#f05e17]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400 block">Merchant Identifier</label>
                  <input
                    type="text"
                    value={merchantId}
                    onChange={(e) => setMerchantId(e.target.value)}
                    placeholder="LPB-TCONNECT"
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0e17] border border-[#1f283d] text-xs font-mono text-white focus:outline-none focus:border-[#f05e17]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">
                  Optional Outbound PostBank Push URL <span className="text-slate-500">· leave blank for pull/bill-pay webhook mode</span>
                </label>
                <input
                  type="url"
                  value={outboundPushUrl}
                  onChange={(e) => setOutboundPushUrl(e.target.value)}
                  placeholder="https://gateway.lpb.co.ls/api/khetsi/push (optional HTTPS)"
                  className="w-full px-3 py-2 rounded-lg bg-[#0a0e17] border border-[#1f283d] text-xs font-mono text-white focus:outline-none focus:border-[#f05e17]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('sandbox')}
                  className="px-4 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Live Sandbox
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveConfig()}
                  className="px-4 py-2 rounded-lg bg-[#f05e17] hover:bg-[#d94c0b] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 2: REAL-TIME SANDBOX & WIRE INSPECTOR
      =================================================================== */}
      {activeTab === 'sandbox' && (
        <div className="space-y-6">
          {/* Quiet Tabular Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1f283d] text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-400">
              <span>
                Wire Calls:{' '}
                <strong className="font-mono tabular-nums text-white">{traceStats.totalRequests}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Auth Verified:{' '}
                <strong className="font-mono tabular-nums text-emerald-400">{traceStats.verifiedCount}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Waiting Splash Refs:{' '}
                <strong className="font-mono tabular-nums text-amber-300">{traceStats.pendingCheckoutsCount}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Settled Khetsi Payments:{' '}
                <strong className="font-mono tabular-nums text-white">{traceStats.settledTransactionsCount}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Khetsi Volume:{' '}
                <strong className="font-mono tabular-nums text-emerald-400">
                  M{Number(traceStats.totalRevenueLsl || 0).toFixed(2)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAutoPolling((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isAutoPolling
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0a0e17] border-[#232d42] text-slate-400 hover:text-white'
                }`}
              >
                {isAutoPolling ? <Radio className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isAutoPolling ? 'Live 2s Stream On' : 'Stream Paused'}</span>
              </button>
              <button
                type="button"
                onClick={() => void fetchTraces()}
                className="px-3 py-1.5 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleClearTraces()}
                className="px-3 py-1.5 rounded-lg bg-[#141b2d] hover:bg-rose-950/50 border border-[#232d42] hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Log</span>
              </button>
            </div>
          </div>

          {/* Interactive PostBank Unified Gateway Simulator */}
          <form
            onSubmit={handleRunSimulation}
            className="p-4 rounded-lg bg-[#0a0e17] border border-[#1f283d] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Simulate PostBank Unified Gateway Handshake</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Runs the exact 3-step sequence PostBank calls (OAuth2 Token &rarr; Pre-Payment Validate &rarr; Payment
                  Notify Webhook) and displays what Khetsi sends &amp; receives below in real time.
                </p>
              </div>
              <button
                type="submit"
                disabled={isSimulating}
                className="px-4 py-2 rounded-lg bg-[#0f766e] hover:bg-[#0d9488] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isSimulating ? 'Running Handshake...' : 'Run Sandbox Handshake'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">Bank Origin Channel</label>
                <select
                  value={simChannel}
                  onChange={(e) => setSimChannel(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg bg-[#121829] border border-[#232d42] text-xs text-white focus:outline-none focus:border-[#0f766e]"
                >
                  <option value="APP">Khetsi Mobile App</option>
                  <option value="USSD">Khetsi USSD (*120*222#)</option>
                  <option value="INTERNET_BANKING">PostBank Internet Banking</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">Customer Wallet (+266)</label>
                <input
                  type="text"
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="58123456"
                  className="w-full px-3 py-2 rounded-lg bg-[#121829] border border-[#232d42] text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#0f766e]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">Wi-Fi Plan Amount (LSL)</label>
                <select
                  value={simAmount}
                  onChange={(e) => setSimAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#121829] border border-[#232d42] text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#0f766e]"
                >
                  <option value={10}>M10 · Daily Pass (24h)</option>
                  <option value={60}>M60 · Weekly Pass (7d)</option>
                  <option value={220}>M220 · Monthly Pass (30d)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">Customer Name</label>
                <input
                  type="text"
                  value={simCustomerName}
                  onChange={(e) => setSimCustomerName(e.target.value)}
                  placeholder="Thabo Mokoena"
                  className="w-full px-3 py-2 rounded-lg bg-[#121829] border border-[#232d42] text-xs text-white focus:outline-none focus:border-[#0f766e]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400 block">
                  Splash Checkout Ref <span className="text-slate-500">(optional)</span>
                </label>
                <input
                  type="text"
                  list="khetsi-pending-refs"
                  value={simCheckoutRef}
                  onChange={(e) => setSimCheckoutRef(e.target.value.toUpperCase())}
                  placeholder="Blank = Direct PIN"
                  className="w-full px-3 py-2 rounded-lg bg-[#121829] border border-[#232d42] text-xs font-mono text-white focus:outline-none focus:border-[#0f766e]"
                />
                <datalist id="khetsi-pending-refs">
                  {pendingCheckouts.map((c) => (
                    <option key={c.checkoutRef} value={c.checkoutRef}>
                      {c.checkoutRef} · +266 {c.phoneNumber} · M{c.amount} ({c.siteName})
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            {lastSimResult && (
              <div className="pt-3 border-t border-[#1f283d] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-emerald-300">
                  <strong>Khetsi Received Back:</strong> {lastSimResult.receiptMessage}
                </div>
                {lastSimResult.wifiVoucherPinFormatted && (
                  <button
                    type="button"
                    onClick={() => handleCopyValue('sim-pin', lastSimResult.wifiVoucherPin)}
                    className="px-3 py-1 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'sim-pin' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>PIN: {lastSimResult.wifiVoucherPinFormatted}</span>
                  </button>
                )}
              </div>
            )}
          </form>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-white">Real-Time Khetsi Wire Trace (Latest 100 Exchanges)</div>
            <div className="flex items-center gap-1 p-1 bg-[#0a0e17] border border-[#1f283d] rounded-lg">
              {['ALL', 'APP', 'USSD', 'INTERNET_BANKING', 'PORTAL', 'API_GATEWAY'].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    channelFilter === ch ? 'bg-[#1b2438] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ch === 'INTERNET_BANKING' ? 'Web Banking' : ch === 'API_GATEWAY' ? 'Gateway' : ch}
                </button>
              ))}
            </div>
          </div>

          {/* Empty State or Split Live Wire Inspector */}
          {filteredTraces.length === 0 ? (
            <div className="p-10 rounded-lg bg-[#0a0e17] border border-[#1f283d] text-center space-y-2">
              <div className="text-sm font-semibold text-white">Waiting for Khetsi API Traffic</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                No requests have arrived yet for this filter. Click <strong>Run Sandbox Handshake</strong> above or have
                PostBank&apos;s engineers send a test call to <code className="text-emerald-300">/api/v1/khetsi/oauth/token</code>{' '}
                to watch live traffic here in real time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Left: Live Event List */}
              <div className="xl:col-span-5 bg-[#0a0e17] border border-[#1f283d] rounded-lg overflow-hidden">
                <div className="max-h-[440px] overflow-y-auto divide-y divide-[#182034]">
                  {filteredTraces.map((tr) => {
                    const active = selectedTrace?.id === tr.id;
                    const statusOk = tr.httpStatus >= 200 && tr.httpStatus < 300;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => setSelectedTraceId(tr.id)}
                        className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                          active ? 'bg-[#162038]' : 'hover:bg-[#111829]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono font-bold text-[11px] shrink-0 ${
                                statusOk ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {tr.httpStatus}
                            </span>
                            <span className="font-mono font-semibold text-cyan-300 text-[11px] shrink-0">
                              {tr.method}
                            </span>
                            <span className="font-mono text-slate-200 truncate text-[11px]">
                              {tr.endpoint.replace('/api/v1/khetsi', '') || tr.endpoint}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                            {tr.latencyMs}ms
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                          <span className="truncate">
                            {tr.channel} · {tr.mode}
                            {tr.amount ? ` · M${tr.amount}` : ''}
                            {tr.reference ? ` · ${tr.reference}` : ''}
                          </span>
                          <span className="shrink-0">
                            {new Date(tr.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit'
                            })}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Side-by-Side Incoming vs Outgoing JSON Inspector */}
              {selectedTrace && (
                <div className="xl:col-span-7 bg-[#0a0e17] border border-[#1f283d] rounded-lg p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1f283d] text-xs">
                    <div className="font-mono text-white">
                      <span className="text-cyan-300 font-bold">{selectedTrace.method}</span>{' '}
                      <span>{selectedTrace.endpoint}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                      <span className={selectedTrace.authVerified ? 'text-emerald-400' : 'text-rose-400'}>
                        {selectedTrace.authVerified ? 'Auth Verified' : 'Auth Rejected'} ({selectedTrace.authMethod})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        HTTP{' '}
                        <strong className={selectedTrace.httpStatus < 300 ? 'text-emerald-400' : 'text-rose-400'}>
                          {selectedTrace.httpStatus}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedTrace.latencyMs}ms</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Incoming Request */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">
                          {selectedTrace.direction === 'OUTBOUND_FROM_PORTAL'
                            ? 'Portal Checkout Request'
                            : 'Sent by Khetsi Gateway'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyValue(
                              'trace-req',
                              JSON.stringify(
                                { headers: selectedTrace.requestHeaders, body: selectedTrace.requestBody },
                                null,
                                2
                              )
                            )
                          }
                          className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === 'trace-req' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>Copy</span>
                        </button>
                      </div>
                      <pre className="p-3 rounded-lg bg-[#0d1220] border border-[#1f283d] text-[11px] font-mono text-slate-200 overflow-x-auto max-h-[320px] overflow-y-auto leading-relaxed">
                        {JSON.stringify(
                          { headers: selectedTrace.requestHeaders, body: selectedTrace.requestBody },
                          null,
                          2
                        )}
                      </pre>
                    </div>

                    {/* Exact Response Returned to Khetsi */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-300">Exact Response Khetsi Sees</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyValue('trace-res', JSON.stringify(selectedTrace.responseBody, null, 2))
                          }
                          className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === 'trace-res' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>Copy</span>
                        </button>
                      </div>
                      <pre className="p-3 rounded-lg bg-[#0d1220] border border-[#1f283d] text-[11px] font-mono text-emerald-200 overflow-x-auto max-h-[320px] overflow-y-auto leading-relaxed">
                        {JSON.stringify(selectedTrace.responseBody, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          TAB 3: DUAL DOCUMENTATION CENTER (POSTBANK TEAM + T-CONNECT TEAM)
      =================================================================== */}
      {activeTab === 'docs' && (
        <div className="space-y-5">
          {/* Pack Switcher & Bundle Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1f283d]">
            <div className="flex items-center gap-1 p-1 bg-[#0a0e17] rounded-lg border border-[#1f283d]">
              <button
                type="button"
                onClick={() => setDocAudience('postbank')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  docAudience === 'postbank'
                    ? 'bg-[#0f766e] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>For Khetsi / PostBank Team (External)</span>
              </button>
              <button
                type="button"
                onClick={() => setDocAudience('internal')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  docAudience === 'internal'
                    ? 'bg-[#f05e17] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>For Us — T-Connect Ops Runbook (Internal)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadDocs('both')}
              className="px-3.5 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Download Both Docs (.md Bundle)</span>
            </button>
          </div>

          {docAudience === 'postbank' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    External Partner Specification — For Lesotho PostBank / Khetsi Engineers
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Safe to share externally (contains zero live secrets). Covers unified App, USSD (
                    <span className="font-mono text-slate-200">*120*222#</span>), &amp; Internet Banking API, OAuth 2.0 +
                    Static Bearer auth, Node/Python/Java HMAC signing, and the 8-case Sandbox UAT checklist.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyValue('openapi-url', endpoints.openApiJson || `${liveBaseUrl}/api/v1/khetsi/openapi.json`)
                    }
                    className="px-3 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === 'openapi-url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'openapi-url' ? 'OpenAPI URL Copied' : 'Copy OpenAPI URL'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyValue('docs-md', docsMarkdown)}
                    className="px-3 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === 'docs-md' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'docs-md' ? 'Copied' : 'Copy Markdown'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPrintableHtml('postbank')}
                    className="px-3 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Printable HTML / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadDocs('postbank')}
                    className="px-3.5 py-2 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PostBank .md</span>
                  </button>
                </div>
              </div>

              {/* Endpoint Reference Table */}
              <div className="overflow-x-auto bg-[#0a0e17] border border-[#1f283d] rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#1f283d] text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Method</th>
                      <th className="px-4 py-2.5 font-semibold">Endpoint URL</th>
                      <th className="px-4 py-2.5 font-semibold">Purpose</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182034] font-mono">
                    {[
                      {
                        id: 'ep-oauth',
                        method: 'POST',
                        url: endpoints.oauthToken || `${liveBaseUrl}/api/v1/khetsi/oauth/token`,
                        purpose: 'Exchange Client ID + Secret for 1-hour Bearer Access Token'
                      },
                      {
                        id: 'ep-pkg',
                        method: 'GET',
                        url: endpoints.packages || `${liveBaseUrl}/api/v1/khetsi/packages`,
                        purpose: 'Fetch live Wi-Fi packages in LSL (M10 / M60 / M220)'
                      },
                      {
                        id: 'ep-val',
                        method: 'POST',
                        url: endpoints.validate || `${liveBaseUrl}/api/v1/khetsi/validate`,
                        purpose: 'Pre-payment validation (phone or KH-XXXXXX splash ref)'
                      },
                      {
                        id: 'ep-wh',
                        method: 'POST',
                        url: endpoints.webhook || `${liveBaseUrl}/api/v1/khetsi/webhook`,
                        purpose: 'Unified Payment Notify webhook (unlocks Wi-Fi or mints 16-digit PIN)'
                      },
                      {
                        id: 'ep-tx',
                        method: 'GET',
                        url: endpoints.transactionStatus || `${liveBaseUrl}/api/v1/khetsi/transactions/{reference}`,
                        purpose: 'Reconcile / query any settled transaction by bankReference'
                      },
                      {
                        id: 'ep-rev',
                        method: 'POST',
                        url: endpoints.reversal || `${liveBaseUrl}/api/v1/khetsi/reversal`,
                        purpose: 'Idempotent reversal webhook (revokes unused Wi-Fi PIN)'
                      }
                    ].map((row) => (
                      <tr key={row.id} className="hover:bg-[#111829]">
                        <td className="px-4 py-2.5 font-bold text-cyan-300 whitespace-nowrap">{row.method}</td>
                        <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{row.url}</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">{row.purpose}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCopyValue(row.id, row.url)}
                            className="text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === row.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === row.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Full External Markdown Preview */}
              <div className="bg-[#0a0e17] border border-[#1f283d] rounded-lg p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Complete PostBank / Khetsi API &amp; Webhook Specification</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    GET {endpoints.docsMarkdown || `${liveBaseUrl}/api/v1/khetsi/docs.md`}
                  </span>
                </div>
                {loadingDocs ? (
                  <div className="h-48 rounded-lg bg-[#121829] animate-pulse" />
                ) : (
                  <pre className="p-4 rounded-lg bg-[#0d1220] border border-[#1f283d] text-xs font-mono text-slate-200 overflow-x-auto max-h-[460px] overflow-y-auto whitespace-pre-wrap leading-relaxed">
                    {docsMarkdown}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Internal T-Connect Operations, Testing &amp; Go-Live Runbook
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Private guide for T-Connect Super Admin, Tech, Finance &amp; Operations — covers Day-1 onboarding,
                    joint Sandbox Wire Inspector testing, safe One-Click Sync Splash go-live, reconciliation, token
                    rotation, and guest support troubleshooting.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyValue('internal-md', internalRunbookMarkdown)}
                    className="px-3 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === 'internal-md' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'internal-md' ? 'Copied' : 'Copy Runbook'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPrintableHtml('internal')}
                    className="px-3 py-2 rounded-lg bg-[#141b2d] hover:bg-[#1d2740] border border-[#232d42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-300" />
                    <span>Printable HTML / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadDocs('internal')}
                    className="px-3.5 py-2 rounded-lg bg-[#f05e17] hover:bg-[#d94c0b] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Team Runbook .md</span>
                  </button>
                </div>
              </div>

              {/* Quick Phase Overview Table for T-Connect Staff */}
              <div className="overflow-x-auto bg-[#0a0e17] border border-[#1f283d] rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#1f283d] text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Phase</th>
                      <th className="px-4 py-2.5 font-semibold">Owner</th>
                      <th className="px-4 py-2.5 font-semibold">Action in T-Connect Control Tower</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182034]">
                    <tr className="hover:bg-[#111829]">
                      <td className="px-4 py-2.5 font-semibold text-amber-300 whitespace-nowrap">1. Handover</td>
                      <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">Super Admin</td>
                      <td className="px-4 py-2.5 text-slate-400">
                        Send PostBank External Spec (.md / HTML) + share Integration Kit tokens over a separate encrypted channel.
                      </td>
                    </tr>
                    <tr className="hover:bg-[#111829]">
                      <td className="px-4 py-2.5 font-semibold text-cyan-300 whitespace-nowrap">2. Sandbox UAT</td>
                      <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">Tech &amp; PostBank</td>
                      <td className="px-4 py-2.5 text-slate-400">
                        Keep mode on Sandbox, watch Live 2s Wire Inspector as PostBank executes UAT cases T1–T8 (App, USSD *120*222#, Internet Banking).
                      </td>
                    </tr>
                    <tr className="hover:bg-[#111829]">
                      <td className="px-4 py-2.5 font-semibold text-emerald-300 whitespace-nowrap">3. Production Cutover</td>
                      <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">Super Admin / Finance</td>
                      <td className="px-4 py-2.5 text-slate-400">
                        Enable Strict HMAC-SHA256, rotate Sandbox tokens if desired, switch Sandbox → Live, and click One-Click Sync Splash (zero user disconnects).
                      </td>
                    </tr>
                    <tr className="hover:bg-[#111829]">
                      <td className="px-4 py-2.5 font-semibold text-slate-200 whitespace-nowrap">4. Daily Recon &amp; Support</td>
                      <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">Finance &amp; Ops</td>
                      <td className="px-4 py-2.5 text-slate-400">
                        Filter Transactions by Khetsi Pay to match bankReference payouts or read backup 16-digit Wi-Fi PINs for guests.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Full Internal Runbook Preview */}
              <div className="bg-[#0a0e17] border border-[#1f283d] rounded-lg p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                    <span>Complete Internal T-Connect Operations &amp; Rollout Runbook (Admin-Protected)</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    INTERNAL ONLY · /api/admin/khetsi/internal-runbook.md
                  </span>
                </div>
                {loadingDocs ? (
                  <div className="h-48 rounded-lg bg-[#121829] animate-pulse" />
                ) : (
                  <pre className="p-4 rounded-lg bg-[#0d1220] border border-[#1f283d] text-xs font-mono text-slate-200 overflow-x-auto max-h-[460px] overflow-y-auto whitespace-pre-wrap leading-relaxed">
                    {internalRunbookMarkdown}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
