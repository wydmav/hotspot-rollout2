import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  UserPlus,
  LogOut,
  ChevronDown,
  Fingerprint,
  CheckCircle2,
  Eye,
  Settings,
  Building,
  Check,
  X,
} from 'lucide-react';
import { TeamMember } from '../../types';
import { isTrueSuperAdminAccount, formatLastLogin } from '../../utils/permissions';

interface UserMenuDropdownProps {
  currentUser: TeamMember;
  effectiveRole: TeamMember['role'];
  onRolePreviewChange: (role: TeamMember['role']) => void;
  onNavigateTab: (tab: string) => void;
  onOpenTeamDashboard?: () => void;
  onSignOut: () => void;
  teamMembersCount: number;
  pendingResetCount: number;
  biometricActive?: boolean;
  onOpenBiometrics?: () => void;
  onOpenInviteTeammates?: () => void;
}

export const UserMenuDropdown: React.FC<UserMenuDropdownProps> = ({
  currentUser,
  effectiveRole,
  onRolePreviewChange,
  onNavigateTab,
  onOpenTeamDashboard,
  onSignOut,
  teamMembersCount,
  pendingResetCount,
  biometricActive = true,
  onOpenBiometrics,
  onOpenInviteTeammates,
}) => {
  const isBoss = isTrueSuperAdminAccount(currentUser);
  const [isOpen, setIsOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; right: number }>({
    top: 0,
    right: 0,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setDropdownPosition({
        top: rect.bottom + 8,
        right: Math.max(16, window.innerWidth - rect.right),
      });
    }
  }, []);

  const handleToggle = () => {
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen(!isOpen);
  };

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const rolesList: Array<{
    role: TeamMember['role'];
    label: string;
    description: string;
  }> = [
    {
      role: 'Owner',
      label: 'Owner',
      description: 'Master access & cross-role preview',
    },
    {
      role: 'Super Admin',
      label: 'Super Admin',
      description: 'Full fleet, billing, gateways & team access',
    },
    {
      role: 'Collaborator',
      label: 'Collaborator',
      description: 'Captive portal design & campaign assets',
    },
    {
      role: 'Finance',
      label: 'Finance',
      description: 'Ledger, vouchers & payment gateways',
    },
    {
      role: 'Tech',
      label: 'Tech',
      description: 'Routers, topology & adoption workflows',
    },
  ];

  const initials = currentUser.name
    ? currentUser.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'TC';

  return (
    <>
      {/* Minimal Header Account Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="relative flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#1a1d24] hover:bg-[#232732] border border-[#242731] text-left transition-colors cursor-pointer select-none whitespace-nowrap shrink-0"
      >
        <div className="w-7 h-7 rounded-full bg-[#f05e17] text-white font-semibold flex items-center justify-center text-xs shrink-0">
          {initials}
        </div>

        <div className="hidden md:block min-w-0 pr-0.5">
          <div className="text-xs font-semibold text-white truncate leading-tight max-w-[130px]">
            {currentUser.name}
          </div>
          <div className="text-[11px] text-slate-400 truncate leading-tight max-w-[130px]">
            {currentUser.department || currentUser.role}
          </div>
        </div>

        {isBoss && pendingResetCount > 0 && (
          <span className="w-2 h-2 rounded-full bg-[#f05e17] absolute top-1 right-1.5" />
        )}

        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {/* Portal-Based Floating Account Menu */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            role="menu"
            aria-label="User Account Menu"
            style={{
              position: 'fixed',
              top: `${dropdownPosition.top}px`,
              right: `${dropdownPosition.right}px`,
              zIndex: 9999,
            }}
            className="w-80 max-w-[calc(100vw-32px)] bg-[#13151a] border border-[#242731] rounded-xl shadow-2xl p-3 text-xs space-y-3 animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Account Summary */}
            <div className="p-3 bg-[#1a1d24] rounded-lg border border-[#242731] space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#f05e17] text-white font-semibold flex items-center justify-center text-xs shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm leading-snug truncate">
                      {currentUser.name}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate select-all">
                      {currentUser.email}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-300 shrink-0">
                  {currentUser.department || currentUser.role}
                </span>
              </div>

              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-2 border-t border-[#242731]">
                <span className="flex items-center gap-1.5 truncate">
                  <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>T-Connect Primary</span>
                </span>
                <span className="shrink-0">Maseru, LS</span>
              </div>
            </div>

            {/* Menu Actions */}
            <div className="space-y-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  setShowProfileModal(true);
                }}
                className="w-full px-3 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-slate-400" />
                  <div>
                    <span className="font-medium block">Profile Settings</span>
                    <span className="text-[11px] text-slate-400 block">
                      Account identity &amp; session info
                    </span>
                  </div>
                </div>
              </button>

              {isBoss && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    if (onOpenTeamDashboard) {
                      onOpenTeamDashboard();
                    } else {
                      onNavigateTab('network');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-slate-400" />
                    <div>
                      <span className="font-medium block">Team Dashboard</span>
                      <span className="text-[11px] text-slate-400 block">
                        Staff, permissions &amp; activity log
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                    <span>{teamMembersCount}</span>
                    {pendingResetCount > 0 && (
                      <span className="text-amber-400 font-medium">
                        · {pendingResetCount} reset
                      </span>
                    )}
                  </div>
                </button>
              )}

              {isBoss && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    if (onOpenInviteTeammates) {
                      onOpenInviteTeammates();
                    } else if (onOpenTeamDashboard) {
                      onOpenTeamDashboard();
                    } else {
                      onNavigateTab('network');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <UserPlus className="w-4 h-4 text-[#f05e17]" />
                    <div>
                      <span className="font-medium block text-white">Invite Teammates</span>
                      <span className="text-[11px] text-slate-400 block">
                        Department &amp; tab access
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#f05e17] font-medium">Invite</span>
                </button>
              )}

              {onOpenBiometrics && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenBiometrics();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-[#1a1d24] text-left flex items-center justify-between text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Fingerprint className="w-4 h-4 text-emerald-500" />
                    <div>
                      <span className="font-medium block">Passkey Hardware MFA</span>
                      <span className="text-[11px] text-slate-400 block">
                        Touch ID / FIDO2 session
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] text-emerald-500 font-medium">
                    {biometricActive ? 'Active' : 'Setup'}
                  </span>
                </button>
              )}
            </div>

            {/* Role Preview Switcher (Super Admin) */}
            {isBoss && (
              <div className="pt-2.5 border-t border-[#242731] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <span className="flex items-center gap-1.5 font-medium text-slate-300">
                    <Eye className="w-3.5 h-3.5 text-[#f05e17]" />
                    <span>Preview Department</span>
                  </span>
                  <span>{effectiveRole}</span>
                </div>
                <div className="space-y-1">
                  {rolesList.map((r) => {
                    const isSelected = effectiveRole === r.role;
                    return (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => {
                          onRolePreviewChange(r.role);
                          setIsOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1a1d24] text-white font-semibold border border-[#f05e17]/40'
                            : 'hover:bg-[#1a1d24] text-slate-300 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="leading-snug">{r.label}</div>
                          <div className="text-[11px] text-slate-400 truncate font-normal">
                            {r.description}
                          </div>
                        </div>
                        <div className="shrink-0">
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5 text-[#f05e17]" />
                          ) : (
                            <div className="w-3 h-3 rounded-full border border-slate-500/50" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sign Out */}
            <div className="pt-2 border-t border-[#242731]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onSignOut();
                }}
                className="w-full px-3 py-2 rounded-lg hover:bg-rose-500/10 text-rose-400 font-medium flex items-center justify-center gap-2 transition-colors text-xs cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Profile Settings Modal */}
      {showProfileModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-[10000]">
            <div className="bg-[#13151a] border border-[#242731] rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#242731]">
                <div className="flex items-center gap-2 text-white font-semibold text-sm">
                  <Settings className="w-4 h-4 text-[#f05e17]" />
                  <span>Profile Settings</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#1a1d24] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 bg-[#1a1d24] rounded-xl border border-[#242731] flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-full bg-[#f05e17] text-white font-semibold flex items-center justify-center text-base shrink-0">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white text-sm truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-slate-400 text-xs font-mono truncate">
                    {currentUser.email}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px]">
                    <span className="font-medium text-[#f05e17]">{currentUser.role}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-emerald-500 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>MFA Active</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-slate-400 text-[11px] font-medium block">
                    Primary Tenant Scope
                  </label>
                  <input
                    type="text"
                    disabled
                    value="T-Connect Cloud Network · Lesotho (Maseru Hub)"
                    className="w-full px-3 py-2 bg-[#1a1d24] border border-[#242731] rounded-lg text-slate-300 text-xs disabled:opacity-80"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 text-[11px] font-medium block">
                    Administrative Contact Email
                  </label>
                  <input
                    type="email"
                    disabled
                    value={currentUser.email}
                    className="w-full px-3 py-2 bg-[#1a1d24] border border-[#242731] rounded-lg text-slate-300 font-mono text-xs disabled:opacity-80"
                  />
                </div>

                <div className="p-3 bg-[#1a1d24] rounded-xl border border-[#242731] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Last Login</span>
                    <span className="text-slate-200 font-mono">
                      {formatLastLogin(currentUser.lastLoginAt).relative}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Department</span>
                    <span className="text-slate-200 font-medium">
                      {currentUser.department || currentUser.role}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Session Timeout</span>
                    <span className="text-slate-200">2 hours idle</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#242731] flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 bg-[#f05e17] hover:bg-[#d94c0b] text-white font-medium rounded-lg text-xs transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
