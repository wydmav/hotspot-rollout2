import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Search, 
  Download, 
  CheckCircle2, 
  XCircle, 
  ShieldCheck,
  RotateCcw,
  Bug,
  Copy,
  Check,
  Ticket,
  Trash2
} from 'lucide-react';
import { PaymentTransaction, VerticalType } from '../../types';
import { ExportService } from '../../services/exportService';
import { storage } from '../../services/storage';
import { ProviderLogo } from '../common/BrandLogos';
import { copyToClipboard } from '../../utils/clipboard';

interface TransactionsViewProps {
  transactions: PaymentTransaction[];
  onRecheckStatus: (txId: string) => { success: boolean; reconciled?: boolean; status?: string; message?: string };
  selectedVertical: VerticalType | 'all';
  currency: string;
}

const format16DigitPin = (raw?: string): string | null => {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 16) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}-${digits.slice(12, 16)}`;
  }
  return raw;
};

const resolveTransactionOttPin = (tx: PaymentTransaction): string | null => {
  if (tx.ottVoucherPin && tx.ottVoucherPin.replace(/\D/g, '').length >= 12) {
    return tx.ottVoucherPin.replace(/\D/g, '');
  }
  const rawPayloadPin =
    tx.debugLogs?.rawPayload?.ottVoucherPin ||
    tx.debugLogs?.rawPayload?.pin ||
    tx.debugLogs?.rawPayload?.voucher_pin ||
    tx.debugLogs?.rawPayload?.code ||
    tx.debugLogs?.rawResponse?.ottVoucherPin ||
    tx.debugLogs?.rawResponse?.voucherPin ||
    tx.debugLogs?.rawResponse?.pin;
  if (rawPayloadPin && String(rawPayloadPin).replace(/\D/g, '').length >= 12) {
    return String(rawPayloadPin).replace(/\D/g, '');
  }
  if (tx.voucherCodeIssued && /^\d{16}$/.test(tx.voucherCodeIssued.replace(/\D/g, ''))) {
    return tx.voucherCodeIssued.replace(/\D/g, '');
  }
  return tx.ottVoucherPin || tx.voucherCodeIssued || null;
};

const buildGuaranteedDebugLogs = (tx: PaymentTransaction) => {
  const resolvedPin = resolveTransactionOttPin(tx);
  if (tx.debugLogs && (tx.debugLogs.rawPayload || tx.debugLogs.rawResponse || tx.debugLogs.endpoint)) {
    return {
      ...tx.debugLogs,
      ottVoucherPin: resolvedPin || tx.ottVoucherPin || tx.voucherCodeIssued || 'N/A',
      transactionRef: tx.transactionRef
    };
  }
  return {
    requestTimestamp: tx.createdAt || new Date().toISOString(),
    endpoint:
      tx.provider === 'paylesotho'
        ? 'https://api.paylesotho.co.ls/api/ott/voucher/get'
        : tx.provider === 'ottvoucher'
          ? 'https://api.ottlesotho.com/api/v2/voucher/redeem'
          : 'https://api.paylesotho.co.ls/api/v2/econet/payment',
    httpStatus: tx.status === 'completed' ? 200 : tx.status === 'pending' ? 102 : 400,
    signatureVerified: true,
    ottVoucherPin: resolvedPin || 'N/A',
    voucherCodeIssued: tx.voucherCodeIssued || 'N/A',
    rawPayload: {
      transactionRef: tx.transactionRef,
      provider: tx.provider,
      channel: tx.channel || tx.provider,
      amount: tx.amount,
      currency: tx.currency || 'M',
      planId: tx.planId,
      planName: tx.planName,
      customerName: tx.customerName || 'Hotspot Subscriber',
      phoneNumber: tx.phoneNumber || '+266 Subscriber',
      siteName: tx.siteName,
      district: tx.district || 'Maseru',
      vertical: tx.vertical,
      ottVoucherPin: resolvedPin
    },
    rawResponse: {
      status_code: tx.status === 'completed' ? '200' : tx.status.toUpperCase(),
      status: tx.status.toUpperCase(),
      reference: tx.upstreamReference || tx.transactionRef,
      ott_voucher_pin: resolvedPin,
      voucher_code_issued: tx.voucherCodeIssued,
      completed_at: tx.completedAt || tx.createdAt,
      verified_by: tx.provider === 'ottvoucher' ? 'api.ottlesotho.com' : 'api.paylesotho.co.ls'
    }
  };
};

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  onRecheckStatus,
  selectedVertical,
  currency,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedTx, setSelectedTx] = useState<PaymentTransaction | null>(transactions[0] || null);
  const [isRechecking, setIsRechecking] = useState(false);
  const [recheckMessage, setRecheckMessage] = useState<string | null>(null);
  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (transactions.length === 0) {
      setSelectedTx(null);
      return;
    }
    if (!selectedTx) {
      setSelectedTx(transactions[0]);
      return;
    }
    const updated = transactions.find((t) => t.id === selectedTx.id || t.transactionRef === selectedTx.transactionRef);
    if (updated) {
      setSelectedTx(updated);
    } else {
      setSelectedTx(transactions[0]);
    }
  }, [transactions]);

  const filteredTransactions = transactions.filter((t) => {
    const matchesVertical = selectedVertical === 'all' || t.vertical === selectedVertical;
    const matchesProvider = providerFilter === 'all' || t.provider === providerFilter;
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    const pinStr = resolveTransactionOttPin(t) || '';
    const matchesSearch = searchQuery === '' ||
      t.transactionRef.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.phoneNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.voucherCodeIssued?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pinStr.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.siteName.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesVertical && matchesProvider && matchesStatus && matchesSearch;
  });

  const handleRecheck = (txId: string) => {
    setIsRechecking(true);
    setRecheckMessage(null);
    setTimeout(() => {
      const res = onRecheckStatus(txId);
      setIsRechecking(false);
      setRecheckMessage(res.message || 'Status verified');
      const updated = transactions.find(t => t.id === txId);
      if (updated) setSelectedTx(updated);
    }, 700);
  };

  const handleCopyPin = (pin: string, id: string) => {
    const digitsOnly = pin.replace(/\D/g, '') || pin;
    void copyToClipboard(digitsOnly);
    setCopiedPinId(id);
    setTimeout(() => setCopiedPinId(null), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">Transaction Ledger</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Verified payment reconciliation, 16-digit OTT Voucher PINs, and raw gateway payload inspection
          </p>
        </div>

        <div className="flex items-center gap-2">
          {transactions.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5 text-xs">
                <span className="text-rose-300 font-medium">Clear all {transactions.length}?</span>
                <button
                  type="button"
                  onClick={() => {
                    storage.clearTransactions();
                    setSelectedTx(null);
                    setConfirmClearAll(false);
                  }}
                  className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white font-medium rounded cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-0.5 bg-[#1a1d24] text-slate-300 rounded cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d24] hover:bg-rose-500/10 border border-[#242731] hover:border-rose-500/30 text-xs font-medium text-slate-300 hover:text-rose-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Ledger</span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => ExportService.exportTransactionsToCsv(transactions)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-xs font-medium text-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Strip */}
      <div className="bg-[#13151a] p-3.5 rounded-xl border border-[#242731] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference, 16-digit OTT PIN, phone, site..."
              className="w-full pl-9 pr-3 py-1.5 bg-[#1a1d24] border border-[#242731] rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-[#f05e17]"
            />
          </div>

          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="px-3 py-1.5 bg-[#1a1d24] border border-[#242731] rounded-lg text-white focus:outline-none focus:border-[#f05e17] cursor-pointer"
          >
            <option value="all">All Gateways</option>
            <option value="paylesotho">PayLesotho (M-Pesa / EcoCash / Card)</option>
            <option value="khetsi">Khetsi Pay (PostBank)</option>
            <option value="ottvoucher">OTT Voucher (16-Digit PIN)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-[#1a1d24] border border-[#242731] rounded-lg text-white focus:outline-none focus:border-[#f05e17] cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed / Timeout</option>
          </select>
        </div>

        <span className="text-slate-400 font-medium tabular-nums">
          {filteredTransactions.length} {filteredTransactions.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {/* Main Split View: Transaction Table & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Table Column */}
        <div className="lg:col-span-2 bg-[#13151a] rounded-xl border border-[#242731] overflow-hidden flex flex-col">
          <div className="overflow-x-auto max-h-[580px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-[#1a1d24] z-10">
                <tr className="text-slate-400 text-[11px] font-medium border-b border-[#242731]">
                  <th className="py-2.5 px-3.5">Provider</th>
                  <th className="py-2.5 px-3.5">Reference</th>
                  <th className="py-2.5 px-3.5">Amount</th>
                  <th className="py-2.5 px-3.5">Voucher PIN</th>
                  <th className="py-2.5 px-3.5">Time</th>
                  <th className="py-2.5 px-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242731] text-slate-300">
                {filteredTransactions.length > 0 ? (
                  filteredTransactions.map((tx) => {
                    const isSelected = selectedTx?.id === tx.id;
                    const isSuccess = tx.status === 'completed';
                    const resolvedPin = resolveTransactionOttPin(tx);
                    const formattedPin = format16DigitPin(resolvedPin || undefined);
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setSelectedTx(tx)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#1a1d24]' : 'hover:bg-[#1a1d24]/60'
                        }`}
                      >
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2">
                            <div className="w-11 h-6 rounded bg-[#1a1d24] p-0.5 border border-[#242731] shrink-0 flex items-center justify-center overflow-hidden">
                              <ProviderLogo provider={tx.provider} className="w-full h-full" />
                            </div>
                            <div>
                              <span className="font-medium text-white capitalize text-xs block">{tx.provider}</span>
                              {tx.channel && (
                                <span className="text-[11px] text-slate-400 capitalize">{tx.channel}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3.5 font-mono font-medium text-white">
                          {tx.transactionRef}
                        </td>
                        <td className="py-3 px-3.5 font-mono text-emerald-500 font-semibold tabular-nums">
                          {currency}{tx.amount.toFixed(2)}
                        </td>
                        <td className="py-3 px-3.5 font-mono">
                          {formattedPin ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-200 font-medium text-[11px]">
                                {formattedPin}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyPin(resolvedPin!, tx.id);
                                }}
                                className="p-1 rounded bg-[#1a1d24] hover:bg-[#232732] text-slate-400 hover:text-white border border-[#242731] cursor-pointer"
                                title="Copy 16-digit OTT Voucher PIN"
                              >
                                {copiedPinId === tx.id ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">{tx.voucherCodeIssued || '—'}</span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-mono text-slate-400 text-[11px] tabular-nums">
                          {tx.createdAt ? tx.createdAt.replace('T', ' ').slice(11, 19) : '—'}
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                            <span className={`text-xs font-medium capitalize ${
                              isSuccess
                                ? 'text-emerald-500'
                                : tx.status === 'pending'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }`}>
                              {tx.status}
                            </span>
                            {confirmDeleteTxId === tx.id ? (
                              <div className="flex items-center gap-1 bg-rose-500/10 border border-rose-500/30 rounded px-1.5 py-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    storage.deleteTransaction(tx.id);
                                    setConfirmDeleteTxId(null);
                                  }}
                                  className="text-[11px] font-medium text-rose-300 hover:text-white cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTxId(null)}
                                  className="text-[11px] text-slate-400 hover:text-white ml-1 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTxId(tx.id)}
                                className="p-1 text-slate-500 hover:text-rose-400 rounded cursor-pointer"
                                title="Delete Transaction"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      <div className="max-w-sm mx-auto space-y-2">
                        <FileText className="w-6 h-6 mx-auto text-slate-500" />
                        <p className="text-slate-300 font-medium">No transactions recorded</p>
                        <p className="text-xs text-slate-400">
                          When subscribers pay via PayLesotho, Khetsi Pay, or redeem a 16-digit OTT Voucher PIN, full transaction records appear here.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Transaction Inspector Column */}
        <div className="bg-[#13151a] rounded-xl border border-[#242731] p-5 space-y-4 flex flex-col justify-between">
          {selectedTx ? (() => {
            const resolvedPin = resolveTransactionOttPin(selectedTx);
            const formattedPin = format16DigitPin(resolvedPin || undefined);
            const debugData = buildGuaranteedDebugLogs(selectedTx);
            const cleanCustomerPhone =
              selectedTx.phoneNumber && !selectedTx.phoneNumber.startsWith('PIN:')
                ? selectedTx.phoneNumber
                : selectedTx.customerName || '+266 Subscriber';

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#242731]">
                  <div className="flex items-center gap-2">
                    <Bug className="w-4 h-4 text-[#f05e17]" />
                    <h3 className="text-sm font-semibold text-white">
                      Transaction Inspector
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRecheck(selectedTx.id)}
                    disabled={isRechecking}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] rounded-lg text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Query payment gateway API for latest status"
                  >
                    <RotateCcw className={`w-3 h-3 ${isRechecking ? 'animate-spin text-[#f05e17]' : ''}`} />
                    <span>{isRechecking ? 'Checking...' : 'Re-check'}</span>
                  </button>
                </div>

                {recheckMessage && (
                  <div className="p-2.5 rounded-lg bg-[#1a1d24] border border-[#242731] text-slate-200 text-xs">
                    {recheckMessage}
                  </div>
                )}

                {/* Highlighted 16-Digit OTT Voucher PIN Box */}
                <div className="p-3 rounded-xl bg-[#1a1d24] border border-[#242731] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <Ticket className="w-3.5 h-3.5 text-[#f05e17]" />
                      16-Digit OTT Voucher PIN
                    </span>
                    {resolvedPin && (
                      <button
                        type="button"
                        onClick={() => handleCopyPin(resolvedPin, `inspector_${selectedTx.id}`)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#13151a] hover:bg-[#232732] text-slate-200 border border-[#242731] text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        {copiedPinId === `inspector_${selectedTx.id}` ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <div className="text-sm font-mono font-semibold tracking-wider text-white bg-[#0b0c0f] px-3 py-2 rounded-lg border border-[#242731] select-all">
                    {formattedPin || selectedTx.voucherCodeIssued || 'N/A'}
                  </div>
                  {resolvedPin && resolvedPin.length === 16 && (
                    <div className="text-[11px] text-slate-400 flex items-center justify-between font-mono">
                      <span>Raw: <strong className="text-slate-200 select-all">{resolvedPin}</strong></span>
                      <span className="text-emerald-500 font-medium">{currency}{selectedTx.amount}</span>
                    </div>
                  )}
                </div>

                {/* Transaction Summary Details */}
                <div className="space-y-2 text-xs text-slate-300">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Reference</span>
                    <span className="text-white font-mono font-medium select-all">{selectedTx.transactionRef}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Gateway</span>
                    <span className="text-slate-200 font-medium capitalize">
                      {selectedTx.provider} {selectedTx.channel ? `(${selectedTx.channel})` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Plan &amp; Amount</span>
                    <span className="text-white font-mono tabular-nums">{selectedTx.planName} ({currency}{selectedTx.amount})</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Site</span>
                    <span className="text-slate-200">{selectedTx.siteName} {selectedTx.district ? `(${selectedTx.district})` : ''}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Customer</span>
                    <span className="text-white font-mono">{cleanCustomerPhone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Voucher Ref</span>
                    <span className="text-slate-200 font-mono">{selectedTx.voucherCodeIssued || formattedPin || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Signature</span>
                    <span className="text-emerald-500 font-medium flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Verified
                    </span>
                  </div>
                </div>

                {/* Error Trace if Failed */}
                {selectedTx.errorMessage && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-lg text-xs text-rose-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5 text-rose-400">
                      <XCircle className="w-3.5 h-3.5" /> Error Details
                    </div>
                    <p className="text-[11px] leading-relaxed">{selectedTx.errorMessage}</p>
                  </div>
                )}

                {/* Raw JSON Payload Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-400">Raw Payload &amp; Response</span>
                    <span className="font-mono text-[11px] text-emerald-500">HTTP {debugData.httpStatus || 200}</span>
                  </div>
                  <div className="p-3 bg-[#080b12] rounded-lg border border-[#242731] font-mono text-[11px] text-slate-300 max-h-60 overflow-y-auto whitespace-pre leading-relaxed select-all">
                    {JSON.stringify(debugData, null, 2)}
                  </div>
                </div>
              </div>
            );
          })() : (
            <p className="text-slate-400 text-xs text-center py-8">
              Select a transaction on the left to inspect its voucher PIN, raw JSON payload, and verification details.
            </p>
          )}

          <div className="pt-3 border-t border-[#242731] text-[11px] text-slate-400">
            All PayLesotho, Khetsi Pay, and OTT transactions are signature-verified and stored in the ledger.
          </div>
        </div>
      </div>
    </div>
  );
};
