import { HotspotPlan, PaymentTransaction, VerticalType, Voucher } from '../types';

export type SettlementChannel = 'mpesa' | 'ecocash' | 'khetsi' | 'ott';

export interface SettledLedgerRow {
  id: string;
  channel: SettlementChannel;
  channelLabel: string;
  reference: string;
  ottPin?: string;
  customer: string;
  phone: string;
  planName: string;
  amount: number;
  siteName: string;
  routerName?: string;
  vertical: string;
  mac: string;
  timestamp: string;
  status: string;
  durationHours: number;
  voucherId?: string;
  sourceTxId?: string;
}

export interface SettlementLedgerSummary {
  totalRevenue: number;
  totalCount: number;
  mpesaRev: number;
  mpesaCount: number;
  ecocashRev: number;
  ecocashCount: number;
  khetsiRev: number;
  khetsiCount: number;
  ottRev: number;
  ottCount: number;
}

export function matchesVerticalScope(
  itemVertical: string | undefined,
  selectedVertical: VerticalType | 'all'
): boolean {
  if (selectedVertical === 'all' || !itemVertical) return true;
  const v = itemVertical.toLowerCase();
  if (selectedVertical === 'village' || selectedVertical === 'community') {
    return v === 'village' || v === 'community';
  }
  return v === selectedVertical.toLowerCase();
}

function classifyChannel(rawChannel: string, rawProvider?: string): SettlementChannel {
  const hay = `${rawChannel || ''} ${rawProvider || ''}`.toLowerCase();
  if (hay.includes('khetsi') || hay.includes('postbank')) return 'khetsi';
  if (hay.includes('ecocash')) return 'ecocash';
  if (hay.includes('mpesa') || hay.includes('m-pesa') || hay.includes('vcl')) return 'mpesa';
  return 'ott';
}

function labelForChannel(ch: SettlementChannel): string {
  switch (ch) {
    case 'mpesa':
      return 'M-Pesa';
    case 'ecocash':
      return 'EcoCash';
    case 'khetsi':
      return 'Khetsi Pay';
    case 'ott':
      return '16-Digit OTT';
  }
}

function normalizeRef(raw?: string): string {
  return String(raw || '').trim().toLowerCase();
}

function normalizePhoneTail(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-8) : digits;
}

/**
 * Single source of truth for verified, settled revenue across Fleet Overview,
 * Transaction Ledger, and Revenue Trends Graph.
 *
 * Append-only semantics: preserves every repeat payment made by the same
 * subscriber while cleanly deduplicating the same checkout appearing across
 * both `transactions` and `guestEvents`.
 */
