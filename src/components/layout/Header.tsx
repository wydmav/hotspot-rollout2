import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Search,
  FileDown,
  Fingerprint,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Download,
  Database,
  Ticket,
  PanelLeft,
  PanelLeftClose,
  Wifi,
  Sun,
  Moon,
  Zap,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { SystemAlert, PaymentTransaction, TeamMember } from '../../types';
import { ExportService } from '../../services/exportService';
import { UserMenuDropdown } from './UserMenuDropdown';
import { SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME, isTrueSuperAdminAccount } from '../../utils/permissions';

interface HeaderProps {
  currentTab: string;
  activeSubTab?: string;
  onOpenUserPortal?: () => void;
  onOneClickSyncSplash?: () => void;
  isSyncingSplash?: boolean;
  alerts: SystemAlert[];
  onAcknowledgeAlert: (id: string) => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  transactions: PaymentTransaction[];
  routerCount: number;
  totalRevenue: number;
  activeSessions: number;
  currency: string;
  onOpenBiometrics: () => void;
  biometricActive: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isSupabaseConnected: boolean;
  onOpenDatabaseModal: () => void;
  onNavigateTab?: (tab: string) => void;
  onOpenTeamDashboard?: () => void;
  unusedVoucherCount?: number;
  voucherThreshold?: number;
  onUpdateVoucherThreshold?: (threshold: number) => void;
  onTriggerBackgroundCheck?: () => void;
  onQuickRestock?: (count?: number) => void;
  currentUser?: TeamMember;
  effectiveRole?: TeamMember['role'];
  onRolePreviewChange?: (role: TeamMember['role']) => void;
  onSignOut?: () => void;
  teamMembersCount?: number;
  pendingResetCount?: number;
  onOpenInviteTeammates?: () => void;
  adminTheme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  activeSubTab,
  onOpenUserPortal,
  onOneClickSyncSplash,
  isSyncingSplash = false,
  alerts,
  onAcknowledgeAlert,
  onToggleSidebar,
  isSidebarOpen = true,
  transactions,
  routerCount,
  totalRevenue,
  activeSessions,
  currency,
  onOpenBiometrics,
  biometricActive,
  searchQuery,
  onSearchChange,
  isSupabaseConnected,
  onOpenDatabaseModal,
  onNavigateTab,
  onOpenTeamDashboard,
  currentUser = {
    id: 'tm_super_admin_boss',
    name: SUPER_ADMIN_NAME,
    username: 'pphomane',
    email: SUPER_ADMIN_EMAIL,
    department: 'Super Admin',
    role: 'Super Admin',
    isSuperAdmin: true,
    scopedSites: [],
    mfaEnabled: true,
    status: 'active',
    invitedAt: '2026-10-02',
    lastLoginAt: 'Just now',
  },
  effectiveRole = 'Super Admin',
  onRolePreviewChange = () => {},
  onSignOut = () => {},
  teamMembersCount = 1,
  pendingResetCount = 0,
  onOpenInviteTeammates,
  adminTheme = 'dark',
  onToggleTheme,
}) => {
  const isBoss = isTrueSuperAdminAccount(currentUser);
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);
  const [showToolsDropdown, setShowToolsDropdown] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (toolsRef.current && !toolsRef.current.contains(target)) {
        setShowToolsDropdown(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(target)) {
        setShowAlertsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredAlerts = alerts.filter(
    (a) => a.id !== 'alert_low_voucher_stock' && a.source !== 'voucher'
  );
  const unreadAlerts = filteredAlerts.filter((a) => !a.acknowledged);

  const handleExportPdf = () => {
    setShowToolsDropdown(false);
    ExportService.printExecutivePdfReport({
      totalRevenue,
      activeSessions,
      routerCount,
      currency,
      transactions,
    });
  };

  const handleExportCsv = () => {
    setShowToolsDropdown(false);
    ExportService.exportTransactionsToCsv(transactions);
  };

  const formatBreadcrumb = (tab: string, subTab?: string) => {
    if (tab === 'dashboard') return 'Fleet Overview';
    if (tab === 'fleet') return 'Routers & Adoption';
    if (tab === 'billing') {
      if (subTab === 'transactions') return 'Transaction Ledger';
      if (subTab === 'gateways') return 'Payment Gateways';
      if (subTab === 'plans_vouchers') return 'Plans & Vouchers';
      return 'Billing & Vouchers';
    }
    if (tab === 'network') {
      if (subTab === 'portal') return 'Captive Portal';
      if (subTab === 'leads') return 'Guest Leads';
      if (subTab === 'terminal') return 'Router Terminal';
      if (subTab === 'roaming') return 'Roaming Engine';
      if (subTab === 'bandwidth') return 'Bandwidth & DNS';
      if (subTab === 'sessions') return 'Session Duration';
      if (subTab === 'team') return 'Team Dashboard';
      if (subTab === 'security') return 'Security & Passkeys';
      return 'Network & Security';
    }
    return tab;
  };

  return (
    <header className="h-14 bg-[#13151a] border-b border-[#242731] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 select-none z-30">
      {/* Zone 1: Sidebar Toggle & Clean Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1a1d24] transition-colors cursor-pointer shrink-0"
            title={isSidebarOpen ? 'Hide navigation' : 'Open navigation'}
            aria-label={isSidebarOpen ? 'Hide navigation' : 'Open navigation'}
          >
            {isSidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeft className="w-4 h-4 text-[#f05e17]" />
            )}
          </button>
        )}

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-400 font-medium hidden sm:inline">T-Connect</span>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-white font-semibold truncate">
            {formatBreadcrumb(currentTab, activeSubTab)}
          </span>
        </div>
      </div>

      {/* Zone 2: Minimal Global Search */}
      <div className="relative w-64 lg:w-80 hidden md:block">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search router, MAC, voucher, tx ref..."
          className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#1a1d24] border border-[#242731] rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#f05e17] transition-colors"
        />
      </div>

      {/* Zone 3: Focused Actions (Primary Sync CTA, Tools Menu, Theme, Alerts, Account) */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Primary CTA: One-Click Sync Splash */}
        {onOneClickSyncSplash && (
          <button
            type="button"
            onClick={onOneClickSyncSplash}
            disabled={isSyncingSplash}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#f05e17] hover:bg-[#d94c0b] disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Push the latest Captive Portal, Payment Gateways, and Plans to all adopted routers without disconnecting active guests"
          >
            {isSyncingSplash ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Zap className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isSyncingSplash ? 'Syncing Splash...' : 'One-Click Sync Splash'}
            </span>
            <span className="sm:hidden">Sync</span>
          </button>
        )}

        {/* Secondary Utilities Menu (CSV, PDF, Test Portal, Biometrics, Database) */}
        <div className="relative" ref={toolsRef}>
          <button
            type="button"
            onClick={() => {
              setShowToolsDropdown((prev) => !prev);
              setShowAlertsDropdown(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Exports, Portal Preview, Security & Database Tools"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden lg:inline">Tools</span>
          </button>

          {showToolsDropdown && (
            <div className="absolute right-0 mt-2 w-64 bg-[#13151a] border border-[#242731] rounded-xl shadow-2xl p-2 z-50 space-y-1 text-xs animate-in fade-in zoom-in-95 duration-150">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Reports &amp; Exports
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>Export Ledger (CSV)</span>
                </span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FileDown className="w-3.5 h-3.5 text-[#f05e17]" />
                  <span>Executive Report (PDF)</span>
                </span>
              </button>

              <div className="border-t border-[#242731] my-1 pt-1">
                <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                  System &amp; Preview
                </div>

                {onOpenUserPortal && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsDropdown(false);
                      onOpenUserPortal();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Wifi className="w-3.5 h-3.5 text-[#f05e17]" />
                      <span>Test as Wi-Fi User</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowToolsDropdown(false);
                    onOpenBiometrics();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Fingerprint className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Touch ID / Passkey</span>
                  </span>
                  <span className="text-[11px] text-emerald-500 font-medium">
                    {biometricActive ? 'Active' : 'Setup'}
                  </span>
                </button>

                {isBoss && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsDropdown(false);
                      onOpenDatabaseModal();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Database
                        className={`w-3.5 h-3.5 ${
                          isSupabaseConnected ? 'text-emerald-500' : 'text-slate-400'
                        }`}
                      />
                      <span>Supabase Database</span>
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isSupabaseConnected ? 'text-emerald-500' : 'text-slate-400'
                      }`}
                    >
                      {isSupabaseConnected ? 'Connected' : 'Setup'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Light / Dark Mode Toggle */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title={
              adminTheme === 'dark'
                ? 'Switch to Light Mode (Guest Captive Portal stays unchanged)'
                : 'Switch to Dark Mode (Guest Captive Portal stays unchanged)'
            }
            aria-label={adminTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {adminTheme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-600" />
            )}
          </button>
        )}

        {/* System Alerts Bell */}
        <div className="relative" ref={alertsRef}>
          <button
            type="button"
            onClick={() => {
              setShowAlertsDropdown((prev) => !prev);
              setShowToolsDropdown(false);
            }}
            className="relative p-2 rounded-lg bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="System Alerts"
          >
            <Bell className="w-4 h-4" />
            {unreadAlerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[#f05e17] text-white text-[10px] font-semibold rounded-full flex items-center justify-center tabular-nums">
                {unreadAlerts.length}
              </span>
            )}
          </button>

          {showAlertsDropdown && (
            <div className="absolute right-0 mt-2 w-84 bg-[#13151a] border border-[#242731] rounded-xl shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-[#242731] mb-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#f05e17]" />
                  <span>System Alerts</span>
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {unreadAlerts.length} active
                </span>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredAlerts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No active alerts.
                  </p>
                ) : (
                  filteredAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`p-2.5 rounded-lg text-xs border ${
                        alert.severity === 'critical'
                          ? 'bg-rose-500/10 border-rose-500/20 text-rose-200'
                          : alert.severity === 'warning'
                            ? 'bg-amber-500/10 border-amber-500/20 text-amber-200'
                            : 'bg-[#1a1d24] border-[#242731] text-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          {alert.source === 'voucher' ? (
                            <Ticket className="w-3.5 h-3.5 shrink-0 text-[#f05e17]" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{alert.title}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {alert.timestamp}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                        {alert.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-[#242731]">
                        {alert.source === 'voucher' && onNavigateTab && (
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateTab('billing');
                              setShowAlertsDropdown(false);
                            }}
                            className="text-[11px] font-medium text-[#f05e17] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Ticket className="w-3 h-3" />
                            <span>Restock Vouchers &rarr;</span>
                          </button>
                        )}
                        {!alert.acknowledged && (
                          <button
                            type="button"
                            onClick={() => onAcknowledgeAlert(alert.id)}
                            className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 ml-auto cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Dismiss</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Account Menu */}
        <div className="pl-2 border-l border-[#242731]">
          <UserMenuDropdown
            currentUser={currentUser}
            effectiveRole={effectiveRole}
            onRolePreviewChange={onRolePreviewChange}
            onNavigateTab={onNavigateTab || (() => {})}
            onOpenTeamDashboard={onOpenTeamDashboard}
            onSignOut={onSignOut}
            teamMembersCount={teamMembersCount}
            pendingResetCount={pendingResetCount}
            biometricActive={biometricActive}
            onOpenBiometrics={onOpenBiometrics}
            onOpenInviteTeammates={onOpenInviteTeammates}
          />
        </div>
      </div>
    </header>
  );
};
