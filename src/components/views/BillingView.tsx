import React, { useState, useEffect } from 'react';
import { Ticket, CreditCard, FileText, ShieldCheck } from 'lucide-react';
import {
  HotspotPlan,
  Voucher,
  GatewayConfig,
  PaymentTransaction,
  VerticalType,
  GatewayProvider,
} from '../../types';
import { PlansVouchersView } from './PlansVouchersView';
import { GatewaysView } from './GatewaysView';
import { TransactionsView } from './TransactionsView';

export type BillingSubTab = 'plans_vouchers' | 'gateways' | 'transactions';

interface BillingViewProps {
  plans: HotspotPlan[];
  vouchers: Voucher[];
  gateways: GatewayConfig[];
  transactions: PaymentTransaction[];
  selectedVertical: VerticalType | 'all';
  currency: string;
  onCreatePlan: (plan: Omit<HotspotPlan, 'id'>) => void;
  onGenerateBatch: (planId: string, count: number) => Voucher[];
  onRedeemVoucher: (code: string, mac: string, hostname?: string) => any;
  onTestConnection: (provider: GatewayProvider) => any;
  onRunSandboxPayment: (provider: GatewayProvider, amount?: number) => any;
  onToggleLive: (provider: GatewayProvider, setLive: boolean) => any;
  onUpdateCredentials: (provider: GatewayProvider, updates: Partial<GatewayConfig>) => void;
  onRecheckStatus: (txId: string) => any;
  voucherThreshold?: number;
  onUpdateVoucherThreshold?: (threshold: number) => void;
  onTriggerVoucherCheck?: () => void;
  onRemoveGateway?: (provider: GatewayProvider) => void;
  isSuperAdmin?: boolean;
  requestedSubTab?: BillingSubTab | null;
  onConsumeRequestedSubTab?: () => void;
  onActiveSubTabChange?: (subTab: BillingSubTab) => void;
}

export const BillingView: React.FC<BillingViewProps> = (props) => {
  const [activeSubTab, setActiveSubTab] = useState<BillingSubTab>(
    () => props.requestedSubTab || 'transactions'
  );

  // Honor direct sidebar navigation (Transaction Ledger, Payment Gateways, Plans & Vouchers)
  useEffect(() => {
    if (props.requestedSubTab) {
      setActiveSubTab(props.requestedSubTab);
      props.onConsumeRequestedSubTab?.();
    }
  }, [props.requestedSubTab, props.onConsumeRequestedSubTab]);

  // Keep parent breadcrumb & sidebar highlight synced
  useEffect(() => {
    props.onActiveSubTabChange?.(activeSubTab);
  }, [activeSubTab, props.onActiveSubTabChange]);

  return (
    <div className="space-y-5">
      {/* Calm Segmented Navigation & Compact Payment Rails Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-[#13151a] p-1 border border-[#242731] text-xs w-fit">
          <button
            type="button"
            onClick={() => setActiveSubTab('transactions')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'transactions'
                ? 'bg-[#f05e17] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Transaction Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('gateways')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'gateways'
                ? 'bg-[#f05e17] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
            <span>Payment Gateways</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              ({props.gateways.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('plans_vouchers')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'plans_vouchers'
                ? 'bg-[#f05e17] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Ticket className="w-3.5 h-3.5 shrink-0" />
            <span>Plans &amp; Vouchers</span>
          </button>
        </div>

        {/* Quiet Single-Line Rail Summary */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="truncate">
            Active rails: <span className="text-slate-200 font-medium">PayLesotho</span> (M-Pesa · EcoCash) ·{' '}
            <span className="text-slate-200 font-medium">Khetsi Pay</span> ·{' '}
            <span className="text-slate-200 font-medium">16-Digit OTT</span>
          </span>
        </div>
      </div>

      {/* Sub-view Content */}
      {activeSubTab === 'plans_vouchers' && (
        <PlansVouchersView
          plans={props.plans}
          vouchers={props.vouchers}
          transactions={props.transactions}
          onCreatePlan={props.onCreatePlan}
          onGenerateBatch={props.onGenerateBatch}
          onRedeemVoucher={props.onRedeemVoucher}
          selectedVertical={props.selectedVertical}
          currency={props.currency}
          voucherThreshold={props.voucherThreshold}
          onUpdateVoucherThreshold={props.onUpdateVoucherThreshold}
          onTriggerVoucherCheck={props.onTriggerVoucherCheck}
          onOpenTransactionLedger={() => setActiveSubTab('transactions')}
        />
      )}

      {activeSubTab === 'gateways' && (
        <GatewaysView
          gateways={props.gateways}
          onTestConnection={props.onTestConnection}
          onRunSandboxPayment={props.onRunSandboxPayment}
          onToggleLive={props.onToggleLive}
          onUpdateCredentials={props.onUpdateCredentials}
          onRemoveGateway={props.onRemoveGateway}
          isSuperAdmin={props.isSuperAdmin}
          currency={props.currency}
        />
      )}

      {activeSubTab === 'transactions' && (
        <TransactionsView
          transactions={props.transactions}
          vouchers={props.vouchers}
          plans={props.plans}
          onRecheckStatus={props.onRecheckStatus}
          selectedVertical={props.selectedVertical}
          currency={props.currency}
        />
      )}
    </div>
  );
};