export function buildUnifiedSettlementLedger(params: {
  transactions: PaymentTransaction[];
  guestEvents?: any[];
  vouchers?: Voucher[];
  plans?: HotspotPlan[];
  selectedVertical: VerticalType | 'all';
}): SettledLedgerRow[] {
  const { transactions, guestEvents = [], vouchers = [], plans = [], selectedVertical } = params;
  const rows: SettledLedgerRow[] = [];
  const seenRefs = new Set<string>();

  const hasNearDuplicate = (
    channel: SettlementChannel,
    ref: string,
    phone: string,
    amount: number,
    timestamp: string
  ): boolean => {
    const refNorm = normalizeRef(ref);
    if (refNorm && refNorm !== 'paid' && seenRefs.has(refNorm)) return true;

    const digitsOnly = ref.replace(/\D/g, '');
    if (digitsOnly.length >= 12) {
      if (rows.some((r) => r.reference.replace(/\D/g, '') === digitsOnly)) return true;
    }

    const phoneTail = normalizePhoneTail(phone);
    const tsMs = new Date(timestamp).getTime();
    if (phoneTail.length >= 8 && Number.isFinite(tsMs)) {
      const sameCheckout = rows.some((r) => {
        if (r.channel !== channel) return false;
        if (Math.round(r.amount) !== Math.round(amount)) return false;
        if (normalizePhoneTail(r.phone) !== phoneTail) return false;
        const rMs = new Date(r.timestamp).getTime();
        return Number.isFinite(rMs) && Math.abs(rMs - tsMs) <= 3 * 60 * 1000;
      });
      if (sameCheckout) return true;
    }
    return false;
  };

  // 1. Authoritative completed payment transactions first (append-only ledger)
  for (const tx of transactions || []) {
    if (tx.status !== 'completed') continue;
    const txVertical = String(tx.vertical || 'hotspot').toLowerCase();
    if (!matchesVerticalScope(txVertical, selectedVertical)) continue;

    const channel = classifyChannel(String(tx.channel || ''), String(tx.provider || ''));
    const ref = String(tx.transactionRef || tx.ottVoucherPin || tx.voucherCodeIssued || tx.id).trim();
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (amt <= 0) continue;

    const ts = String(tx.completedAt || tx.createdAt || new Date().toISOString());
    if (hasNearDuplicate(channel, ref, String(tx.phoneNumber || ''), amt, ts)) continue;

    const refNorm = normalizeRef(ref);
    if (refNorm) seenRefs.add(refNorm);

    const durHours = amt >= 180 ? 720 : amt >= 50 ? 168 : 24;
    rows.push({
      id: `tx_${tx.id}`,
      channel,
      channelLabel: labelForChannel(channel),
      reference: ref,
      ottPin: tx.ottVoucherPin || tx.voucherCodeIssued || undefined,
      customer: String(tx.customerName || 'Mobile Subscriber'),
      phone: String(tx.phoneNumber || '—'),
      planName: String(tx.planName || (amt >= 180 ? 'Monthly Pass' : amt >= 50 ? 'Weekly Pass' : 'Daily Pass')),
      amount: amt,
      siteName: String(tx.siteName || 'T-Connect Hotspot'),
      vertical: txVertical,
      mac: 'WALLET',
      timestamp: ts,
      status: 'SETTLED',
      durationHours: durHours,
      sourceTxId: tx.id
    });
  }

  // 2. Paid live guest-connect records not already represented in completed transactions
  for (const ev of guestEvents || []) {
    const isFree =
      ev.accessType === 'free' || ev.mode === 'free' || ev.paymentMethod === 'free_wifi';
    const amt = Number(ev.amount) || 0;
    if (isFree && amt <= 0) continue;

    const rawMethod = String(ev.paymentMethod || ev.mode || '').toLowerCase();
    const isPaid =
      amt > 0 ||
      ev.accessType === 'paid' ||
      rawMethod.includes('mpesa') ||
      rawMethod.includes('ecocash') ||
      rawMethod.includes('khetsi') ||
      rawMethod.includes('ott');
    if (!isPaid) continue;

    const evVertical = String(ev.scope || ev.vertical || 'hotspot').toLowerCase();
    if (!matchesVerticalScope(evVertical, selectedVertical)) continue;

    const channel = classifyChannel(rawMethod, String(ev.provider || ''));
    const ref = String(
      ev.transactionRef || ev.ottVoucherPin || ev.voucherCode || ev.id || 'PAID'
    ).trim();
    const resolvedAmt = amt > 0 ? amt : 10;
    const phone = String(ev.guestPhone || ev.phone || '—');
    const ts = String(ev.capturedAt || ev.startedAt || new Date().toISOString());

    if (hasNearDuplicate(channel, ref, phone, resolvedAmt, ts)) continue;

    const refNorm = normalizeRef(ref);
    if (refNorm && refNorm !== 'paid') seenRefs.add(refNorm);

    const durSec =
      Number(ev.durationSeconds) ||
      (resolvedAmt >= 180 ? 2592000 : resolvedAmt >= 50 ? 604800 : 86400);

    rows.push({
      id: `ev_${ev.id || `${channel}_${ref}`}`,
      channel,
      channelLabel: labelForChannel(channel),
      reference: ref,
      ottPin: ev.ottVoucherPin || ev.voucherCode || undefined,
      customer: String(
        ev.guestName || `${ev.firstName || ''} ${ev.lastName || ''}`.trim() || 'Hotspot Subscriber'
      ),
      phone,
      planName: String(
        ev.planName ||
          (resolvedAmt >= 180 ? 'Monthly Pass' : resolvedAmt >= 50 ? 'Weekly Pass' : 'Daily Pass')
      ),
      amount: resolvedAmt,
      siteName: String(ev.siteName || ev.routerName || 'T-Connect Hotspot'),
      routerName: ev.routerName ? String(ev.routerName) : undefined,
      vertical: evVertical,
      mac: String(ev.mac || ev.clientMac || 'AUTO').toUpperCase(),
      timestamp: ts,
      status: 'SETTLED',
      durationHours: Math.max(1, Math.round(durSec / 3600))
    });
  }

  // 3. Redeemed 16-Digit OTT vouchers not already captured above
  for (const v of vouchers || []) {
    if (
      v.status === 'revoked' ||
      (v.status === 'active' && !v.firstUsedAt && (!v.associatedDevices || v.associatedDevices.length === 0))
    ) {
      continue;
    }
    const planVertical = String(
      plans.find((p) => p.id === v.planId)?.vertical || 'hotspot'
    ).toLowerCase();
    if (!matchesVerticalScope(planVertical, selectedVertical)) continue;

    const amt = Math.max(0, Number(v.price) || 0);
    if (amt <= 0) continue;

    const ts = String(v.firstUsedAt || v.generatedAt || new Date().toISOString());
    if (hasNearDuplicate('ott', v.code, '', amt, ts)) continue;

    const refNorm = normalizeRef(v.code);
    if (refNorm) seenRefs.add(refNorm);

    rows.push({
      id: `vch_${v.id}`,
      channel: 'ott',
      channelLabel: '16-Digit OTT',
      reference: v.code,
      ottPin: v.code,
      customer: v.associatedDevices[0]?.hostname || 'OTT Subscriber',
      phone: '—',
      planName: v.planName,
      amount: amt,
      siteName: v.siteName || 'T-Connect Hotspot',
      vertical: planVertical,
      mac: v.associatedDevices[0]?.mac || 'UNBOUND',
      timestamp: ts,
      status: v.status.toUpperCase(),
      durationHours: Math.max(1, Math.round((v.durationSeconds || 86400) / 3600)),
      voucherId: v.id
    });
  }

  return rows.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

/**
 * Guarantees exact reconciliation math:
 * totalRevenue === mpesaRev + ecocashRev + khetsiRev + ottRev
 * totalCount   === mpesaCount + ecocashCount + khetsiCount + ottCount
 */
export function summarizeSettlementLedger(rows: SettledLedgerRow[]): SettlementLedgerSummary {
  let mpesaRev = 0;
  let mpesaCount = 0;
  let ecocashRev = 0;
  let ecocashCount = 0;
  let khetsiRev = 0;
  let khetsiCount = 0;
  let ottRev = 0;
  let ottCount = 0;

  for (const r of rows) {
    const amt = Math.max(0, Number(r.amount) || 0);
    if (r.channel === 'mpesa') {
      mpesaRev += amt;
      mpesaCount++;
    } else if (r.channel === 'ecocash') {
      ecocashRev += amt;
      ecocashCount++;
    } else if (r.channel === 'khetsi') {
      khetsiRev += amt;
      khetsiCount++;
    } else {
      ottRev += amt;
      ottCount++;
    }
  }

  return {
    totalRevenue: mpesaRev + ecocashRev + khetsiRev + ottRev,
    totalCount: mpesaCount + ecocashCount + khetsiCount + ottCount,
    mpesaRev,
    mpesaCount,
    ecocashRev,
    ecocashCount,
    khetsiRev,
    khetsiCount,
    ottRev,
    ottCount
  };
}

/**
 * Normalizes router memory values so raw MikroTik free-memory byte counts
 * (e.g. 697266176) never display as "697266176%" in the UI.
 */
export function formatRouterMemoryPercent(rawVal: unknown, fallback = 22): number {
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num < 0) return fallback;
  if (num <= 100) return Math.round(num);
  let totalBytes = 1024 * 1024 * 1024; // 1 GiB (hAP ax2 / hAP ax3)
  if (num > totalBytes) {
    while (totalBytes < num && totalBytes < 64 * 1024 * 1024 * 1024) {
      totalBytes *= 2;
    }
  } else if (num <= 256 * 1024 * 1024 && num > 64 * 1024 * 1024) {
    totalBytes = 256 * 1024 * 1024;
  } else if (num <= 512 * 1024 * 1024 && num > 256 * 1024 * 1024) {
    totalBytes = 512 * 1024 * 1024;
  }
  const usedPct = Math.round(((totalBytes - num) / totalBytes) * 100);
  return Math.max(4, Math.min(98, usedPct));
}
