import React, { useState, useMemo, useEffect } from 'react';
import {
  Smartphone,
  Repeat,
  Sliders,
  Users,
  ShieldCheck,
  Database,
  Clock,
  UserCheck,
  Terminal,
} from 'lucide-react';
import {
  HotspotPlan,
  RouterDevice,
  RouterAccessMode,
  Voucher,
  PaymentTransaction,
  ContentFilterRule,
  TeamMember,
  AuditLogEntry,
  VerticalType,
  GatewayProvider,
} from '../../types';
import { CaptivePortalView } from './CaptivePortalView';
import { RouterTerminalSubTab } from './RouterTerminalSubTab';
import { RoamingView } from './RoamingView';
import { BandwidthFilterView } from './BandwidthFilterView';
import { TeamRbacView } from './TeamRbacView';
import { SecurityAuthView } from './SecurityAuthView';
import { CaptivePortalLeadsView } from './CaptivePortalLeadsView';
import {
  SessionDurationTrackingDisplay,
  computeSessionStats,
} from '../common/SessionDurationTrackingDisplay';
import { storage } from '../../services/storage';
import {
  canAccessNetworkSubTab,
  getFirstAllowedNetworkSubTab,
  isTrueSuperAdminAccount,
} from '../../utils/permissions';

export type NetworkSubTab =
  | 'portal'
  | 'terminal'
  | 'roaming'
  | 'bandwidth'
  | 'sessions'
  | 'leads'
  | 'team'
  | 'security';

interface NetworkSecurityViewProps {
  plans: HotspotPlan[];
  routers: RouterDevice[];
  vouchers: Voucher[];
  transactions?: PaymentTransaction[];
  contentFilters: ContentFilterRule[];
  team: TeamMember[];
  auditLogs: AuditLogEntry[];
  selectedVertical: VerticalType | 'all';
  currency: string;
  biometricActive: boolean;
  onToggleBiometric: () => void;
  onProcessPayment: (
    provider: GatewayProvider,
    planId: string,
    phone?: string,
    ottPin?: string
  ) => any;
  onRedeemVoucher: (code: string, mac: string, hostname?: string, siteName?: string) => any;
  onToggleFilter: (ruleId: string, enabled: boolean) => void;
  onInviteMember: (
    name: string,
    email: string,
    role: TeamMember['role'],
    scopedSites: string[]
  ) => void;
  onUpdateRole: (memberId: string, role: TeamMember['role'], scopedSites?: string[]) => void;
  onDeleteMember: (memberId: string) => void;
  onOpenDatabaseModal: () => void;
  isSupabaseConnected: boolean;
  onToggleRouterFreeMode?: (routerId: string | 'all', enabled: boolean) => void;
  onSetRouterAccessPolicy?: (
    routerId: string | 'all',
    policy: {
      accessMode: RouterAccessMode;
      freeDurationMinutes?: number;
      freeRateLimit?: string;
      freeDailyQuotaMb?: number;
    }
  ) => Promise<any>;
  onIssuePassword?: (memberId: string, customPass?: string) => void;
  currentUser?: TeamMember;
  effectiveRole?: TeamMember['role'];
  requestedSubTab?: NetworkSubTab | null;
  onConsumeRequestedSubTab?: () => void;
  onActiveSubTabChange?: (subTab: NetworkSubTab) => void;
}

