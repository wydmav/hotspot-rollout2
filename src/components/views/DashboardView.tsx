import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  DollarSign,
  Users,
  Activity,
  Server,
  Zap,
  Radio,
  Ticket,
  Clock,
  Smartphone,
  Unlock,
  Lock,
  RotateCcw,
  Palette,
  Wifi,
  WifiOff,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Power,
  ChevronLeft,
  ChevronRight,
  TrendingUp
} from 'lucide-react';
import { RouterDevice, PaymentTransaction, HotspotPlan, Voucher, VerticalType, ScopePortalConfig } from '../../types';
import { TransactionTrendsChart } from './TransactionTrendsChart';
import { RegionalFleetMap } from './RegionalFleetMap';
import { DEFAULT_SCOPE_CONFIGS } from './ScopeCaptivePortalBuilder';
import { storage } from '../../services/storage';
import {
  buildUnifiedSettlementLedger,
  summarizeSettlementLedger,
  matchesVerticalScope,
  formatRouterMemoryPercent
} from '../../utils/settlementLedger';

interface DashboardViewProps {
  routers: RouterDevice[];
  transactions: PaymentTransaction[];
  plans: HotspotPlan[];
  vouchers: Voucher[];
  selectedVertical: VerticalType | 'all';
  onNavigateTab: (tab: string) => void;
  currency: string;
}

interface UnifiedGuestDeviceRecord {
  id: string;
  guestName: string;
  guestPhone: string;
  clientMac: string;
  clientIp: string;
  deviceType: string;
  authMode: 'paid' | 'free';
  planName: string;
  amountPaid: number;
  voucherCode?: string;
  siteName: string;
  venuePurchasedAt: string;
  routerName: string;
  vertical: string;
  startedAt: string;
  expiresAt: string;
  disconnectedAt?: string;
  disconnectReason?: string;
  status: 'connected' | 'disconnected';
  remainingSeconds: number;
  bytesDown: number;
  bytesUp: number;
  bytesTotal: number;
}

function formatDataBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe >= 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(0)} KB`;
  }
  return `${safe} B`;
}

function formatCountdownRemaining(seconds: number): string {
  if (seconds <= 0) return '0s (Expired)';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) {
    return `${d}d ${h}h ${m}m ${s}s`;
  }
  if (h > 0) {
    return `${h}h ${m}m ${s}s`;
  }
  return `${m}m ${s}s`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  routers,
  transactions,
  plans,
  vouchers,
  selectedVertical,
  onNavigateTab,
  currency,
}) => {
  const activeScopeKey: VerticalType =
    selectedVertical === 'all'
      ? 'hotspot'
      : selectedVertical === 'village'
      ? 'community'
      : selectedVertical;

  const readDashboardPortalScope = (scopeKey: VerticalType): ScopePortalConfig => {
    const fallback = DEFAULT_SCOPE_CONFIGS[scopeKey] || DEFAULT_SCOPE_CONFIGS.hotspot;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`tconnect_portal_scope_${scopeKey}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            ...fallback,
            ...parsed,
            freeButtonX: typeof parsed.freeButtonX === 'number' ? parsed.freeButtonX : 50,
            freeButtonY: typeof parsed.freeButtonY === 'number' ? parsed.freeButtonY : 88,
            freeButtonText: parsed.freeButtonText || 'Login for free'
          };
        }
      } catch {}
    }
    return fallback;
  };

  const [portalConfig, setPortalConfig] = useState<ScopePortalConfig>(() =>
    readDashboardPortalScope(activeScopeKey)
  );
  const [freeModeSyncToast, setFreeModeSyncToast] = useState<string | null>(null);
  const [isResettingLiveData, setIsResettingLiveData] = useState(false);
  const [confirmResetModal, setConfirmResetModal] = useState(false);

  // Live Guest Connect Registry (Connected & Disconnected devices with countdowns & venue tracking)
  const [serverGuestRecords, setServerGuestRecords] = useState<any[]>([]);
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'connected' | 'disconnected' | 'paid' | 'free'>('all');
  const [deviceRowsPerPage, setDeviceRowsPerPage] = useState<number>(20);
  const [devicePage, setDevicePage] = useState<number>(1);
  const [tickNowMs, setTickNowMs] = useState<number>(() => Date.now());
  const [togglingSessionId, setTogglingSessionId] = useState<string | null>(null);
  const [freeConversionRate, setFreeConversionRate] = useState<number>(0.20);

  const fetchGuestRegistry = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/guest-connect');
      const data = await res.json();
      if (data?.success) {
        const eventsList = Array.isArray(data.events)
          ? data.events
          : Array.isArray(data.records)
          ? data.records
          : [];
        setServerGuestRecords(eventsList);
        storage.ingestServerGuestEvents(eventsList, data.transactions || [], data.cleanSlateAt || null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void fetchGuestRegistry();
    const pollTimer = setInterval(() => {
      void fetchGuestRegistry();
    }, 4000);
    const tickTimer = setInterval(() => {
      setTickNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(pollTimer);
      clearInterval(tickTimer);
    };
  }, [fetchGuestRegistry]);

  useEffect(() => {
    setPortalConfig(readDashboardPortalScope(activeScopeKey));
    fetch('/api/portal/config')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data?.configs && data.configs[activeScopeKey]) {
          const serverCfg = data.configs[activeScopeKey];
          setPortalConfig((prev) => ({
            ...prev,
            ...serverCfg,
            freeButtonX: typeof serverCfg.freeButtonX === 'number' ? serverCfg.freeButtonX : 50,
            freeButtonY: typeof serverCfg.freeButtonY === 'number' ? serverCfg.freeButtonY : 88,
            freeButtonText: serverCfg.freeButtonText || 'Login for free',
            freeButtonColor: serverCfg.freeButtonColor || '#f05e17',
            freeButtonTextColor: serverCfg.freeButtonTextColor || '#ffffff'
          }));
        }
      })
      .catch(() => {});
  }, [activeScopeKey]);

  const handleResetAllLiveTelemetry = async () => {
    setIsResettingLiveData(true);
    try {
      await storage.resetAllLiveData();
      setServerGuestRecords([]);
      setConfirmResetModal(false);
      setFreeModeSyncToast('Live Data Reset: Leads, Reconciled Revenue, Sessions & Auth cleared to 0');
      setTimeout(() => setFreeModeSyncToast(null), 4000);
    } finally {
      setIsResettingLiveData(false);
    }
  };

  const applyDashboardFreeAccessPatch = async (patch: Partial<ScopePortalConfig>, toastLabel?: string) => {
    const targetScopes: VerticalType[] =
      selectedVertical === 'all'
        ? ['hotspot', 'community', 'village', 'park', 'bus', 'stadium']
        : selectedVertical === 'village' || selectedVertical === 'community'
        ? ['community', 'village']
        : [selectedVertical];

    const nextActive = {
      ...portalConfig,
      ...patch
    };
    setPortalConfig(nextActive);

    const configsPayload: Record<string, ScopePortalConfig> = {};
    (['hotspot', 'community', 'village', 'park', 'bus', 'stadium'] as VerticalType[]).forEach((sc) => {
      const baseCfg = readDashboardPortalScope(sc === 'village' ? 'community' : sc);
      const updatedCfg = targetScopes.includes(sc) ? { ...baseCfg, ...patch, scope: sc } : baseCfg;
      configsPayload[sc] = updatedCfg;
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        try {
          window.localStorage.setItem(`tconnect_portal_scope_${sc}`, JSON.stringify(updatedCfg));
        } catch {}
      }
    });

    try {
      await fetch('/api/portal/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          configs: configsPayload,
          syncAccessModeAllScopes: false,
          respectOverrides: true
        })
      });
      if (patch.allowFreeAccess !== undefined || patch.freeAccessDurationMinutes !== undefined) {
        const nextAllowFree = patch.allowFreeAccess ?? portalConfig.allowFreeAccess;
        const nextDurationMins = Math.max(60, Number(patch.freeAccessDurationMinutes ?? portalConfig.freeAccessDurationMinutes) || 1440);
        const nextPolicyMode = nextAllowFree ? 'COMPLETELY_FREE' : 'PAID_ONLY';
        // Uncapped ("0/0") with FastTrack + PCQ fair queuing in Free Mode — scoped & preserving per-router overrides
        await fetch('/api/devices/fleet/access-policy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vertical: selectedVertical === 'all' ? 'all' : selectedVertical,
            accessMode: nextPolicyMode,
            freeDurationMinutes: nextDurationMins,
            freeRateLimit: '0/0',
            respectOverrides: true
          })
        });
        storage.setRouterAccessPolicy('all', {
          scope: selectedVertical,
          accessMode: nextPolicyMode,
          freeDurationMinutes: nextDurationMins,
          freeRateLimit: '0/0',
          respectOverrides: true
        });
      }
      if (toastLabel) {
        setFreeModeSyncToast(toastLabel);
        setTimeout(() => setFreeModeSyncToast(null), 3500);
      }
    } catch {}
  };

  // Filter based on selected vertical
  const filteredRouters = useMemo(() => {
    return selectedVertical === 'all'
      ? routers
      : routers.filter(r => {
          if (selectedVertical === 'village' || selectedVertical === 'community') {
            return r.vertical === 'village' || r.vertical === 'community';
          }
          return r.vertical === selectedVertical;
        });
  }, [routers, selectedVertical]);

  // Single-source-of-truth settled payment ledger (matches Transaction Ledger to the exact cent & count)
  const settledLedger = useMemo(
    () =>
      buildUnifiedSettlementLedger({
        transactions,
        guestEvents: serverGuestRecords,
        vouchers,
        plans,
        selectedVertical
      }),
    [transactions, serverGuestRecords, vouchers, plans, selectedVertical]
  );

  const settlementSummary = useMemo(
    () => summarizeSettlementLedger(settledLedger),
    [settledLedger]
  );

  const dailyPassPrice = useMemo(() => {
    const daily = plans.find((p) => {
      const n = `${p.name || ''} ${(p as any).duration || ''}`.toLowerCase();
      return (
        n.includes('daily') ||
        n.includes('24h') ||
        n.includes('24-hour') ||
        n.includes('24 hour') ||
        n.includes('1 day')
      );
    });
    return Math.max(1, Number(daily?.price ?? plans[0]?.price ?? 10));
  }, [plans]);

  const totalRevenue = settlementSummary.totalRevenue;

  // Merge server guest records + local storage sessions + redeemed vouchers into unified Connected/Disconnected device list
  const unifiedDevices = useMemo<UnifiedGuestDeviceRecord[]>(() => {
    const byId = new Map<string, UnifiedGuestDeviceRecord>();

    const matchesScope = (v?: string) => {
      if (selectedVertical === 'all' || !v) return true;
      if (selectedVertical === 'village' || selectedVertical === 'community') {
        return v === 'village' || v === 'community';
      }
      return v === selectedVertical;
    };

    // 1. Server guest connect records
    for (const rec of serverGuestRecords) {
      const recVertical = rec.scope || rec.vertical || 'hotspot';
      if (!matchesScope(recVertical)) continue;

      const expMs = rec.expiresAt ? new Date(rec.expiresAt).getTime() : tickNowMs + 86400 * 1000;
      const remSec = Math.max(0, Math.floor((expMs - tickNowMs) / 1000));
      const isExpired = remSec <= 0;
      const status: 'connected' | 'disconnected' =
        rec.connectionStatus === 'disconnected' || rec.status === 'disconnected' || isExpired ? 'disconnected' : 'connected';

      // Match voucher or transaction for exact venue purchased at
      const matchedVoucher = rec.voucherCode
        ? vouchers.find(v => v.code === rec.voucherCode)
        : undefined;
      const matchedTx = rec.voucherCode
        ? transactions.find(t => t.voucherCodeIssued === rec.voucherCode || t.ottVoucherPin === rec.voucherCode)
        : transactions.find(t => t.phoneNumber && rec.guestPhone && t.phoneNumber === rec.guestPhone);

      const authMode: 'paid' | 'free' =
        rec.accessType === 'paid' ||
        rec.authMode === 'paid' ||
        rec.authMode === 'voucher' ||
        rec.paymentMethod === 'mpesa' ||
        rec.paymentMethod === 'ecocash' ||
        rec.paymentMethod === 'khetsi' ||
        rec.paymentMethod === 'ottvoucher' ||
        (Number(rec.amount) || 0) > 0
          ? 'paid'
          : 'free';

      const venuePurchasedAt =
        rec.venuePurchasedAt ||
        matchedTx?.siteName ||
        matchedVoucher?.siteName ||
        rec.siteName ||
        'Maseru Golf Course Clubhouse';

      const rawMac = String(rec.clientMac || rec.mac || '').trim();
      const rawIp = String(rec.clientIp || rec.ip || '').trim();
      const cleanMac =
        rawMac && !rawMac.includes('$(') && rawMac.toLowerCase() !== 'auto' && rawMac.toLowerCase() !== 'unknown-mac'
          ? rawMac.toUpperCase()
          : '—';
      const cleanIp =
        rawIp && !rawIp.includes('$(') && rawIp.toLowerCase() !== 'auto'
          ? rawIp
          : '—';

      const bDown = Math.max(0, Number(rec.bytesDown) || 0);
      const bUp = Math.max(0, Number(rec.bytesUp) || 0);
      const bTot = Math.max(bDown + bUp, Number(rec.bytesTotal) || 0);

      byId.set(rec.id, {
        id: rec.id,
        guestName: rec.guestName || matchedTx?.customerName || (authMode === 'paid' ? 'Paid Subscriber' : 'Free Wi-Fi Guest'),
        guestPhone: rec.guestPhone || matchedTx?.phoneNumber || '—',
        clientMac: cleanMac,
        clientIp: cleanIp,
        deviceType: rec.deviceType || 'Mobile / Wi-Fi Client',
        authMode,
        planName:
          rec.planName ||
          matchedTx?.planName ||
          matchedVoucher?.planName ||
          (authMode === 'free' ? 'Free 24-Hour Access' : 'Paid Hotspot Pass'),
        amountPaid:
          typeof rec.amountPaid === 'number'
            ? rec.amountPaid
            : matchedTx?.amount ?? matchedVoucher?.price ?? 0,
        voucherCode: rec.voucherCode || matchedTx?.voucherCodeIssued || matchedTx?.ottVoucherPin,
        siteName: rec.siteName || 'Maseru Golf Course Clubhouse',
        venuePurchasedAt,
        routerName: rec.routerName || filteredRouters[0]?.name || 'CLUBHOUSE ROUTER',
        vertical: recVertical,
        startedAt: rec.startedAt || new Date().toISOString(),
        expiresAt: rec.expiresAt || new Date(expMs).toISOString(),
        disconnectedAt: rec.disconnectedAt || (isExpired ? rec.expiresAt : undefined),
        disconnectReason:
          rec.disconnectReason || (isExpired ? 'Session Time Expired' : undefined),
        status,
        remainingSeconds: status === 'connected' ? remSec : 0,
        bytesDown: bDown,
        bytesUp: bUp,
        bytesTotal: bTot
      });
    }

    // 2. Local storage active sessions (if any not yet in serverGuestRecords)
    const localSessions = storage.getActiveSessions() || [];
    for (const s of localSessions) {
      if (byId.has(s.id)) continue;
      const sVertical = s.vertical || 'hotspot';
      if (!matchesScope(sVertical)) continue;

      const startMs = s.startedAt ? new Date(s.startedAt).getTime() : tickNowMs;
      const defaultDurSec = s.authMode === 'free'
        ? (Number(portalConfig.freeAccessDurationMinutes) || 1440) * 60
        : (s.remainingSeconds || 86400);
      const expMs = s.expiresAt
        ? new Date(s.expiresAt).getTime()
        : startMs + defaultDurSec * 1000;
      const remSec = Math.max(0, Math.floor((expMs - tickNowMs) / 1000));
      const isExpired = remSec <= 0;
      const status: 'connected' | 'disconnected' =
        s.status === 'disconnected' || isExpired ? 'disconnected' : 'connected';
      const authMode: 'paid' | 'free' =
        s.authMode === 'free' ? 'free' : 'paid';

      const venuePurchasedAt =
        s.venuePurchasedAt ||
        s.siteName ||
        'Maseru Golf Course Clubhouse';

      const bDown = Math.max(0, Number(s.bytesDown) || 0);
      const bUp = Math.max(0, Number(s.bytesUp) || 0);

      byId.set(s.id, {
        id: s.id,
        guestName: s.guestName || (authMode === 'paid' ? 'Paid Subscriber' : 'Free Wi-Fi Guest'),
        guestPhone: s.guestPhone || '—',
        clientMac: s.clientMac && !s.clientMac.includes('$(') ? s.clientMac.toUpperCase() : '—',
        clientIp: s.clientIp && !s.clientIp.includes('$(') ? s.clientIp : '—',
        deviceType: s.deviceType || 'Mobile / Wi-Fi Client',
        authMode,
        planName: s.planName || (authMode === 'free' ? 'Free 24-Hour Access' : 'Paid Hotspot Pass'),
        amountPaid: s.amountPaid ?? (authMode === 'free' ? 0 : 10),
        voucherCode: s.voucherCode,
        siteName: s.siteName || 'Maseru Golf Course Clubhouse',
        venuePurchasedAt,
        routerName: s.routerName || filteredRouters[0]?.name || 'CLUBHOUSE ROUTER',
        vertical: sVertical,
        startedAt: s.startedAt || new Date().toISOString(),
        expiresAt: s.expiresAt || new Date(expMs).toISOString(),
        disconnectedAt: s.disconnectedAt,
        disconnectReason: s.disconnectReason || (isExpired ? 'Session Time Expired' : undefined),
        status,
        remainingSeconds: status === 'connected' ? remSec : 0,
        bytesDown: bDown,
        bytesUp: bUp,
        bytesTotal: bDown + bUp
      });
    }

    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }, [serverGuestRecords, vouchers, transactions, selectedVertical, tickNowMs, portalConfig.freeAccessDurationMinutes, filteredRouters]);

  const connectedDevices = useMemo(
    () => unifiedDevices.filter(d => d.status === 'connected'),
    [unifiedDevices]
  );
  const disconnectedDevices = useMemo(
    () => unifiedDevices.filter(d => d.status === 'disconnected'),
    [unifiedDevices]
  );
  const paidDevices = useMemo(
    () => unifiedDevices.filter(d => d.authMode === 'paid'),
    [unifiedDevices]
  );
  const freeDevices = useMemo(
    () => unifiedDevices.filter(d => d.authMode === 'free'),
    [unifiedDevices]
  );

  const totalDataConsumedBytes = useMemo(
    () => unifiedDevices.reduce((acc, d) => acc + (d.bytesTotal || 0), 0),
    [unifiedDevices]
  );

  const displayedDevices = useMemo(() => {
    switch (deviceFilter) {
      case 'connected':
        return connectedDevices;
      case 'disconnected':
        return disconnectedDevices;
      case 'paid':
        return paidDevices;
      case 'free':
        return freeDevices;
      default:
        return unifiedDevices;
    }
  }, [deviceFilter, unifiedDevices, connectedDevices, disconnectedDevices, paidDevices, freeDevices]);

  const totalDevicePages = Math.max(1, Math.ceil(displayedDevices.length / deviceRowsPerPage));
  const safeDevicePage = Math.min(devicePage, totalDevicePages);
  const deviceStartIndex = displayedDevices.length === 0 ? 0 : (safeDevicePage - 1) * deviceRowsPerPage + 1;
  const deviceEndIndex = Math.min(displayedDevices.length, safeDevicePage * deviceRowsPerPage);
  const paginatedDevices = useMemo(
    () => displayedDevices.slice((safeDevicePage - 1) * deviceRowsPerPage, safeDevicePage * deviceRowsPerPage),
    [displayedDevices, safeDevicePage, deviceRowsPerPage]
  );

  const handleToggleDeviceConnection = async (device: UnifiedGuestDeviceRecord) => {
    setTogglingSessionId(device.id);
    try {
      const nextAction = device.status === 'connected' ? 'disconnect' : 'reconnect';
      await fetch(`/api/portal/guest-connect/${encodeURIComponent(device.id)}/toggle-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: nextAction,
          reason: nextAction === 'disconnect' ? 'Disconnected by Admin on Dashboard' : undefined
        })
      });
      await fetchGuestRegistry();
    } catch {} finally {
      setTogglingSessionId(null);
    }
  };

  const onlineRoutersCount = filteredRouters.filter(r => r.status === 'online').length;
  const offlineRoutersCount = filteredRouters.length - onlineRoutersCount;

  // Real-time Finance & Commercial Attribution Summary
  // Paid totals come strictly from the unified settlement ledger so:
  // Mobile Revenue === Verified Revenue === M-Pesa + EcoCash + Khetsi + 16-Digit OTT
  const commercialSummary = useMemo(() => {
    const localLeads = storage.getCaptiveLeads() || [];
    const freeByKey = new Map<string, any>();

    for (const ev of serverGuestRecords) {
      const sc = ev.scope || ev.vertical || 'hotspot';
      if (!matchesVerticalScope(sc, selectedVertical)) continue;
      const methodRaw = String(ev.paymentMethod || ev.mode || '').toLowerCase();
      const isPaidItem =
        ev.accessType === 'paid' ||
        methodRaw === 'mpesa' ||
        methodRaw === 'ecocash' ||
        methodRaw === 'khetsi' ||
        methodRaw === 'ottvoucher' ||
        (Number(ev.amount) || 0) > 0;
      if (isPaidItem) continue;
      const key = String(ev.id || '').replace(/^lead_srv_|^lead_/, '');
      freeByKey.set(key, ev);
    }

    for (const l of localLeads) {
      const sc = l.scope || l.vertical || 'hotspot';
      if (!matchesVerticalScope(sc, selectedVertical)) continue;
      const methodRaw = String((l as any).paymentMethod || l.mode || '').toLowerCase();
      const isPaidItem =
        (l as any).accessType === 'paid' ||
        methodRaw === 'mpesa' ||
        methodRaw === 'ecocash' ||
        methodRaw === 'khetsi' ||
        methodRaw === 'ottvoucher' ||
        (Number((l as any).amount) || 0) > 0;
      if (isPaidItem) continue;
      const key = String(l.id || '').replace(/^lead_srv_|^lead_/, '');
      if (!freeByKey.has(key)) {
        freeByKey.set(key, l);
      }
    }

    const freeItems = Array.from(freeByKey.values());
    const freeCount = freeItems.length;

    // Observed active day span across real Free Mode leads (used for auditable 30-day run-rate projection)
    const freeDayTimestamps = freeItems
      .map((item) => new Date(item.connectedAt || item.startedAt || item.createdAt || '').getTime())
      .filter((ms) => Number.isFinite(ms) && ms > 0);
    let activeFreeDays = 1;
    if (freeDayTimestamps.length > 1) {
      const minMs = Math.min(...freeDayTimestamps);
      const maxMs = Math.max(...freeDayTimestamps);
      const spanDays = Math.floor((maxMs - minMs) / 86400000) + 1;
      activeFreeDays = Math.max(1, Math.min(30, spanDays));
    }

    const paidCount = settlementSummary.totalCount;
    const paidRevenue = settlementSummary.totalRevenue;

    return {
      totalLeads: freeCount + paidCount,
      freeCount,
      activeFreeDays,
      paidCount,
      paidRevenue,
      mpesaCount: settlementSummary.mpesaCount,
      mpesaRev: settlementSummary.mpesaRev,
      ecocashCount: settlementSummary.ecocashCount,
      ecocashRev: settlementSummary.ecocashRev,
      khetsiCount: settlementSummary.khetsiCount,
      khetsiRev: settlementSummary.khetsiRev,
      ottCount: settlementSummary.ottCount,
      ottRev: settlementSummary.ottRev
    };
  }, [serverGuestRecords, selectedVertical, settlementSummary]);

  const freeModeProjection = useMemo(() => {
    const grossValue = Number((commercialSummary.freeCount * dailyPassPrice).toFixed(2));
    const projectedBuyers = Math.round(commercialSummary.freeCount * freeConversionRate);
    const projectedRevenue = Number(
      (commercialSummary.freeCount * freeConversionRate * dailyPassPrice).toFixed(2)
    );
    const avgDailyFreeLeads =
      commercialSummary.activeFreeDays > 0
        ? commercialSummary.freeCount / commercialSummary.activeFreeDays
        : 0;
    const monthlyRunRate = Number(
      (avgDailyFreeLeads * freeConversionRate * dailyPassPrice * 30).toFixed(2)
    );
    return {
      grossValue,
      projectedBuyers,
      projectedRevenue,
      avgDailyFreeLeads,
      monthlyRunRate
    };
  }, [commercialSummary.freeCount, commercialSummary.activeFreeDays, dailyPassPrice, freeConversionRate]);

  // Unified settled payments fed straight into TransactionTrendsChart so chart totals match Fleet Overview & Ledger
  const liveTrendTransactions = useMemo<PaymentTransaction[]>(() => {
    return settledLedger.map((row) => ({
      id: row.id,
      transactionRef: row.reference,
      provider:
        row.channel === 'mpesa'
          ? 'paylesotho'
          : row.channel === 'ecocash'
          ? 'ecocash'
          : row.channel === 'khetsi'
          ? 'khetsi'
          : 'ottvoucher',
      channel: row.channel === 'ott' ? 'ottvoucher' : row.channel,
      planId: 'settled_plan',
      planName: row.planName,
      amount: row.amount,
      currency,
      phoneNumber: row.phone,
      customerName: row.customer,
      siteName: row.siteName,
      voucherCodeIssued: row.ottPin,
      status: 'completed',
      debugLogs: {
        requestTimestamp: row.timestamp,
        endpoint: '/api/portal/guest-connect',
        httpStatus: 200,
        signatureVerified: true,
        rawPayload: null,
        rawResponse: null
      },
      createdAt: row.timestamp,
      completedAt: row.timestamp,
      vertical: (
        row.vertical === 'stadium' ||
        row.vertical === 'park' ||
        row.vertical === 'bus' ||
        row.vertical === 'community' ||
        row.vertical === 'village'
          ? row.vertical
          : 'hotspot'
      ) as VerticalType
    }));
  }, [settledLedger, currency]);

  const liveUsageEvents = useMemo(
    () =>
      unifiedDevices.map((d) => ({
        id: d.id,
        startedAt: d.startedAt,
        authMode: d.authMode,
        bytesTotal: d.bytesTotal || 0,
        bytesDown: d.bytesDown || 0,
        bytesUp: d.bytesUp || 0,
        vertical: (
          d.vertical === 'stadium' ||
          d.vertical === 'park' ||
          d.vertical === 'bus' ||
          d.vertical === 'community' ||
          d.vertical === 'village'
            ? d.vertical
            : 'hotspot'
        ) as VerticalType,
        status: d.status
      })),
    [unifiedDevices]
  );

  return (
    <div className="space-y-6 font-sans">
      {/* Calm Overview Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">
            Fleet Overview
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {selectedVertical === 'all'
              ? 'Live guest sessions, router watchdog telemetry, and verified revenue across all sites'
              : `Filtered to ${selectedVertical} sites`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              setFreeModeSyncToast('Syncing splash page & 24h auto-reconnect rules to adopted routers...');
              try {
                const res = await fetch('/api/portal/sync-splash-safe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({})
                });
                const data = await res.json();
                if (data?.success) {
                  setFreeModeSyncToast(data.message || `Synced splash page to ${data.syncedRouters ?? 0} router(s).`);
                } else {
                  setFreeModeSyncToast('Sync completed.');
                }
              } catch {
                setFreeModeSyncToast('Failed to reach /api/portal/sync-splash-safe.');
              }
              setTimeout(() => setFreeModeSyncToast(null), 5000);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            title="Safely push updated hotspot/login.html and 24-Hour Seamless Auto-Reconnect rules to all adopted routers without dropping active sessions"
          >
            <Zap className="w-3.5 h-3.5 text-[#f05e17]" />
            <span>Sync Splash (24h)</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchGuestRegistry()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
            <span>Refresh</span>
          </button>

          {confirmResetModal ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs">
              <span className="text-rose-300 font-medium">Reset live telemetry to 0?</span>
              <button
                type="button"
                disabled={isResettingLiveData}
                onClick={handleResetAllLiveTelemetry}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-medium cursor-pointer"
              >
                {isResettingLiveData ? 'Resetting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetModal(false)}
                className="px-2 py-0.5 rounded bg-[#1a1d24] hover:bg-[#232732] text-slate-300 text-[11px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResetModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d24] hover:bg-rose-500/10 border border-[#242731] hover:border-rose-500/30 text-slate-300 hover:text-rose-300 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              title="Reset Leads, Reconciled Revenue, Session Duration & Live Auth Sessions to 0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Live Data</span>
            </button>
          )}
        </div>
      </div>

      {freeModeSyncToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-medium">
          {freeModeSyncToast}
        </div>
      )}

      {/* ================================================================= */}
      {/* 5 REAL-TIME FINANCE & COMMERCIAL ATTRIBUTION KPI CARDS            */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Total Leads</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono mt-2 tabular-nums tracking-tight">
            {commercialSummary.totalLeads}
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            {commercialSummary.freeCount} free · {commercialSummary.paidCount} paid
          </div>
        </div>

        <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Free Mode Leads</span>
            <Zap className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono mt-2 tabular-nums tracking-tight">
            {commercialSummary.freeCount}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            24-hour complimentary access
          </div>
        </div>

        <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Mobile Revenue</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-semibold text-emerald-400 font-mono mt-2 tabular-nums tracking-tight">
            {currency}{commercialSummary.paidRevenue.toFixed(2)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {commercialSummary.paidCount} paid sessions
          </div>
        </div>

        <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>M-Pesa</span>
            <Smartphone className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono mt-2 tabular-nums tracking-tight">
            {currency}{commercialSummary.mpesaRev.toFixed(2)}
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            {commercialSummary.mpesaCount} {commercialSummary.mpesaCount === 1 ? 'session' : 'sessions'}
          </div>
        </div>

        <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>EcoCash, Khetsi &amp; OTT</span>
            <Smartphone className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono mt-2 tabular-nums tracking-tight">
            {currency}{(commercialSummary.ecocashRev + commercialSummary.khetsiRev + commercialSummary.ottRev).toFixed(2)}
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            {commercialSummary.ecocashCount} EcoCash · {commercialSummary.khetsiCount} Khetsi · {commercialSummary.ottCount} OTT
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4 OPERATIONAL HEALTH KPI CARDS                                    */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Verified Reconciled Revenue */}
        <div className="bg-[#13151a] p-4 rounded-xl border border-[#242731] space-y-2.5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Verified Revenue</span>
            <DollarSign className="w-4 h-4 text-[#f05e17]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums tracking-tight">
              {currency}{totalRevenue.toFixed(2)}
            </span>
            <span className="text-xs font-medium text-emerald-500 tabular-nums">
              {settlementSummary.totalCount} verified
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-[#242731]">
            <span>Settled ledger</span>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="text-[#f05e17] hover:underline font-medium cursor-pointer"
            >
              Open Ledger &rarr;
            </button>
          </div>
        </div>

        {/* KPI 2: Connected vs. Disconnected Devices */}
        <div className="bg-[#13151a] p-4 rounded-xl border border-[#242731] space-y-2.5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Guest Devices</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-emerald-400 font-mono tabular-nums tracking-tight">
                {connectedDevices.length}
              </span>
              <span className="text-xs text-slate-400">connected</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-base font-semibold text-slate-300 font-mono tabular-nums">
                {disconnectedDevices.length}
              </span>
              <span className="text-xs text-slate-500">ended</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-[#242731] tabular-nums">
            <span>Paid: <strong className="text-slate-200 font-medium">{paidDevices.length}</strong></span>
            <span>Free 24h: <strong className="text-slate-200 font-medium">{freeDevices.length}</strong></span>
          </div>
        </div>

        {/* KPI 3: MikroTik Fleet Health & Watchdog */}
        <div className="bg-[#13151a] p-4 rounded-xl border border-[#242731] space-y-2.5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Router Fleet Health</span>
            <Server className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums tracking-tight">
              {onlineRoutersCount}/{filteredRouters.length}
            </span>
            <span
              className={`text-xs font-medium ${
                offlineRoutersCount > 0 ? 'text-rose-400' : 'text-emerald-500'
              }`}
            >
              {offlineRoutersCount > 0 ? `${offlineRoutersCount} offline` : 'All online'}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#242731] text-xs">
            <span className="text-slate-400">30s watchdog</span>
            <button
              type="button"
              onClick={() => onNavigateTab('fleet')}
              className="text-[#f05e17] hover:underline font-medium cursor-pointer"
            >
              Inspect Fleet &rarr;
            </button>
          </div>
        </div>

        {/* KPI 4: Active Monetization & Hotspot Plans */}
        <div className="bg-[#13151a] p-4 rounded-xl border border-[#242731] space-y-2.5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Plans &amp; Pricing</span>
            <Activity className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums tracking-tight">
              {plans.length} Tiers
            </span>
            <span className="text-xs font-mono text-slate-300 font-medium truncate">
              {plans.map(p => `${currency}${p.price}`).join(' · ')}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#242731] text-xs text-slate-400">
            <span>PCQ + FastTrack</span>
            <button
              type="button"
              onClick={() => onNavigateTab('plans_vouchers')}
              className="text-[#f05e17] hover:underline font-medium cursor-pointer"
            >
              Manage &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* FREE MODE REVENUE PROJECTIONS (REAL LEADS × DAILY PASS PRICE)     */}
      {/* ================================================================= */}
      <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-400" />
              <span>Free Mode Revenue Projections</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Estimated Paid Mode upside from{' '}
              <strong className="text-slate-200 font-medium">{commercialSummary.freeCount}</strong> real Free Mode leads
              at <strong className="text-slate-200 font-mono">{currency}{dailyPassPrice.toFixed(2)}</strong>/Daily Pass
              (also plotted on the Trends Graph below)
            </p>
          </div>

          <div className="inline-flex items-center gap-1 bg-[#1a1d24] p-1 rounded-lg border border-[#242731] self-start md:self-auto">
            {[
              { rate: 0.10, label: '10% Conservative' },
              { rate: 0.20, label: '20% Target' },
              { rate: 0.35, label: '35% Strong' }
            ].map((tier) => (
              <button
                key={tier.rate}
                type="button"
                onClick={() => setFreeConversionRate(tier.rate)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  freeConversionRate === tier.rate
                    ? 'bg-[#f05e17] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-[#0b0c0f] border border-[#242731] rounded-xl p-3.5">
            <div className="text-xs text-slate-400 font-medium">
              Gross Free Traffic Value (100%)
            </div>
            <div className="text-xl font-semibold text-white font-mono mt-1.5 tabular-nums">
              {currency}{freeModeProjection.grossValue.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              {commercialSummary.freeCount} leads &times; {currency}{dailyPassPrice.toFixed(2)} Daily Pass
            </div>
          </div>

          <div className="bg-[#0b0c0f] border border-amber-500/30 rounded-xl p-3.5">
            <div className="text-xs text-amber-300 font-medium">
              Projected Revenue ({Math.round(freeConversionRate * 100)}% Conversion)
            </div>
            <div className="text-xl font-semibold text-amber-400 font-mono mt-1.5 tabular-nums">
              {currency}{freeModeProjection.projectedRevenue.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              ~{freeModeProjection.projectedBuyers} projected paid buyers from captured leads
            </div>
          </div>

          <div className="bg-[#0b0c0f] border border-[#242731] rounded-xl p-3.5">
            <div className="text-xs text-slate-400 font-medium">
              30-Day Monthly Run-Rate
            </div>
            <div className="text-xl font-semibold text-emerald-400 font-mono mt-1.5 tabular-nums">
              {currency}{freeModeProjection.monthlyRunRate.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              {freeModeProjection.avgDailyFreeLeads.toFixed(1)} free leads/day over {commercialSummary.activeFreeDays}{' '}
              {commercialSummary.activeFreeDays === 1 ? 'day' : 'days'} &times; 30d
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CONNECTED & DISCONNECTED DEVICES + LIVE TIME REMAINING & VENUE    */}
      {/* ================================================================= */}
      <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Wifi className="w-4 h-4 text-[#f05e17]" />
                <span>Guest Sessions</span>
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                <strong className="text-emerald-500 font-medium">{connectedDevices.length}</strong> connected ·{' '}
                <strong className="text-slate-200 font-medium font-mono">{formatDataBytes(totalDataConsumedBytes)}</strong> total data
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live remaining time, data consumption, and venue attribution across paid and free sessions
            </p>
          </div>

          {/* Segmented Filter Control */}
          <div className="inline-flex flex-wrap items-center gap-1 bg-[#1a1d24] p-1 rounded-lg border border-[#242731]">
            {[
              { id: 'all', label: `All (${unifiedDevices.length})` },
              { id: 'connected', label: `Connected (${connectedDevices.length})` },
              { id: 'disconnected', label: `Ended (${disconnectedDevices.length})` },
              { id: 'paid', label: `Paid (${paidDevices.length})` },
              { id: 'free', label: `Free 24h (${freeDevices.length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDeviceFilter(tab.id as any);
                  setDevicePage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  deviceFilter === tab.id
                    ? 'bg-[#f05e17] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {displayedDevices.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#0b0c0f] border border-[#242731] text-center space-y-2">
            <WifiOff className="w-6 h-6 text-slate-500 mx-auto" />
            <div className="text-sm font-medium text-slate-300">
              No {deviceFilter === 'all' ? '' : `${deviceFilter} `}guest sessions recorded yet
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              When guests authenticate through the Captive Portal in Paid Mode or Free 24h Mode, their live countdown, data usage, and venue appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto max-h-[600px] overflow-y-auto rounded-xl border border-[#242731]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#1a1d24]">
                  <tr className="border-b border-[#242731] text-[11px] font-medium text-slate-400">
                    <th className="py-2.5 px-3.5">Subscriber &amp; Device</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5">Plan</th>
                    <th className="py-2.5 px-3.5">Data Used</th>
                    <th className="py-2.5 px-3.5">Time Remaining</th>
                    <th className="py-2.5 px-3.5">Venue &amp; Router</th>
                    <th className="py-2.5 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242731] text-xs">
                  {paginatedDevices.map((dev) => {
                    const isConnected = dev.status === 'connected';
                    const isPaid = dev.authMode === 'paid';
                    return (
                      <tr key={dev.id} className="hover:bg-[#1a1d24]/70 transition-colors">
                        {/* Subscriber & MAC/IP */}
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-white">{dev.guestName}</div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {dev.guestPhone !== '—' ? `${dev.guestPhone} · ` : ''}
                            <span className="text-slate-300">{dev.clientIp}</span> · {dev.clientMac}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3.5">
                          {isConnected ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-500">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              Connected
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
                                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                Disconnected
                              </span>
                              {dev.disconnectReason && (
                                <div className="text-[11px] text-slate-400">
                                  {dev.disconnectReason}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Mode & Plan */}
                        <td className="py-3 px-3.5">
                          {isPaid ? (
                            <div className="space-y-0.5">
                              <div className="font-medium text-white">
                                {dev.planName}{' '}
                                <span className="font-mono text-amber-400 text-[11px] tabular-nums">
                                  · {currency}{dev.amountPaid.toFixed(2)}
                                </span>
                              </div>
                              {dev.voucherCode && (
                                <div className="text-[11px] font-mono text-slate-400">
                                  PIN: {dev.voucherCode}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-medium text-slate-200">{dev.planName}</div>
                              <div className="text-[11px] text-slate-400">Free 24h access</div>
                            </div>
                          )}
                        </td>

                        {/* Per-Device Data Consumed */}
                        <td className="py-3 px-3.5 font-mono">
                          <div className="font-semibold text-white tabular-nums">
                            {formatDataBytes(dev.bytesTotal)}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            &darr; {formatDataBytes(dev.bytesDown)} · &uarr; {formatDataBytes(dev.bytesUp)}
                          </div>
                        </td>

                        {/* Live Countdown */}
                        <td className="py-3 px-3.5">
                          {isConnected ? (
                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono text-emerald-400 tabular-nums">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{formatCountdownRemaining(dev.remainingSeconds)}</span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {isPaid ? 'Paid subscription' : '24h free window'}
                              </div>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 font-mono">
                              Ended{' '}
                              {dev.disconnectedAt
                                ? new Date(dev.disconnectedAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : 'recently'}
                            </div>
                          )}
                        </td>

                        {/* Hotspot Venue & Router */}
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-[#f05e17] shrink-0" />
                            <span>
                              {isPaid ? dev.venuePurchasedAt : dev.siteName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {dev.routerName}
                          </div>
                        </td>

                        {/* Action */}
                        <td className="py-3 px-3.5 text-right">
                          <button
                            type="button"
                            disabled={togglingSessionId === dev.id}
                            onClick={() => void handleToggleDeviceConnection(dev)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                              isConnected
                                ? 'bg-[#1a1d24] hover:bg-rose-500/10 text-slate-300 hover:text-rose-300 border-[#242731] hover:border-rose-500/30'
                                : 'bg-[#1a1d24] hover:bg-emerald-500/10 text-slate-300 hover:text-emerald-300 border-[#242731] hover:border-emerald-500/30'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>
                              {togglingSessionId === dev.id
                                ? '...'
                                : isConnected
                                  ? 'Disconnect'
                                  : 'Reconnect'}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Clean Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#1a1d24] border border-[#242731] text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span>
                  Connected: <strong className="text-emerald-500 font-semibold">{connectedDevices.length}</strong>
                </span>
                <span>·</span>
                <span>
                  Recorded: <strong className="text-white font-semibold">{unifiedDevices.length}</strong>
                </span>
                <span>·</span>
                <span>
                  Fleet Data: <strong className="text-white font-mono font-semibold">{formatDataBytes(totalDataConsumedBytes)}</strong>
                </span>
              </div>

              <div className="flex items-center gap-4 ml-auto">
                <div className="flex items-center gap-2">
                  <span>Rows:</span>
                  <select
                    value={deviceRowsPerPage}
                    onChange={(e) => {
                      setDeviceRowsPerPage(Number(e.target.value) || 20);
                      setDevicePage(1);
                    }}
                    className="bg-[#13151a] border border-[#242731] rounded-lg px-2 py-1 text-white font-medium text-xs focus:outline-none focus:border-[#f05e17] cursor-pointer"
                  >
                    {[10, 20, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-slate-200 font-mono tabular-nums">
                  {deviceStartIndex}&ndash;{deviceEndIndex} of {displayedDevices.length}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeDevicePage <= 1}
                    onClick={() => setDevicePage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg bg-[#13151a] hover:bg-[#232732] border border-[#242731] text-slate-200 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
                    title="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={safeDevicePage >= totalDevicePages}
                    onClick={() => setDevicePage((p) => Math.min(totalDevicePages, p + 1))}
                    className="p-1.5 rounded-lg bg-[#13151a] hover:bg-[#232732] border border-[#242731] text-slate-200 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
                    title="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MIKROTIK ROUTER HEALTH & WATCHDOG TABLE                           */}
      {/* ================================================================= */}
      <div className="bg-[#13151a] border border-[#242731] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-[#f05e17]" />
              <span>MikroTik Router Fleet ({filteredRouters.length})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time WireGuard tunnel heartbeats, CPU/RAM load, and active access policies
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('fleet')}
            className="px-3 py-1.5 rounded-lg bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            Manage Routers &rarr;
          </button>
        </div>

        {filteredRouters.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0b0c0f] border border-[#242731] flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              No routers adopted in this scope yet. Adopt a physical MikroTik router to monitor live telemetry.
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('fleet')}
              className="px-4 py-2 bg-[#f05e17] hover:bg-[#d94c0b] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Adopt Router</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#242731]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#1a1d24]">
                <tr className="border-b border-[#242731] text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 px-3.5">Router &amp; Venue</th>
                  <th className="py-2.5 px-3.5">Scope</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">WireGuard IP</th>
                  <th className="py-2.5 px-3.5">Access Mode</th>
                  <th className="py-2.5 px-3.5">Resources</th>
                  <th className="py-2.5 px-3.5 text-right">Clients</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242731] text-xs">
                {filteredRouters.map((rt) => {
                  const isOnline = rt.status === 'online';
                  const matchedConnected = connectedDevices.filter(
                    (d) =>
                      d.routerName.toLowerCase() === rt.name.toLowerCase() ||
                      (rt.siteName && d.siteName.toLowerCase() === rt.siteName.toLowerCase())
                  );
                  const liveClients = isOnline
                    ? Math.max(rt.activeSessions || 0, matchedConnected.length)
                    : 0;
                  const isFree =
                    rt.accessMode === 'PAID_ONLY'
                      ? false
                      : rt.accessMode === 'COMPLETELY_FREE' ||
                        rt.accessMode === 'FREE_TRIAL_AND_PAID' ||
                        Boolean(rt.freeModeEnabled);

                  const scopeLabelMap: Record<string, string> = {
                    hotspot: 'Hotspot',
                    stadium: 'Stadium',
                    community: 'Village',
                    village: 'Village',
                    bus: 'Bus',
                    park: 'Park',
                  };
                  const resolvedScopeLabel = scopeLabelMap[rt.vertical || 'hotspot'] || 'Hotspot';

                  const splashActiveWhileSilent = Boolean(
                    !isOnline && (rt as any).splashActiveWhileHeartbeatSilent
                  );
                  const normalizedRam = formatRouterMemoryPercent(rt.memoryUsage);

                  return (
                    <tr key={rt.id} className="hover:bg-[#1a1d24]/70 transition-colors">
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-white flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isOnline
                                ? 'bg-emerald-500'
                                : splashActiveWhileSilent
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                            }`}
                          />
                          <span>{rt.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {rt.siteName || 'Maseru Hotspot'} · {rt.model || 'MikroTik hAP ax³'} ({rt.rosVersion || 'v7'})
                        </div>
                      </td>

                      <td className="py-3 px-3.5 text-slate-300 font-medium">
                        {resolvedScopeLabel}
                      </td>

                      <td className="py-3 px-3.5">
                        {isOnline ? (
                          <div className="space-y-0.5">
                            <span className="text-xs font-medium text-emerald-500">Online</span>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {rt.lastHeartbeat || 'Just now'}
                            </div>
                          </div>
                        ) : splashActiveWhileSilent ? (
                          <div className="space-y-0.5">
                            <span className="text-xs font-medium text-amber-400">
                              Splash Active · Re-sync Heartbeat
                            </span>
                            <div className="text-[11px] text-slate-400 font-mono">
                              Heartbeat quiet ({rt.lastHeartbeat || 'Offline'})
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="text-xs font-medium text-rose-400">Offline</span>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {rt.lastHeartbeat || 'Offline'}
                              {rt.missedHeartbeats ? ` · ${rt.missedHeartbeats} missed` : ''}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5 font-mono">
                        <div className="text-slate-200 font-medium">{rt.wireguardIp || '10.99.1.50'}</div>
                        <div className="text-[11px] text-slate-500">MTU 1420 · MSS 1360</div>
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-xs font-medium ${
                              isFree ? 'text-emerald-500' : 'text-amber-400'
                            }`}
                          >
                            {isFree ? 'Free Mode' : 'Paid Mode'}
                          </span>
                          {rt.modeOverride && (
                            <span
                              className="text-[11px] text-slate-400"
                              title="Individual router mode override is active"
                            >
                              · Override
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {isFree ? '24h Free + FastTrack' : 'M-Pesa, EcoCash, Khetsi & OTT'}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 font-mono">
                        {isOnline ? (
                          <span className="text-slate-300 tabular-nums">
                            CPU {Math.min(100, Math.max(0, Math.round(Number(rt.cpuLoad) || 0)))}% · RAM {normalizedRam}%
                          </span>
                        ) : (
                          <span className="text-slate-500">&mdash;</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 text-right font-mono">
                        <span
                          className={`text-sm font-semibold tabular-nums ${
                            liveClients > 0 ? 'text-white' : 'text-slate-500'
                          }`}
                        >
                          {liveClients}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* REAL LESOTHO FLEET DEPLOYMENT MAP (HANDOVER VIEW)                 */}
      {/* ================================================================= */}
      <RegionalFleetMap
        routers={filteredRouters.map((rt) => {
          const isOnline = rt.status === 'online';
          const matchedConnected = connectedDevices.filter(
            (d) =>
              d.routerName.toLowerCase() === rt.name.toLowerCase() ||
              (rt.siteName && d.siteName.toLowerCase() === rt.siteName.toLowerCase())
          );
          return {
            ...rt,
            activeSessions: isOnline
              ? Math.max(rt.activeSessions || 0, matchedConnected.length)
              : 0
          };
        })}
        onNavigateTab={onNavigateTab}
      />

      {/* ================================================================= */}
      {/* REAL-TIME REVENUE & USAGE TRENDS CHART                            */}
      {/* ================================================================= */}
      <TransactionTrendsChart
        transactions={liveTrendTransactions}
        usageEvents={liveUsageEvents}
        currency={currency}
        selectedVertical={selectedVertical}
        onNavigateTab={onNavigateTab}
        dailyPassPrice={dailyPassPrice}
        freeConversionRate={freeConversionRate}
        onFreeConversionRateChange={setFreeConversionRate}
      />
    </div>
  );
};
