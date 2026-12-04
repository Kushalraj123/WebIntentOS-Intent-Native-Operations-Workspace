import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  CreditCard,
  Cpu,
  Database,
  FileSpreadsheet,
  Globe,
  HardDrive,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Network,
  Package,
  Search,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Sun,
  Terminal,
  UserCog,
  Users,
  X,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { BrandLogo } from './BrandLogo';

const NAV_GROUPS = [
  {
    title: 'Intent OS',
    items: [
      { to: '/app', label: 'AI Command', icon: Sparkles },
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/workflows', label: 'Workflows', icon: Activity },
      { to: '/workflow-planner', label: 'Workflow Planner', icon: Zap },
      { to: '/performance', label: 'Performance', icon: BarChart3 },
      { to: '/error-recovery', label: 'Error Recovery', icon: Shield },
    ]
  },
  {
    title: 'Integrations & Automation',
    items: [
      { to: '/integrations', label: 'Integrations', icon: Globe },
      { to: '/agents', label: 'Desktop Agents', icon: Cpu },
      { to: '/app-discovery', label: 'App Discovery', icon: Network },
    ]
  },
  {
    title: 'Commerce Operations',
    items: [
      { to: '/products', label: 'Products', icon: Package },
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/orders', label: 'Orders', icon: ShoppingCart },
      { to: '/payments', label: 'Payments', icon: CreditCard },
      { to: '/inventory', label: 'Inventory', icon: Boxes },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/reports', label: 'Reports', icon: FileSpreadsheet }
    ]
  },
  {
    title: 'Security & Governance',
    items: [
      { to: '/history', label: 'Audit Trail', icon: History },
      { to: '/audit-history', label: 'Audit History', icon: FileSpreadsheet },
      { to: '/users', label: 'Users', icon: UserCog },
      { to: '/permissions', label: 'Permissions', icon: Lock },
      { to: '/settings', label: 'Settings', icon: Settings }
    ]
  }
];

interface SearchResults {
  products: Array<{ productId: string; name: string; price: number }>;
  customers: Array<{ customerId: string; name: string; email: string }>;
  orders: Array<{ orderId: string; customerName: string; status: string }>;
  payments: Array<{ paymentId: string; orderId: string; status: string }>;
}

