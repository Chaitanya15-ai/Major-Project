import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Bell,
  Box,
  CalendarClock,
  CheckSquare,
  Cpu,
  Factory,
  FileText,
  Flame,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Recycle,
  Shield,
  Sparkles,
  TrendingUp,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { UserRole, WorkspaceData } from './types.ts';
import SignInView from './components/SignInView.tsx';
import RoleDashboards from './components/RoleDashboards.tsx';
import ApprovalCentre from './components/ApprovalCentre.tsx';
import DigitalTwin3D from './components/DigitalTwin3D.tsx';
import IntelligenceModules from './components/IntelligenceModules.tsx';
import OperationsModules from './components/OperationsModules.tsx';
import { StatusText } from './components/StatusText.tsx';

interface NavItem {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Core Workspace',
    items: [
      { id: 'overview', label: 'Role Cockpit', icon: LayoutDashboard },
      { id: 'twin', label: '3D Plant Digital Twin', icon: Box },
      { id: 'approvals', label: 'Approval Centre', icon: CheckSquare },
    ],
  },
  {
    title: 'Intelligence (01–08)',
    items: [
      { id: 'quality', label: '01. Quality & SHAP', icon: Cpu },
      { id: 'energy', label: '02. Energy Intensity', icon: Zap },
      { id: 'forecast', label: '03. Demand Forecast', icon: TrendingUp },
      { id: 'furnace_health', label: '04. Furnace Health', icon: Flame },
      { id: 'waste_vision', label: '05–06. Waste Vision', icon: Recycle },
      { id: 'sustainability', label: '07. Sustainability', icon: Leaf },
      { id: 'genai_sop', label: '08. SOP Assistant', icon: Sparkles },
    ],
  },
  {
    title: 'Operations (09–13)',
    items: [
      { id: 'scheduling', label: '09. Scheduling', icon: CalendarClock },
      { id: 'maintenance', label: '10. Maintenance', icon: Wrench },
      { id: 'capa', label: '11. CAPA Register', icon: AlertTriangle },
      { id: 'waste_logistics', label: '12. Waste Logistics', icon: Truck },
      { id: 'safety', label: '13. Worker Safety', icon: Shield },
      {
        id: 'governance',
        label: 'Audit & Personnel',
        icon: FileText,
        roles: ['approver', 'admin'],
      },
    ],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  worker: 'Worker',
  approver: 'Approver / Reviewer',
  admin: 'Administrator',
};

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signInBusy, setSignInBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState('overview');
  const [selectedMachineCode, setSelectedMachineCode] = useState<string | null>('HTF-02');
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleSwitchBusy, setRoleSwitchBusy] = useState(false);

  const fetchWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const res = await authFetch('/api/workspace');
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to load workspace');
      }
      setWorkspace(body);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        void fetchWorkspace();
      } else {
        setWorkspace(null);
      }
    });
    return () => unsub();
  }, [fetchWorkspace]);

  const handleSignIn = async () => {
    setSignInBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSignInBusy(false);
    }
  };

  const handleRoleSwitch = async (nextRole: UserRole) => {
    if (!workspace || nextRole === workspace.user.role) return;
    setRoleSwitchBusy(true);
    try {
      const res = await authFetch('/api/auth/switch-role', {
        method: 'POST',
        body: JSON.stringify({ role: nextRole }),
      });
      if (res.ok) {
        setActiveTab(nextRole === 'approver' ? 'approvals' : 'overview');
        await fetchWorkspace();
      }
    } finally {
      setRoleSwitchBusy(false);
    }
  };

  const handleApprovalDecide = async (
    requestId: number,
    decision: 'approved' | 'rejected' | 'send_back',
    comment: string,
    isOverride: boolean,
  ) => {
    const res = await authFetch(`/api/approvals/${requestId}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment, isOverride }),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error || 'Approval action failed.');
    }
    await fetchWorkspace();
  };

  const handleWorkerRepairSubmit = async (
    orderId: number,
    workerFindings: string,
    repairEvidence: string,
  ) => {
    const res = await authFetch(`/api/maintenance/${orderId}/worker-update`, {
      method: 'PATCH',
      body: JSON.stringify({ workerFindings, repairEvidence }),
    });
    if (res.ok) {
      await fetchWorkspace();
    }
  };

  const handleMarkNotificationsRead = async () => {
    await authFetch('/api/notifications/mark-read', { method: 'POST' });
    await fetchWorkspace();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Initializing Udyog Sarathi...
      </div>
    );
  }

  if (!fbUser) {
    return <SignInView onSignIn={handleSignIn} loading={signInBusy} error={authError} />;
  }

  if (loadingWorkspace && !workspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading plant workspace from PostgreSQL...
      </div>
    );
  }

  if (workspaceError && !workspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Workspace Connection Error</h2>
          <p className="text-sm text-red-700">{workspaceError}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => void fetchWorkspace()}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  const { user } = workspace;
  const pendingApprovalCount = workspace.approvalRequests.filter(
    (r) => r.status === 'pending',
  ).length;
  const unreadNotifCount = workspace.notifications.filter(
    (n) => !n.readBy.includes(user.uid),
  ).length;

  const activeNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ?? 'Role Cockpit';

  const selectedMachine =
    workspace.machines.find((m) => m.code === selectedMachineCode) ?? workspace.machines[0];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between py-4 px-3 overflow-y-auto">
      <div className="space-y-5">
        <div className="px-2 flex items-center justify-between">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Factory className="h-5 w-5 text-blue-700 shrink-0" />
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              Udyog Sarathi
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(user.role),
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 text-[11px] font-medium text-slate-400">{group.title}</div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'approvals' && pendingApprovalCount > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                        {pendingApprovalCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="mt-6 border-t border-slate-200 pt-3 px-2 space-y-1 text-xs">
        <div className="font-semibold text-slate-900 truncate">{user.name}</div>
        <div className="text-slate-500 truncate">
          {ROLE_LABELS[user.role]} · {user.department}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 bg-white border-r border-slate-200 h-full">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md border border-slate-200 p-1.5 text-slate-600"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Udyog Sarathi</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.isPlantOwner && (
              <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                <span className="text-[11px] text-slate-500 hidden md:inline whitespace-nowrap">
                  Role View:
                </span>
                <select
                  aria-label="Switch Role View"
                  disabled={roleSwitchBusy}
                  value={user.role}
                  onChange={(e) => void handleRoleSwitch(e.target.value as UserRole)}
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                >
                  <option value="worker">Worker</option>
                  <option value="approver">Approver / Reviewer</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            )}

            {/* Notifications Drawer Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{unreadNotifCount}</span>
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg border border-slate-200 bg-white shadow-lg p-4 space-y-3 z-50">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Notifications ({ROLE_LABELS[user.role]})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationsRead()}
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {workspace.notifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                          <StatusText
                            status={
                              n.severity === 'critical'
                                ? 'critical'
                                : n.severity === 'warning'
                                  ? 'warning'
                                  : 'operational'
                            }
                          />
                        </div>
                        <p className="text-xs text-slate-600">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {activeTab === 'overview' && (
            <RoleDashboards
              data={workspace}
              onNavigate={setActiveTab}
              onSubmitRepair={handleWorkerRepairSubmit}
            />
          )}

          {activeTab === 'twin' && (
            <div className="space-y-6">
              <DigitalTwin3D
                machines={workspace.machines}
                selectedCode={selectedMachineCode}
                onSelectMachine={(code) => setSelectedMachineCode(code)}
              />

              {selectedMachine && (
                <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {selectedMachine.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedMachine.department}</span>
                      <span aria-hidden="true">·</span>
                      <StatusText status={selectedMachine.status} />
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {selectedMachine.name}
                    </h3>
                    <p className="text-xs text-slate-600">{selectedMachine.anomalyReason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 text-xs">
                    <div>
                      <div className="text-slate-500">Temperature</div>
                      <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                        {selectedMachine.currentTempC}°C
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Vibration</div>
                      <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                        {selectedMachine.vibrationMmS} mm/s
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Health Index</div>
                      <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                        {selectedMachine.healthScore}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('furnace_health')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Open Telemetry</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'approvals' && (
            <ApprovalCentre
              user={workspace.user}
              requests={workspace.approvalRequests}
              onDecide={handleApprovalDecide}
            />
          )}

          {[
            'quality',
            'energy',
            'forecast',
            'furnace_health',
            'waste_vision',
            'sustainability',
            'genai_sop',
          ].includes(activeTab) && (
            <IntelligenceModules
              activeTab={activeTab}
              data={workspace}
              onRefresh={fetchWorkspace}
            />
          )}

          {[
            'scheduling',
            'maintenance',
            'capa',
            'waste_logistics',
            'safety',
            'governance',
          ].includes(activeTab) && (
            <OperationsModules
              activeTab={activeTab}
              data={workspace}
              onRefresh={fetchWorkspace}
            />
          )}
        </main>
      </div>
    </div>
  );
}
