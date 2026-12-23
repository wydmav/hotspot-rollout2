import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  LogOut,
  Users,
  BarChart3,
  Webhook,
  Download,
  RefreshCw,
  Search,
  Sun,
  Moon,
  Copy,
  Check,
  FileText,
  ChevronLeft,
  ChevronRight,
  MousePointerClick,
  Eye,
  MapPin,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { TConnectLogo } from '../common/TConnectLogo';
import { copyToClipboard } from '../../utils/clipboard';

interface PartnerAllowedFields {
  fullName: boolean;
  phone: boolean;
  email: boolean;
  location: boolean;
  timestamp: boolean;
  accessMode: boolean;
}

interface PartnerRouterSummary {
  id: string;
  name: string;
  siteName: string;
  district: string;
  status: string;
}

interface PartnerProfileData {
  subdomain: string;
  user: {
    id: string;
    email: string;
    name: string;
    lastLoginAt?: string | null;
  };
  partner: {
    id: string;
    companyName: string;
    campaignName: string;
    allowedRouterIds: string[];
    isAllRouters: boolean;
    assignedRouters: PartnerRouterSummary[];
    allowedAccessModes: 'all' | 'free_only' | 'paid_only';
    allowedFields: PartnerAllowedFields;
    apiAccessMode: 'read_only' | 'read_write';
    adAnalyticsEnabled: boolean;
    rateLimitPerMinute: number;
    webhookConfigured: boolean;
  };
}

interface PartnerAdAnalytics {
  summary: {
    totalCampaigns: number;
    activeCampaigns: number;
    totalImpressions: number;
    totalClicks: number;
    overallCtrPercent: number;
  };
  campaigns: Array<{
    id: string;
    title: string;
    sponsorName: string;
    enabled: boolean;
    targetScope: string;
    impressions: number;
    clicks: number;
    ctrPercent: number;
    lastClickAt: string | null;
    topSites: Array<{ siteName: string; clicks: number; impressions: number }>;
    slides: Array<{
      index: number;
      title: string;
      impressions: number;
      clicks: number;
      ctrPercent: number;
    }>;
  }>;
  dailyBreakdown: Array<{
    date: string;
    impressions: number;
    clicks: number;
  }>;
  recentClicks: Array<{
    id: string;
    adTitle: string;
    sponsorName: string;
    siteName: string;
    routerName: string;
    district: string;
    timestamp: string;
  }>;
}

interface PartnerWebhookLog {
  id: string;
  status: string | number;
  httpStatus?: number;
  scope: string;
  timestamp: string;
  detail: string;
}

const PUBLIC_SUBDOMAIN = 'https://hotspot.tconnect.co.ls';