export const Layout: React.FC = () => {
  const { user, logout, theme, toggleTheme, notifications, clearNotifications } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<SearchResults>(`/governance/search?q=${encodeURIComponent(trimmed)}`)
        .then(setSearchResults)
        .catch(() => setSearchResults(null));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const roleBadgeColor =
    user?.role === 'ADMIN'
      ? 'bg-electric-500/20 text-electric-400 border-electric-500/40'
      : user?.role === 'MANAGER'
      ? 'bg-cyanpulse-500/20 text-cyanpulse-400 border-cyanpulse-500/40'
      : user?.role === 'ANALYST'
      ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';

  const hasAnySearchResult =
    searchResults &&
    (searchResults.products.length > 0 ||
      searchResults.customers.length > 0 ||
      searchResults.orders.length > 0 ||
      searchResults.payments.length > 0);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {/* Sticky Horizontal Topbar + Navigation Strip */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-obsidian-900/90 backdrop-blur-md">
        {/* Tier 1: Brand + Global Search + Profile Actions */}
        <div className="max-w-[1600px] mx-auto h-14 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <NavLink to="/" className="flex items-center gap-2.5 group">
              <BrandLogo size={36} className="shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.28)]" />
              <div className="leading-tight">
                <div className="font-bold text-sm tracking-tight text-slate-900 dark:text-white group-hover:text-electric-400 transition-colors">
                  WebIntentOS
                </div>
                <div className="text-[10px] font-medium text-electric-600 dark:text-cyanpulse-400">
                  Intent-Native Engine
                </div>
              </div>
            </NavLink>
          </div>

          {/* Center Global Search */}
          <div className="flex-1 max-w-lg relative hidden sm:block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Products, Orders, Payments (e.g. PAY-1004, P-1001)..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-electric-500"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-50 max-h-80 overflow-y-auto">
                {!hasAnySearchResult ? (
                  <div className="p-3 text-xs text-slate-500">No matching records found.</div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {searchResults.products.map((p) => (
                      <button
                        key={p.productId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/products');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
                      >
                        <span>
                          <strong className="font-mono text-electric-500">{p.productId}</strong> {p.name}
                        </span>
                        <span className="text-slate-400">₹{p.price.toLocaleString('en-IN')}</span>
                      </button>
                    ))}
                    {searchResults.payments.map((pay) => (
                      <button
                        key={pay.paymentId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/payments');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
                      >
                        <span>
                          <strong className="font-mono text-cyanpulse-400">{pay.paymentId}</strong> Order {pay.orderId}
                        </span>
                        <span className="text-slate-400">{pay.status}</span>
                      </button>
                    ))}
                    {searchResults.orders.map((o) => (
                      <button
                        key={o.orderId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/orders');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
                      >
                        <span>
                          <strong className="font-mono text-emerald-400">{o.orderId}</strong> {o.customerName}
                        </span>
                        <span className="text-slate-400">{o.status}</span>
                      </button>
                    ))}
                    {searchResults.customers.map((c) => (
                      <button
                        key={c.customerId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/customers');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
                      >
                        <span>
                          <strong className="font-mono text-violet-400">{c.customerId}</strong> {c.name}
                        </span>
                        <span className="text-slate-400">{c.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Utilities & User Pill */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={toggleTheme}
              title="Toggle Light / Dark Theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 relative"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-electric-500 text-white text-[9px] flex items-center justify-center font-bold">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">System Notifications</span>
                    <button onClick={clearNotifications} className="text-[11px] text-electric-500 hover:underline">
                      Clear
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="text-xs text-slate-500 py-3 text-center">All caught up.</div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 text-xs">
                          <div className="text-slate-800 dark:text-slate-200">{n.title}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{n.time}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="relative hidden md:block pl-2 ml-1 border-l border-slate-200 dark:border-slate-800">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-obsidian-950/90 border border-slate-200 dark:border-slate-800 hover:border-electric-500/60 transition-all"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-electric-500 to-cyanpulse-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {user?.name
                    ?.split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="text-left leading-tight">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{user?.name}</div>
                  <div className="text-[10px] text-slate-500">{user?.email}</div>
                </div>
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border ${roleBadgeColor}`}>{user?.role}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 z-50 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
                    </div>
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded border shrink-0 ${roleBadgeColor}`}>
                      {user?.role}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] px-1">
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">User ID</div>
                      <div className="font-mono font-semibold text-electric-400">{user?.userId}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">Permissions</div>
                      <div className="font-mono font-semibold text-emerald-400">
                        {user?.permissions?.length ?? 0} granted
                      </div>
                    </div>
                    <div className="col-span-2 p-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">Department</div>
                      <div className="font-medium text-slate-700 dark:text-slate-200">
                        {user?.department || 'Operations'}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                      navigate('/login');
                    }}
                    className="w-full py-2 px-2.5 rounded-lg bg-slate-100 dark:bg-obsidian-950 hover:bg-rose-500/15 hover:text-rose-400 border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Global Search Strip */}
        <div className="sm:hidden px-3 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Products, Orders, Payments..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-electric-500"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-50 max-h-64 overflow-y-auto">
                {!hasAnySearchResult ? (
                  <div className="p-2.5 text-xs text-slate-500">No matching records found.</div>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {searchResults.products.map((p) => (
                      <button
                        key={p.productId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/products');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="font-mono text-electric-500">{p.productId}</strong> {p.name}
                        </span>
                        <span className="text-slate-400 shrink-0">₹{p.price.toLocaleString('en-IN')}</span>
                      </button>
                    ))}
                    {searchResults.payments.map((pay) => (
                      <button
                        key={pay.paymentId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/payments');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="font-mono text-cyanpulse-400">{pay.paymentId}</strong> {pay.orderId}
                        </span>
                        <span className="text-slate-400 shrink-0">{pay.status}</span>
                      </button>
                    ))}
                    {searchResults.orders.map((o) => (
                      <button
                        key={o.orderId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/orders');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="font-mono text-emerald-400">{o.orderId}</strong> {o.customerName}
                        </span>
                        <span className="text-slate-400 shrink-0">{o.status}</span>
                      </button>
                    ))}
                    {searchResults.customers.map((c) => (
                      <button
                        key={c.customerId}
                        onClick={() => {
                          setSearchTerm('');
                          navigate('/customers');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="font-mono text-violet-400">{c.customerId}</strong> {c.name}
                        </span>
                        <span className="text-slate-400 shrink-0 truncate max-w-[120px]">{c.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Tier 2: Horizontal Navigation Bar (All 14 Modules) */}
        <nav className="hidden lg:block border-t border-slate-200/80 dark:border-slate-800/70 bg-slate-50/70 dark:bg-obsidian-950/60">
          <div className="max-w-[1600px] mx-auto px-4 lg:px-6 py-1.5 flex items-center gap-1 overflow-x-auto">
            {NAV_GROUPS.map((group, gIdx) => (
              <React.Fragment key={group.title}>
                {gIdx > 0 && <div className="h-5 w-px bg-slate-300 dark:bg-slate-800 mx-1.5 shrink-0" />}
                <div className="flex items-center gap-1 shrink-0">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/app'}
                        className={({ isActive }) =>
                          `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                            isActive
                              ? 'bg-electric-500/15 text-electric-600 dark:text-electric-400 border border-electric-500/35 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 border border-transparent hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                          }`
                        }
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </React.Fragment>
            ))}
          </div>
        </nav>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 flex flex-col bg-white dark:bg-obsidian-900 border-r border-slate-200 dark:border-slate-800">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandLogo size={32} />
                <span className="font-bold text-sm">WebIntentOS</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/'}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                              isActive
                                ? 'bg-electric-500/15 text-electric-400 border border-electric-500/30'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-800/60'
                            }`
                          }
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2 text-xs">
                <span className="font-semibold">{user?.name}</span>
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border ${roleBadgeColor}`}>{user?.role}</span>
              </div>
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="w-full py-2 rounded-lg bg-slate-100 dark:bg-obsidian-950 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-3 sm:p-4 lg:p-6 max-w-[1600px] w-full mx-auto min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
};
