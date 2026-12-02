import React from 'react';
import {
  LayoutDashboard,
  Radio,
  CreditCard,
  Sliders,
  Database,
  Globe,
  Wifi,
  Home,
  Bus,
  Trophy,
  Trees,
  PanelLeftClose,
  Smartphone,
  UserCheck,
  FileText,
  Ticket,
  Users,
} from 'lucide-react';
import { VerticalType, TeamMember } from '../../types';
import { TConnectLogo } from '../common/TConnectLogo';
import {
  canAccessSidebarTab,
  canAccessNetworkSubTab,
  isUserSuperAdmin,
  isTrueSuperAdminAccount,
} from '../../utils/permissions';

interface SidebarProps {
  currentTab: string;
  activeSubTab?: string;
  onTabChange: (tab: string) => void;
  onNavigateDestination?: (tab: 'dashboard' | 'fleet' | 'billing' | 'network', subTab?: string) => void;
  selectedVertical: VerticalType | 'all';
  onVerticalChange: (v: VerticalType | 'all') => void;
  onlineRouterCount: number;
  totalRouterCount: number;
  isSupabaseConnected: boolean;
  onOpenDatabaseModal: () => void;
  currentUser?: TeamMember;
  effectiveRole?: TeamMember['role'];
  isOpen?: boolean;
  onClose?: () => void;
}