export const PartnerPortalView: React.FC = () => {
  // Security: Keep Partner Bearer token strictly in React memory (never localStorage/sessionStorage)
  const [partnerToken, setPartnerToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<PartnerProfileData | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');

  // Login Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'leads' | 'ads' | 'api'>('leads');

  // Leads State
  const [leads, setLeads] = useState<Array<Record<string, any>>>([]);
  const [leadsSummary, setLeadsSummary] = useState({ totalLeads: 0, filteredLeads: 0, todayCount: 0 });
  const [leadsPagination, setLeadsPagination] = useState({ page: 1, limit: 25, totalLeads: 0, totalPages: 1 });
  const [leadSearch, setLeadSearch] = useState('');
  const [selectedRouter, setSelectedRouter] = useState('');
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // Ads Analytics State
  const [adAnalytics, setAdAnalytics] = useState<PartnerAdAnalytics | null>(null);
  const [isLoadingAds, setIsLoadingAds] = useState(false);

  // Webhook Logs State
  const [webhookLogs, setWebhookLogs] = useState<PartnerWebhookLog[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isDark = theme === 'dark';

  const authHeaders = useCallback(
    (token: string) => ({
      Authorization: `Bearer ${token}`
    }),
    []
  );

  const handleSignOut = () => {
    setPartnerToken(null);
    setProfile(null);
    setLeads([]);
    setAdAnalytics(null);
    setWebhookLogs([]);
    setPassword('');
    setLoginError(null);
  };

  const fetchProfile = useCallback(
    async (token: string) => {
      const res = await fetch('/api/partner-portal/me', { headers: authHeaders(token) });
      if (res.status === 401) {
        handleSignOut();
        return null;
      }
      const data = await res.json();
      if (data?.success) {
        setProfile(data);
        return data as PartnerProfileData;
      }
      return null;
    },
    [authHeaders]
  );

  const fetchLeads = useCallback(
    async (token: string, page = 1, search = '', router = '') => {
      setIsLoadingLeads(true);
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', '25');
        if (search.trim()) params.set('search', search.trim());
        if (router) params.set('router', router);
        const res = await fetch(`/api/partner-portal/leads?${params.toString()}`, {
          headers: authHeaders(token)
        });
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        const data = await res.json();
        if (data?.success) {
          setLeads(Array.isArray(data.leads) ? data.leads : []);
          setLeadsSummary(data.summary || { totalLeads: 0, filteredLeads: 0, todayCount: 0 });
          setLeadsPagination(data.pagination || { page: 1, limit: 25, totalLeads: 0, totalPages: 1 });
        }
      } finally {
        setIsLoadingLeads(false);
      }
    },
    [authHeaders]
  );

  const fetchAdAnalytics = useCallback(
    async (token: string) => {
      setIsLoadingAds(true);
      try {
        const res = await fetch('/api/partner-portal/ads', { headers: authHeaders(token) });
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        const data = await res.json();
        if (data?.success) {
          setAdAnalytics({
            summary: data.summary,
            campaigns: data.campaigns || [],
            dailyBreakdown: data.dailyBreakdown || [],
            recentClicks: data.recentClicks || []
          });
        } else {
          setAdAnalytics(null);
        }
      } finally {
        setIsLoadingAds(false);
      }
    },
    [authHeaders]
  );

  const fetchWebhookLogs = useCallback(
    async (token: string) => {
      try {
        const res = await fetch('/api/partner-portal/webhook-logs', { headers: authHeaders(token) });
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        const data = await res.json();
        if (data?.success) {
          setWebhookLogs(Array.isArray(data.logs) ? data.logs : []);
        }
      } catch {}
    },
    [authHeaders]
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!email.trim() || !password) {
      setLoginError('Please enter your email address and password.');
      return;
    }
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/partner-portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.token) {
        setLoginError(data?.message || 'Sign-in failed. Please verify your credentials.');
        return;
      }
      const token = String(data.token);
      setPartnerToken(token);
      const loadedProfile = await fetchProfile(token);
      await fetchLeads(token, 1, '', '');
      if (loadedProfile?.partner?.adAnalyticsEnabled !== false) {
        await fetchAdAnalytics(token);
      }
      await fetchWebhookLogs(token);
    } catch {
      setLoginError('Could not reach hotspot.tconnect.co.ls. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  useEffect(() => {
    if (!partnerToken) return;
    const timer = setTimeout(() => {
      fetchLeads(partnerToken, 1, leadSearch, selectedRouter);
    }, 250);
    return () => clearTimeout(timer);
  }, [partnerToken, leadSearch, selectedRouter, fetchLeads]);

  const handleExportCsv = async () => {
    if (!partnerToken) return;
    setIsExportingCsv(true);
    try {
      const params = new URLSearchParams();
      if (leadSearch.trim()) params.set('search', leadSearch.trim());
      if (selectedRouter) params.set('router', selectedRouter);
      const res = await fetch(`/api/partner-portal/leads/export.csv?${params.toString()}`, {
        headers: authHeaders(partnerToken)
      });
      if (!res.ok) return;
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tconnect_partner_leads_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusNotice('Exported leads CSV.');
      setTimeout(() => setStatusNotice(null), 2500);
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleDownloadGuide = async () => {
    try {
      const res = await fetch('/api/v1/partner/docs.md');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/markdown;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'LENDERU_HOTSPOT_INTEGRATION_GUIDE.md';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {}
  };

  const handleCopyText = async (value: string, id: string) => {
    await copyToClipboard(value);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleRefreshAll = async () => {
    if (!partnerToken) return;
    const loaded = await fetchProfile(partnerToken);
    await fetchLeads(partnerToken, leadsPagination.page, leadSearch, selectedRouter);
    if (loaded?.partner?.adAnalyticsEnabled !== false) {
      await fetchAdAnalytics(partnerToken);
    }
    await fetchWebhookLogs(partnerToken);
    setStatusNotice('Refreshed latest hotspot leads and ad metrics.');
    setTimeout(() => setStatusNotice(null), 2200);
  };

  // Sign-In Screen
  if (!partnerToken || !profile) {
    return (
      <div
        className={`min-h-screen flex flex-col justify-between transition-colors ${
          isDark ? 'bg-[#0b0d12] text-slate-100' : 'bg-[#f6f7f9] text-slate-900'
        }`}
      >
        <header
          className={`border-b px-6 py-4 flex items-center justify-between ${
            isDark ? 'border-slate-800/80 bg-[#0e1118]' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3">
            <TConnectLogo withBackground className="w-8 h-8" />
            <div>
              <div className="text-sm font-semibold tracking-tight">T-Connect Partner Portal</div>
              <div className="text-xs font-mono text-slate-500">hotspot.tconnect.co.ls</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className={`p-2 rounded-lg border text-xs transition-colors ${
              isDark
                ? 'border-slate-800 bg-[#141821] text-slate-300 hover:text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div
            className={`w-full max-w-md rounded-xl border p-7 space-y-6 ${
              isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200 shadow-sm'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#f05e17]">
                <Lock className="w-3.5 h-3.5" />
                <span>Read-Only Partner Access</span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight">Sign in to your Partner Workspace</h1>
              <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Access authorized Wi-Fi hotspot leads, CSV exports, and live advertisement impression and click analytics.
              </p>
            </div>

            {loginError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className={`block text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Partner Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="analytics@lenderu.co.ls"
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:border-[#f05e17] ${
                    isDark
                      ? 'bg-[#0b0d12] border-slate-800 text-white placeholder:text-slate-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label className={`block text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:border-[#f05e17] ${
                    isDark
                      ? 'bg-[#0b0d12] border-slate-800 text-white placeholder:text-slate-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-2.5 rounded-lg bg-[#f05e17] hover:bg-[#d9500f] disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                {isLoggingIn ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className={`pt-4 border-t text-xs ${isDark ? 'border-slate-800 text-slate-500' : 'border-slate-100 text-slate-500'}`}>
              Need credentials or API keys? Contact your T-Connect account administrator. Sessions are held in browser memory and expire automatically after 8 hours.
            </div>
          </div>
        </main>

        <footer className="px-6 py-4 text-center text-xs text-slate-500">
          T-Connect Lesotho · Partner Data Gateway (HTTPS)
        </footer>
      </div>
    );
  }

  const { partner, user } = profile;
  const fields = partner.allowedFields;
  const modeDisplayLabel =
    partner.allowedAccessModes === 'free_only'
      ? 'Free Wi-Fi Only'
      : partner.allowedAccessModes === 'paid_only'
      ? 'Paid Pass Only'
      : 'Free + Paid Leads';

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDark ? 'bg-[#0b0d12] text-slate-100' : 'bg-[#f6f7f9] text-slate-900'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-20 border-b px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 ${
          isDark ? 'border-slate-800 bg-[#0e1118]/95 backdrop-blur' : 'border-slate-200 bg-white/95 backdrop-blur'
        }`}
      >
        <div className="flex items-center gap-3">
          <TConnectLogo withBackground className="w-8 h-8" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">{partner.companyName}</span>
              <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>·</span>
              <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {partner.campaignName}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              hotspot.tconnect.co.ls · Read-Only Partner Workspace
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {statusNotice && (
            <span className="text-xs text-emerald-500 font-medium">{statusNotice}</span>
          )}
          <button
            type="button"
            onClick={handleRefreshAll}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              isDark
                ? 'border-slate-800 bg-[#141821] text-slate-200 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className={`p-2 rounded-lg border transition-colors ${
              isDark
                ? 'border-slate-800 bg-[#141821] text-slate-300 hover:text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <div className={`hidden sm:block text-right text-xs pl-2 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className="font-medium leading-tight">{user.name}</div>
            <div className="text-[11px] text-slate-500">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              isDark
                ? 'border-slate-800 bg-[#141821] text-slate-300 hover:text-rose-400'
                : 'border-slate-200 bg-white text-slate-700 hover:text-rose-600'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 space-y-6">
        {/* Clean Section Navigation Tabs */}
        <div className={`flex items-center gap-6 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          {([
            { id: 'leads', label: 'Hotspot Leads', icon: Users },
            { id: 'ads', label: 'Ad Clicks & Views', icon: BarChart3 },
            { id: 'api', label: 'API & Webhooks', icon: Webhook }
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-sm font-medium inline-flex items-center gap-2 border-b-2 transition-colors ${
                  active
                    ? 'border-[#f05e17] text-[#f05e17]'
                    : isDark
                    ? 'border-transparent text-slate-400 hover:text-slate-200'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: LEADS FEED */}
        {activeTab === 'leads' && (
          <div className="space-y-6">
            {/* KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                className={`rounded-xl border p-4 space-y-1 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-xs text-slate-500">Authorized Leads</div>
                <div className="text-2xl font-semibold tabular-nums">{leadsSummary.totalLeads.toLocaleString()}</div>
                <div className="text-xs text-slate-500">Scoped by T-Connect policy</div>
              </div>
              <div
                className={`rounded-xl border p-4 space-y-1 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-xs text-slate-500">Captured Today</div>
                <div className="text-2xl font-semibold tabular-nums text-emerald-500">
                  {leadsSummary.todayCount.toLocaleString()}
                </div>
                <div className="text-xs text-slate-500">UTC calendar day</div>
              </div>
              <div
                className={`rounded-xl border p-4 space-y-1 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-xs text-slate-500">Hotspots Covered</div>
                <div className="text-2xl font-semibold tabular-nums">
                  {partner.assignedRouters.length}
                </div>
                <div className="text-xs text-slate-500">
                  {partner.isAllRouters ? 'All adopted hotspots' : 'Selected sites only'}
                </div>
              </div>
              <div
                className={`rounded-xl border p-4 space-y-1 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-xs text-slate-500">Lead Source Filter</div>
                <div className="text-lg font-semibold pt-1">{modeDisplayLabel}</div>
                <div className="text-xs text-slate-500">Read-only access</div>
              </div>
            </div>

            {/* Filter Toolbar + Table */}
            <div
              className={`rounded-xl border overflow-hidden ${
                isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div
                className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      placeholder="Search name, phone, location..."
                      className={`w-full pl-9 pr-3 py-2 rounded-lg border text-sm focus:outline-none focus:border-[#f05e17] ${
                        isDark
                          ? 'bg-[#0b0d12] border-slate-800 text-white placeholder:text-slate-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>
                  <select
                    value={selectedRouter}
                    onChange={(e) => setSelectedRouter(e.target.value)}
                    className={`px-3 py-2 rounded-lg border text-sm focus:outline-none focus:border-[#f05e17] ${
                      isDark
                        ? 'bg-[#0b0d12] border-slate-800 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    <option value="">All Authorized Hotspots ({partner.assignedRouters.length})</option>
                    {partner.assignedRouters.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.siteName || rt.name} ({rt.district})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={isExportingCsv}
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-lg bg-[#f05e17] hover:bg-[#d9500f] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingCsv ? 'Exporting...' : 'Export CSV'}</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr
                      className={`border-b text-xs font-medium ${
                        isDark
                          ? 'border-slate-800 bg-[#0d1017] text-slate-400'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {fields.fullName && <th className="py-3 px-4">Guest Name</th>}
                      {fields.phone && <th className="py-3 px-4">Phone Number</th>}
                      {fields.email && <th className="py-3 px-4">Email</th>}
                      {fields.location && <th className="py-3 px-4">Hotspot &amp; District</th>}
                      {fields.accessMode && <th className="py-3 px-4">Access Mode</th>}
                      {fields.timestamp && <th className="py-3 px-4">Authenticated At</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                    {isLoadingLeads && leads.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          Loading authorized leads...
                        </td>
                      </tr>
                    ) : leads.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No leads match the current filters yet.
                        </td>
                      </tr>
                    ) : (
                      leads.map((lead, idx) => (
                        <tr
                          key={lead.leadId || idx}
                          className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50/80'}
                        >
                          {fields.fullName && (
                            <td className="py-3 px-4 font-medium">{lead.fullName || '—'}</td>
                          )}
                          {fields.phone && (
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">{lead.phone || '—'}</td>
                          )}
                          {fields.email && (
                            <td className="py-3 px-4 text-slate-500">{lead.email || '—'}</td>
                          )}
                          {fields.location && (
                            <td className="py-3 px-4">
                              <div className="font-medium">{lead.siteName || lead.routerName || '—'}</div>
                              <div className="text-xs text-slate-500">
                                {lead.district || 'Lesotho'}
                                {lead.routerName ? ` · ${lead.routerName}` : ''}
                              </div>
                            </td>
                          )}
                          {fields.accessMode && (
                            <td className="py-3 px-4 text-xs font-medium">
                              <span
                                className={
                                  lead.accessMode === 'Paid Pass'
                                    ? 'text-emerald-500'
                                    : isDark
                                    ? 'text-slate-300'
                                    : 'text-slate-700'
                                }
                              >
                                {lead.accessMode || 'Free Wi-Fi'}
                              </span>
                            </td>
                          )}
                          {fields.timestamp && (
                            <td className="py-3 px-4 text-xs font-mono text-slate-500 tabular-nums">
                              {lead.authenticatedAt
                                ? new Date(lead.authenticatedAt).toLocaleString([], {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : '—'}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div
                className={`px-4 py-3 border-t flex items-center justify-between text-xs ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                }`}
              >
                <span className="tabular-nums">
                  Page {leadsPagination.page} of {leadsPagination.totalPages} ({leadsPagination.totalLeads.toLocaleString()} matching leads)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={leadsPagination.page <= 1}
                    onClick={() => fetchLeads(partnerToken, leadsPagination.page - 1, leadSearch, selectedRouter)}
                    className={`px-2.5 py-1 rounded border disabled:opacity-40 inline-flex items-center gap-1 ${
                      isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={leadsPagination.page >= leadsPagination.totalPages}
                    onClick={() => fetchLeads(partnerToken, leadsPagination.page + 1, leadSearch, selectedRouter)}
                    className={`px-2.5 py-1 rounded border disabled:opacity-40 inline-flex items-center gap-1 ${
                      isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AD IMPRESSIONS & CLICKS */}
        {activeTab === 'ads' && (
          <div className="space-y-6">
            {!partner.adAnalyticsEnabled ? (
              <div
                className={`rounded-xl border p-8 text-center space-y-2 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
                <h2 className="text-base font-semibold">Ad Analytics Currently Disabled</h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Ad impression and click reporting is disabled on your partner policy. Contact the T-Connect team to enable campaign analytics.
                </p>
              </div>
            ) : isLoadingAds && !adAnalytics ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading ad performance metrics...</div>
            ) : !adAnalytics || adAnalytics.campaigns.length === 0 ? (
              <div
                className={`rounded-xl border p-10 text-center space-y-2 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <MousePointerClick className="w-8 h-8 text-[#f05e17] mx-auto" />
                <h2 className="text-base font-semibold">No Active Ad Campaigns Yet</h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  As soon as your sponsored ads go live on T-Connect hotspots, real-time views, clicks, click-through rate (CTR), and top hotspot locations will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {/* Ad KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div
                    className={`rounded-xl border p-4 space-y-1 ${
                      isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Total Ad Views</span>
                      <Eye className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-2xl font-semibold tabular-nums">
                      {adAnalytics.summary.totalImpressions.toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-500">Hotspot portal impressions</div>
                  </div>

                  <div
                    className={`rounded-xl border p-4 space-y-1 ${
                      isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Total Ad Clicks</span>
                      <MousePointerClick className="w-3.5 h-3.5 text-[#f05e17]" />
                    </div>
                    <div className="text-2xl font-semibold tabular-nums text-[#f05e17]">
                      {adAnalytics.summary.totalClicks.toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-500">Verified link clicks</div>
                  </div>

                  <div
                    className={`rounded-xl border p-4 space-y-1 ${
                      isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="text-xs text-slate-500">Click-Through Rate (CTR)</div>
                    <div className="text-2xl font-semibold tabular-nums text-emerald-500">
                      {adAnalytics.summary.overallCtrPercent.toFixed(2)}%
                    </div>
                    <div className="text-xs text-slate-500">Clicks divided by views</div>
                  </div>

                  <div
                    className={`rounded-xl border p-4 space-y-1 ${
                      isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="text-xs text-slate-500">Live Campaigns</div>
                    <div className="text-2xl font-semibold tabular-nums">
                      {adAnalytics.summary.activeCampaigns} / {adAnalytics.summary.totalCampaigns}
                    </div>
                    <div className="text-xs text-slate-500">Currently running on Wi-Fi</div>
                  </div>
                </div>

                {/* 14-Day Trend Chart */}
                <div
                  className={`rounded-xl border p-5 space-y-4 ${
                    isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <h2 className="text-sm font-semibold">14-Day Ad Views &amp; Clicks</h2>
                    <p className="text-xs text-slate-500">Daily impressions and clicks across your assigned hotspot campaigns.</p>
                  </div>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={adAnalytics.dailyBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} vertical={false} />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(d) => String(d).slice(5)}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                            borderRadius: 8,
                            fontSize: 12
                          }}
                        />
                        <Bar dataKey="impressions" name="Views" fill={isDark ? '#38bdf8' : '#0ea5e9'} radius={[4, 4, 0, 0]} />
                        <Bar dataKey="clicks" name="Clicks" fill="#f05e17" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Campaign Breakdown Table */}
                <div
                  className={`rounded-xl border overflow-hidden ${
                    isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className={`px-5 py-3.5 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <h2 className="text-sm font-semibold">Campaign &amp; Creative Breakdown</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr
                          className={`border-b text-xs font-medium ${
                            isDark
                              ? 'border-slate-800 bg-[#0d1017] text-slate-400'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          <th className="py-3 px-4">Campaign / Slide</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Views</th>
                          <th className="py-3 px-4 text-right">Clicks</th>
                          <th className="py-3 px-4 text-right">CTR</th>
                          <th className="py-3 px-4">Top Hotspots</th>
                          <th className="py-3 px-4">Last Click</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                        {adAnalytics.campaigns.map((camp) => (
                          <React.Fragment key={camp.id}>
                            <tr>
                              <td className="py-3 px-4">
                                <div className="font-medium">{camp.title}</div>
                                <div className="text-xs text-slate-500">{camp.sponsorName}</div>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`text-xs font-medium ${
                                    camp.enabled ? 'text-emerald-500' : 'text-slate-400'
                                  }`}
                                >
                                  {camp.enabled ? 'Live' : 'Paused'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {camp.impressions.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#f05e17]">
                                {camp.clicks.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {camp.ctrPercent.toFixed(2)}%
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-500">
                                {camp.topSites.length > 0
                                  ? camp.topSites
                                      .slice(0, 3)
                                      .map((s) => `${s.siteName} (${s.clicks})`)
                                      .join(', ')
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 text-xs font-mono text-slate-500 tabular-nums">
                                {camp.lastClickAt
                                  ? new Date(camp.lastClickAt).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })
                                  : 'No clicks yet'}
                              </td>
                            </tr>
                            {camp.slides.length > 1 &&
                              camp.slides.map((sl) => (
                                <tr
                                  key={`${camp.id}_s_${sl.index}`}
                                  className={isDark ? 'bg-[#0d1017]/60 text-xs' : 'bg-slate-50/60 text-xs'}
                                >
                                  <td className="py-2 pl-8 pr-4 text-slate-500">
                                    Slide {sl.index + 1}: {sl.title}
                                  </td>
                                  <td className="py-2 px-4 text-slate-500">—</td>
                                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500">
                                    {sl.impressions.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-4 text-right font-mono tabular-nums text-[#f05e17]">
                                    {sl.clicks.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500">
                                    {sl.ctrPercent.toFixed(2)}%
                                  </td>
                                  <td colSpan={2} className="py-2 px-4 text-slate-500" />
                                </tr>
                              ))}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recent Clicks Log */}
                {adAnalytics.recentClicks.length > 0 && (
                  <div
                    className={`rounded-xl border overflow-hidden ${
                      isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className={`px-5 py-3.5 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                      <h2 className="text-sm font-semibold">Recent Ad Clicks</h2>
                    </div>
                    <div className="divide-y divide-slate-200/10">
                      {adAnalytics.recentClicks.slice(0, 12).map((click) => (
                        <div
                          key={click.id}
                          className={`px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs border-b last:border-b-0 ${
                            isDark ? 'border-slate-800/70' : 'border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-[#f05e17]" />
                            <span className="font-medium">{click.adTitle}</span>
                            <span className="text-slate-500">at</span>
                            <span>{click.siteName}</span>
                            <span className="text-slate-500">({click.district})</span>
                          </div>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {new Date(click.timestamp).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: API & WEBHOOKS */}
        {activeTab === 'api' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div
                className={`rounded-xl border p-5 space-y-4 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">Read-Only REST API Endpoints</h2>
                    <p className="text-xs text-slate-500">
                      Authenticate using <code className="font-mono">X-API-Key: tc_live_...</code> over HTTPS.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadGuide}
                    className="px-3 py-1.5 rounded-lg bg-[#f05e17] hover:bg-[#d9500f] text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Download Integration Guide (.md)</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      id: 'leads',
                      method: 'GET',
                      path: '/api/v1/partner/leads',
                      desc: 'Paginated hotspot leads (JSON) governed by your Super Admin policy'
                    },
                    {
                      id: 'csv',
                      method: 'GET',
                      path: '/api/v1/partner/leads/export.csv',
                      desc: 'Download RFC 4180 sanitized CSV export of authorized leads'
                    },
                    {
                      id: 'ads',
                      method: 'GET',
                      path: '/api/v1/partner/ads',
                      desc: 'Live Ad Impressions, Clicks, CTR%, per-slide & 14-day breakdown'
                    },
                    {
                      id: 'policies',
                      method: 'GET',
                      path: '/api/v1/partner/policies',
                      desc: 'Inspect authorized hotspots, allowed fields & rate limits'
                    }
                  ].map((ep) => {
                    const fullUrl = `${PUBLIC_SUBDOMAIN}${ep.path}`;
                    return (
                      <div
                        key={ep.id}
                        className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                          isDark ? 'bg-[#0b0d12] border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-mono text-xs">
                            <span className="font-semibold text-emerald-500">{ep.method}</span>
                            <span className="truncate">{fullUrl}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{ep.desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(fullUrl, ep.id)}
                          className={`px-2.5 py-1.5 rounded border text-xs shrink-0 inline-flex items-center gap-1 ${
                            isDark
                              ? 'border-slate-800 hover:bg-slate-800 text-slate-300'
                              : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          {copiedKey === ep.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === ep.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Webhook Deliveries */}
              <div
                className={`rounded-xl border p-5 space-y-3 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Recent Real-Time Webhook Deliveries</h2>
                  <span className="text-xs text-slate-500">
                    {partner.webhookConfigured ? 'Webhook active (HMAC-SHA256)' : 'No webhook configured'}
                  </span>
                </div>
                {webhookLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No webhook deliveries recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {webhookLogs.slice(0, 10).map((log) => (
                      <div
                        key={log.id}
                        className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center justify-between gap-2 ${
                          isDark ? 'bg-[#0b0d12] border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="truncate">
                          <span className="text-slate-500">{log.scope}</span> · {log.detail}
                        </div>
                        <span className="text-slate-500 shrink-0 tabular-nums">
                          {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Active Governance Summary */}
            <div className="lg:col-span-5">
              <div
                className={`rounded-xl border p-5 space-y-4 ${
                  isDark ? 'bg-[#11151e] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <h2 className="text-sm font-semibold">Active Partner Data Policy</h2>
                </div>
                <dl className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-200/10">
                    <dt className="text-slate-500">Access Level</dt>
                    <dd className="font-medium">
                      {partner.apiAccessMode === 'read_only' ? 'Strictly Read-Only' : 'Read + Write'}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-200/10">
                    <dt className="text-slate-500">Hotspot Scope</dt>
                    <dd className="font-medium">
                      {partner.isAllRouters
                        ? `All Adopted Hotspots (${partner.assignedRouters.length})`
                        : `${partner.assignedRouters.length} Selected Hotspot(s)`}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-200/10">
                    <dt className="text-slate-500">Lead Mode Filter</dt>
                    <dd className="font-medium">{modeDisplayLabel}</dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-200/10">
                    <dt className="text-slate-500">Rate Limit</dt>
                    <dd className="font-mono tabular-nums">{partner.rateLimitPerMinute} req / min</dd>
                  </div>
                  <div className="pt-1 space-y-1.5">
                    <dt className="text-slate-500">Authorized Lead Fields</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {[
                        fields.fullName && 'Full Name',
                        fields.phone && 'Phone',
                        fields.email && 'Email',
                        fields.location && 'Hotspot & District',
                        fields.accessMode && 'Access Mode Label',
                        fields.timestamp && 'Timestamp'
                      ]
                        .filter(Boolean)
                        .map((label) => (
                          <span
                            key={String(label)}
                            className={`px-2 py-0.5 rounded border text-[11px] ${
                              isDark
                                ? 'bg-[#0b0d12] border-slate-800 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {label}
                          </span>
                        ))}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