export const NetworkSecurityView: React.FC<NetworkSecurityViewProps> = (props) => {
  const isBoss = isTrueSuperAdminAccount(props.currentUser);
  const canSee = (subTab: NetworkSubTab) =>
    canAccessNetworkSubTab(props.currentUser, subTab, props.effectiveRole);

  const [activeSubTab, setActiveSubTab] = useState<NetworkSubTab>(() => {
    if (
      props.requestedSubTab &&
      canAccessNetworkSubTab(props.currentUser, props.requestedSubTab, props.effectiveRole)
    ) {
      return props.requestedSubTab;
    }
    return getFirstAllowedNetworkSubTab(props.currentUser, props.effectiveRole) || 'portal';
  });

  // Honor direct navigation requests from Sidebar or Account Menu
  useEffect(() => {
    if (
      props.requestedSubTab &&
      canAccessNetworkSubTab(props.currentUser, props.requestedSubTab, props.effectiveRole)
    ) {
      setActiveSubTab(props.requestedSubTab);
      props.onConsumeRequestedSubTab?.();
    }
  }, [props.requestedSubTab, props.currentUser, props.effectiveRole, props.onConsumeRequestedSubTab]);

  // Keep parent breadcrumb & sidebar active highlight synced
  useEffect(() => {
    props.onActiveSubTabChange?.(activeSubTab);
  }, [activeSubTab, props.onActiveSubTabChange]);

  // Ensure user never sits on an unauthorized sub-tab
  useEffect(() => {
    if (!canAccessNetworkSubTab(props.currentUser, activeSubTab, props.effectiveRole)) {
      const firstAllowed = getFirstAllowedNetworkSubTab(props.currentUser, props.effectiveRole);
      if (firstAllowed) {
        setActiveSubTab(firstAllowed);
      }
    }
  }, [props.currentUser, props.effectiveRole, activeSubTab]);

  const sessionStats = useMemo(() => {
    return computeSessionStats(props.vouchers, props.transactions || [], props.selectedVertical);
  }, [props.vouchers, props.transactions, props.selectedVertical]);

  const leadsCount = storage.getCaptiveLeads().length;

  return (
    <div className="space-y-5">
      {/* Calm Segmented Sub-navigation (Strictly Permission-Gated) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-[#13151a] p-1 border border-[#242731] text-xs">
          {canSee('portal') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('portal')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'portal'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>Captive Portal</span>
            </button>
          )}

          {canSee('leads') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('leads')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'leads'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Guest Leads</span>
              <span className="font-mono text-[11px] opacity-80 tabular-nums">({leadsCount})</span>
            </button>
          )}

          {canSee('terminal') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('terminal')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'terminal'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 shrink-0" />
              <span>Router Terminal</span>
            </button>
          )}

          {canSee('roaming') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('roaming')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'roaming'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Repeat className="w-3.5 h-3.5 shrink-0" />
              <span>Roaming Engine</span>
            </button>
          )}

          {canSee('bandwidth') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('bandwidth')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'bandwidth'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Bandwidth &amp; DNS</span>
            </button>
          )}

          {canSee('sessions') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('sessions')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'sessions'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Sessions</span>
            </button>
          )}

          {isBoss && canSee('team') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('team')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'team'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Team Dashboard</span>
            </button>
          )}

          {isBoss && canSee('security') && (
            <button
              type="button"
              onClick={() => setActiveSubTab('security')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'security'
                  ? 'bg-[#f05e17] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Security &amp; Passkeys</span>
            </button>
          )}
        </div>

        {/* Database Shortcut (Super Admin Exclusive) */}
        {isBoss && (
          <button
            type="button"
            onClick={props.onOpenDatabaseModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#13151a] hover:bg-[#1a1d24] border border-[#242731] text-slate-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Database
              className={`w-3.5 h-3.5 ${
                props.isSupabaseConnected ? 'text-emerald-500' : 'text-slate-400'
              }`}
            />
            <span>{props.isSupabaseConnected ? 'Supabase Active' : 'Configure Database'}</span>
          </button>
        )}
      </div>

      {/* Quiet Session Telemetry Strip (Visible on Network Tool views) */}
      {canSee('sessions') && activeSubTab !== 'team' && activeSubTab !== 'security' && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#13151a] border border-[#242731] text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-400">
            <span className="flex items-center gap-1.5 text-slate-200 font-medium">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Session Summary</span>
            </span>
            <span>
              Avg duration:{' '}
              <strong className="text-white font-mono tabular-nums">
                {sessionStats.averageFormatted}
              </strong>
            </span>
            <span>
              Longest:{' '}
              <strong className="text-white font-mono tabular-nums">
                {sessionStats.maximumFormatted}
              </strong>
            </span>
            <span>
              Leases:{' '}
              <strong className="text-white font-mono tabular-nums">
                {sessionStats.totalSessions}
              </strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>
                Active:{' '}
                <strong className="text-emerald-500 font-mono tabular-nums">
                  {sessionStats.activeCount}
                </strong>
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveSubTab('sessions')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'sessions'
                ? 'bg-[#f05e17] text-white'
                : 'bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-200'
            }`}
          >
            {activeSubTab === 'sessions' ? 'Viewing Session Logs' : 'View Session Logs'}
          </button>
        </div>
      )}

      {/* Sub-view Content (Strictly Permission-Gated) */}
      {activeSubTab === 'portal' && canSee('portal') && (
        <CaptivePortalView
          plans={props.plans}
          routers={props.routers}
          onToggleRouterFreeMode={props.onToggleRouterFreeMode}
          onSetRouterAccessPolicy={props.onSetRouterAccessPolicy}
          onProcessPayment={props.onProcessPayment}
          onRedeemVoucher={props.onRedeemVoucher}
          currency={props.currency}
          selectedVertical={props.selectedVertical}
          effectiveRole={props.effectiveRole}
        />
      )}

      {activeSubTab === 'terminal' && canSee('terminal') && (
        <RouterTerminalSubTab
          routers={props.routers}
          selectedVertical={props.selectedVertical}
          currency={props.currency}
        />
      )}

      {activeSubTab === 'roaming' && canSee('roaming') && (
        <RoamingView
          routers={props.routers}
          vouchers={props.vouchers}
          onRedeemVoucher={props.onRedeemVoucher}
          currency={props.currency}
        />
      )}

      {activeSubTab === 'bandwidth' && canSee('bandwidth') && (
        <BandwidthFilterView
          contentFilters={props.contentFilters}
          onToggleFilter={props.onToggleFilter}
          routers={props.routers}
          selectedVertical={props.selectedVertical}
        />
      )}

      {activeSubTab === 'sessions' && canSee('sessions') && (
        <SessionDurationTrackingDisplay
          vouchers={props.vouchers}
          transactions={props.transactions || []}
          selectedVertical={props.selectedVertical}
          currency={props.currency}
          title="Session Duration Tracking"
          description="Average and maximum connection time per guest session across voucher leases, mobile payments, and captive portal activity"
        />
      )}

      {activeSubTab === 'leads' && canSee('leads') && (
        <CaptivePortalLeadsView
          selectedVertical={props.selectedVertical}
          currency={props.currency}
        />
      )}

      {activeSubTab === 'team' && isBoss && (
        <TeamRbacView
          team={props.team}
          auditLogs={props.auditLogs}
          routers={props.routers}
          onInviteMember={props.onInviteMember}
          onUpdateRole={props.onUpdateRole}
          onDeleteMember={props.onDeleteMember}
          onIssuePassword={props.onIssuePassword}
          currentUser={props.currentUser}
        />
      )}

      {activeSubTab === 'security' && isBoss && (
        <SecurityAuthView
          biometricActive={props.biometricActive}
          onToggleBiometric={props.onToggleBiometric}
        />
      )}
    </div>
  );
};