interface NavDestination {
  id: string;
  tab: 'dashboard' | 'fleet' | 'billing' | 'network';
  subTab?: string;
  matchSubTabs?: string[];
  label: string;
  icon: typeof LayoutDashboard;
  visible: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  activeSubTab,
  onTabChange,
  onNavigateDestination,
  selectedVertical,
  onVerticalChange,
  onlineRouterCount,
  totalRouterCount,
  isSupabaseConnected,
  onOpenDatabaseModal,
  currentUser,
  effectiveRole = 'Super Admin',
  isOpen = true,
  onClose,
}) => {
  const isSuperAdmin = isUserSuperAdmin(currentUser, effectiveRole);
  const isBoss = isTrueSuperAdminAccount(currentUser);

  const canDashboard = canAccessSidebarTab(currentUser, 'dashboard', effectiveRole);
  const canFleet = canAccessSidebarTab(currentUser, 'fleet', effectiveRole);
  const canBilling = canAccessSidebarTab(currentUser, 'billing', effectiveRole);
  const canNetwork = canAccessSidebarTab(currentUser, 'network', effectiveRole);

  const canPortal = canNetwork && canAccessNetworkSubTab(currentUser, 'portal', effectiveRole);
  const canLeads = canNetwork && canAccessNetworkSubTab(currentUser, 'leads', effectiveRole);

  const opsSubTabs = (['terminal', 'roaming', 'bandwidth', 'sessions'] as const).filter((sub) =>
    canNetwork && canAccessNetworkSubTab(currentUser, sub, effectiveRole)
  );
  const firstOpsSubTab = opsSubTabs[0];

  const canTeamOrSecurity =
    canNetwork &&
    isBoss &&
    (canAccessNetworkSubTab(currentUser, 'team', effectiveRole) ||
      canAccessNetworkSubTab(currentUser, 'security', effectiveRole));

  const navGroups: Array<{ title: string; items: NavDestination[] }> = [
    {
      title: 'Network',
      items: [
        {
          id: 'overview',
          tab: 'dashboard',
          label: 'Fleet Overview',
          icon: LayoutDashboard,
          visible: canDashboard,
        },
        {
          id: 'fleet',
          tab: 'fleet',
          label: 'Routers & Adoption',
          icon: Radio,
          visible: canFleet,
        },
        {
          id: 'portal',
          tab: 'network',
          subTab: 'portal',
          matchSubTabs: ['portal'],
          label: 'Captive Portal',
          icon: Smartphone,
          visible: canPortal,
        },
        {
          id: 'leads',
          tab: 'network',
          subTab: 'leads',
          matchSubTabs: ['leads'],
          label: 'Guest Leads',
          icon: UserCheck,
          visible: canLeads,
        },
      ],
    },
    {
      title: 'Commerce',
      items: [
        {
          id: 'transactions',
          tab: 'billing',
          subTab: 'transactions',
          matchSubTabs: ['transactions'],
          label: 'Transaction Ledger',
          icon: FileText,
          visible: canBilling,
        },
        {
          id: 'gateways',
          tab: 'billing',
          subTab: 'gateways',
          matchSubTabs: ['gateways'],
          label: 'Payment Gateways',
          icon: CreditCard,
          visible: canBilling,
        },
        {
          id: 'plans_vouchers',
          tab: 'billing',
          subTab: 'plans_vouchers',
          matchSubTabs: ['plans_vouchers'],
          label: 'Plans & Vouchers',
          icon: Ticket,
          visible: canBilling,
        },
      ],
    },
    {
      title: 'Operations',
      items: [
        {
          id: 'network_tools',
          tab: 'network',
          subTab: firstOpsSubTab || 'terminal',
          matchSubTabs: ['terminal', 'roaming', 'bandwidth', 'sessions'],
          label: 'Network Tools',
          icon: Sliders,
          visible: opsSubTabs.length > 0,
        },
        {
          id: 'team_security',
          tab: 'network',
          subTab: 'team',
          matchSubTabs: ['team', 'security'],
          label: 'Team & Security',
          icon: Users,
          visible: canTeamOrSecurity,
        },
      ],
    },
  ];

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.visible),
    }))
    .filter((group) => group.items.length > 0);

  const verticals: Array<{
    id: VerticalType | 'all';
    label: string;
    icon: typeof Globe;
  }> = [
    { id: 'all', label: 'All', icon: Globe },
    { id: 'hotspot', label: 'Hotspots', icon: Wifi },
    { id: 'community', label: 'Villages', icon: Home },
    { id: 'bus', label: 'Buses', icon: Bus },
    { id: 'stadium', label: 'Stadiums', icon: Trophy },
    { id: 'park', label: 'Parks', icon: Trees },
  ];

  const isItemActive = (item: NavDestination) => {
    if (currentTab !== item.tab) return false;
    if (!item.matchSubTabs || item.matchSubTabs.length === 0) return true;
    if (!activeSubTab) {
      // Fallback highlight when sub-tab hasn't mounted yet
      return item.subTab === 'plans_vouchers' || item.subTab === 'portal';
    }
    return item.matchSubTabs.includes(activeSubTab);
  };

  const handleNavClick = (item: NavDestination) => {
    if (onNavigateDestination) {
      onNavigateDestination(item.tab, item.subTab);
    } else {
      onTabChange(item.tab);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && onClose) {
      onClose();
    }
  };

  const handleVerticalClick = (vId: VerticalType | 'all') => {
    onVerticalChange(vId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && onClose) {
      onClose();
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Grandstream × Apple Calm Navigation Rail */}
      <aside className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] lg:static lg:w-60 bg-[#13151a] border-r border-[#242731] flex flex-col justify-between shrink-0 p-4 select-none shadow-2xl lg:shadow-none">
        <div className="space-y-5 overflow-y-auto pr-0.5">
          {/* Brand Identity */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <TConnectLogo withBackground />
              <div className="min-w-0">
                <span className="text-sm font-semibold tracking-tight text-white block leading-tight truncate">
                  T-Connect
                </span>
                <span className="text-[11px] text-slate-400 block leading-tight">
                  Control Tower
                </span>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1a1d24] transition-colors cursor-pointer shrink-0"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Site Scope Filter */}
          <div className="space-y-1.5">
            <div className="px-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Scope</span>
              <span className="text-[10px] text-slate-400 capitalize">
                {selectedVertical === 'all' ? 'All sites' : selectedVertical}
              </span>
            </div>
            <div className="bg-[#1a1d24] p-1 rounded-xl border border-[#242731] grid grid-cols-3 gap-1">
              {verticals.map((v) => {
                const VIcon = v.icon;
                const active = selectedVertical === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleVerticalClick(v.id)}
                    className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#f05e17] text-white shadow-xs'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-[#232732]'
                    }`}
                  >
                    <VIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Grouped Navigation */}
          <nav className="space-y-4" aria-label="Main navigation">
            {visibleGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-2.5 text-[11px] font-medium text-slate-500 tracking-wide">
                  {group.title}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isItemActive(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors text-left cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#1a1d24] text-white font-semibold'
                            : 'text-slate-400 hover:bg-[#1a1d24]/70 hover:text-slate-200 font-medium'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#f05e17]' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Quiet Infrastructure Footer */}
        <div className="pt-3 mt-3 border-t border-[#242731] space-y-2 text-xs">
          {/* Fleet Health Summary */}
          <div className="px-2.5 py-2 rounded-lg bg-[#1a1d24] border border-[#242731] flex items-center justify-between">
            <span className="text-slate-400 font-medium flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  onlineRouterCount > 0
                    ? 'bg-emerald-500'
                    : totalRouterCount > 0
                      ? 'bg-amber-500'
                      : 'bg-slate-500'
                }`}
              />
              <span>Router Fleet</span>
            </span>
            <span className="font-mono font-semibold tabular-nums text-slate-200">
              {onlineRouterCount}/{totalRouterCount}
            </span>
          </div>

          {/* Database Shortcut (Super Admin) or Department Caption */}
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={onOpenDatabaseModal}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1a1d24] border border-transparent hover:border-[#242731] flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 text-slate-300 font-medium truncate">
                <Database
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSupabaseConnected ? 'text-emerald-500' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">
                  {isSupabaseConnected ? 'Database Active' : 'Connect Database'}
                </span>
              </span>
              <span
                className={`text-[11px] font-medium shrink-0 ${
                  isSupabaseConnected ? 'text-emerald-500' : 'text-[#f05e17]'
                }`}
              >
                {isSupabaseConnected ? 'Live' : 'Setup'}
              </span>
            </button>
          ) : (
            <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Department</span>
              <span className="font-medium text-slate-200 truncate max-w-[120px]">
                {currentUser?.department || effectiveRole}
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
