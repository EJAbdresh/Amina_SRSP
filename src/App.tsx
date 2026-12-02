import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronRight,
  Code2,
  Database,
  Gauge,
  Info,
  KeyRound,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Sliders,
  Sun,
  Terminal,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  ConnectionStatus,
  DatabaseSizeInfo,
  MysqlRole,
  MysqlUser,
  NavSection,
  NotificationItem,
  OverviewMetrics,
  QueryHistoryItem,
} from './types/mysql';
import {
  MYSQL_UTILITIES,
  REFERENCE_ACTIVITIES,
  REFERENCE_ROLES,
  REFERENCE_USERS,
  REFERENCE_VARIABLES,
} from './data/mysqlReference';
import { mysqlApi } from './services/api';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { PrivilegesPage } from './pages/PrivilegesPage';
import { RolesPage } from './pages/RolesPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { VariablesPage } from './pages/VariablesPage';
import { SqlEditorPage } from './pages/SqlEditorPage';
import { UtilitiesPage } from './pages/UtilitiesPage';
import { AboutAndConnectionPage } from './pages/AboutAndConnectionPage';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Бақылау тақтасы', icon: LayoutDashboard },
  { id: 'users', label: 'Пайдаланушылар', icon: Users },
  { id: 'privileges', label: 'Қол жеткізу құқықтары', icon: KeyRound },
  { id: 'roles', label: 'Рөлдер', icon: Shield },
  { id: 'resources', label: 'Ресурстарды басқару', icon: Gauge },
  { id: 'variables', label: 'Жүйелік айнымалылар', icon: Sliders },
  { id: 'sql-editor', label: 'SQL редакторы', icon: Code2 },
  { id: 'utilities', label: 'Әкімшілік утилиталар', icon: Terminal },
  { id: 'about', label: 'Жүйе туралы', icon: Info },
];

const STORAGE_KEYS = {
  theme: 'mysql_adminpro_theme',
  collapsed: 'mysql_adminpro_sidebar_collapsed',
  section: 'mysql_adminpro_active_section',
  history: 'mysql_adminpro_sql_history',
  connHint: 'mysql_adminpro_conn_hint',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    readStorage<'dark' | 'light'>(STORAGE_KEYS.theme, 'dark')
  );
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.collapsed, false)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    readStorage<NavSection>(STORAGE_KEYS.section, 'dashboard')
  );

  const [connHint, setConnHint] = useState(() =>
    readStorage<{ host: string; port: number; user: string; database: string }>(
      STORAGE_KEYS.connHint,
      { host: '127.0.0.1', port: 3306, user: 'root', database: '' }
    )
  );

  const [connection, setConnection] = useState<ConnectionStatus>({
    connected: false,
    configured: false,
    host: '',
    port: 3306,
    user: '',
    database: '',
    serverVersion: null,
    error: null,
    errorCode: null,
  });

  const [liveMetrics, setLiveMetrics] = useState<OverviewMetrics | null>(null);
  const [liveDatabases, setLiveDatabases] = useState<DatabaseSizeInfo[] | null>(null);
  const [users, setUsers] = useState<MysqlUser[]>(REFERENCE_USERS);
  const [roles, setRoles] = useState<MysqlRole[]>(REFERENCE_ROLES);
  const [activities, setActivities] = useState<ActivityEvent[]>(REFERENCE_ACTIVITIES);
  const [refreshing, setRefreshing] = useState(false);

  const [sqlHistory, setSqlHistory] = useState<QueryHistoryItem[]>(() =>
    readStorage<QueryHistoryItem[]>(STORAGE_KEYS.history, [])
  );

  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n-1',
      title: 'Жүйе іске қосылды',
      message: 'MySQL AdminPro әкімшілік панелі жұмысқа дайын.',
      timestamp: 'Қазір',
      read: false,
      severity: 'info',
    },
  ]);

  const [toast, setToast] = useState<{ title: string; message: string; severity: string } | null>(
    null
  );

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const profileContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.collapsed, JSON.stringify(collapsed));
  }, [collapsed]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.section, JSON.stringify(activeSection));
  }, [activeSection]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(sqlHistory.slice(0, 30)));
  }, [sqlHistory]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.connHint, JSON.stringify(connHint));
  }, [connHint]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileContainerRef.current && !profileContainerRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pushNotification = useCallback(
    (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
      const item: NotificationItem = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        timestamp: new Date().toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit' }),
        read: false,
        severity,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 20));
      setToast({ title, message, severity });
      window.setTimeout(() => {
        setToast((cur) => (cur?.title === title && cur?.message === message ? null : cur));
      }, 3600);
    },
    []
  );

  const logActivity = useCallback(
    (type: ActivityEvent['type'], title: string, detail: string) => {
      const entry: ActivityEvent = {
        id: `act-${Date.now()}`,
        type,
        title,
        detail,
        actor: connection.connected && connection.user ? `${connection.user}@${connection.host}` : 'admin@console',
        timestamp: new Date().toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit' }),
        source: connection.connected ? 'live' : 'session',
      };
      setActivities((prev) => [entry, ...prev].slice(0, 15));
    },
    [connection.connected, connection.user, connection.host]
  );

  const refreshUsers = useCallback(async () => {
    const res = await mysqlApi.getUsers();
    if (res.ok && Array.isArray(res.data.users)) {
      setUsers(res.data.users as MysqlUser[]);
    }
  }, []);

  const refreshRoles = useCallback(async () => {
    const res = await mysqlApi.getRoles();
    if (res.ok && Array.isArray(res.data.roles)) {
      const serverRoles = res.data.roles as Array<{ name: string; host: string; members: string[] }>;
      setRoles((prev) => {
        const refMap = new Map(prev.map((r) => [r.name, r]));
        return serverRoles.map((sr) => ({
          name: sr.name,
          host: sr.host,
          description: refMap.get(sr.name)?.description ?? 'MySQL серверіндегі пайдаланушы рөлі.',
          privileges: refMap.get(sr.name)?.privileges ?? ['SHOW GRANTS арқылы тексеріңіз'],
          members: sr.members,
        }));
      });
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const ov = await mysqlApi.getOverview();
      const data = ov.data as unknown as ConnectionStatus & {
        metrics?: OverviewMetrics;
        databases?: DatabaseSizeInfo[];
      };

      setConnection({
        connected: Boolean(data.connected),
        configured: Boolean(data.configured),
        host: data.host ?? '',
        port: data.port ?? 3306,
        user: data.user ?? '',
        database: data.database ?? '',
        serverVersion: data.serverVersion ?? null,
        error: data.error ?? null,
        errorCode: data.errorCode ?? null,
      });

      if (data.connected && data.metrics) {
        setLiveMetrics(data.metrics);
        setLiveDatabases(data.databases ?? []);
        await Promise.all([refreshUsers(), refreshRoles()]);
      } else {
        setLiveMetrics(null);
        setLiveDatabases(null);
        setUsers(REFERENCE_USERS);
        setRoles(REFERENCE_ROLES);
      }
    } catch {
      // Backend unavailable edge case
    } finally {
      setRefreshing(false);
    }
  }, [refreshRoles, refreshUsers]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const quickSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; category: string; section: NavSection }> = [];

    for (const nav of NAV_ITEMS) {
      if (nav.label.toLowerCase().includes(q)) {
        results.push({ label: nav.label, category: 'Бөлім', section: nav.id });
      }
    }
    for (const u of users) {
      if (u.username.toLowerCase().includes(q) || u.host.toLowerCase().includes(q)) {
        results.push({ label: `${u.username}@${u.host}`, category: 'Пайдаланушы', section: 'users' });
      }
    }
    for (const v of REFERENCE_VARIABLES) {
      if (v.name.toLowerCase().includes(q)) {
        results.push({ label: v.name, category: 'Айнымалы', section: 'variables' });
      }
    }
    for (const util of MYSQL_UTILITIES) {
      if (util.command.toLowerCase().includes(q) || util.subtitle.toLowerCase().includes(q)) {
        results.push({ label: `${util.command} — ${util.subtitle}`, category: 'Утилита', section: 'utilities' });
      }
    }
    return results.slice(0, 8);
  }, [globalSearch, users]);

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    setSearchFocused(false);
    setProfileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#101318] text-slate-900 dark:text-slate-100">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Persistent Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen flex flex-col border-r border-slate-200 dark:border-[#222834] bg-white dark:bg-[#171B22] transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-64'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Logo & Name */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-[#222834] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-600/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4 text-sky-500" />
            </div>
            {!collapsed && (
              <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                MySQL AdminPro
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Мәзірді жабу"
            className="lg:hidden p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E242E] border border-transparent'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-500' : ''}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Connection Summary */}
        <div className="p-3 border-t border-slate-200 dark:border-[#222834] shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('about')}
            className={`w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E242E] transition-colors text-left ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#222834] flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-sky-500" />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {connection.connected ? `${connection.user}@${connection.host}` : 'Жүйе әкімшісі'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {connection.connected ? 'Серверге қосылған' : 'Қосылым баптаулары'}
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-[#222834] bg-white/90 dark:bg-[#101318]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Collapse + Breadcrumb & Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Мәзірді ашу"
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E242E]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label="Бүйірлік тақтаны жинау"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E242E] transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hidden sm:inline whitespace-nowrap"
              >
                MySQL AdminPro
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavItem.label}
              </span>
            </div>
          </div>

          {/* Right: Search, Notifications, Theme Toggle, Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Global Search */}
            <div ref={searchContainerRef} className="relative hidden md:block w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Жылдам іздеу..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#171B22] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />

              {searchFocused && quickSearchResults.length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] shadow-xl overflow-hidden z-50">
                  <div className="divide-y divide-slate-200 dark:divide-[#242A35]">
                    {quickSearchResults.map((res, idx) => (
                      <button
                        key={`${res.section}-${res.label}-${idx}`}
                        type="button"
                        onClick={() => {
                          navigateTo(res.section);
                          setGlobalSearch('');
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#1E242E] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                          {res.label}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">{res.category}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label="Хабарландырулар"
                className="relative p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E242E] transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-sky-500" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] shadow-xl overflow-hidden z-50">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-[#242A35]">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Хабарландырулар ({unreadCount})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                      }
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Барлығын оқылды деу
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-[#242A35]">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() =>
                          setNotifications((prev) =>
                            prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                          )
                        }
                        className={`px-4 py-3 text-xs cursor-pointer transition-colors ${
                          n.read
                            ? 'opacity-70'
                            : 'bg-sky-500/5 hover:bg-sky-500/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {n.timestamp}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-500 dark:text-slate-400 leading-snug">
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Тақырыпты ауыстыру"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E242E] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* User Profile Menu */}
            <div ref={profileContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen(!profileOpen)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#171B22] hover:bg-slate-100 dark:hover:bg-[#1E242E] text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 text-sky-500" />
                <span className="hidden sm:inline text-slate-800 dark:text-slate-200">
                  {connection.connected ? connection.user : 'Әкімші'}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] shadow-xl overflow-hidden z-50 py-1 text-xs">
                  <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#242A35]">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      ДҚ әкімшісі
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {connection.connected
                        ? `${connection.user}@${connection.host}:${connection.port}`
                        : 'Серверге қосылмаған'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('about')}
                    className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E242E]"
                  >
                    Қосылым баптаулары
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('sql-editor')}
                    className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E242E]"
                  >
                    SQL редакторы
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTheme(theme === 'dark' ? 'light' : 'dark');
                      setProfileOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E242E]"
                  >
                    {theme === 'dark' ? 'Жарық режимге ауысу' : 'Қараңғы режимге ауысу'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardPage
              connection={connection}
              liveMetrics={liveMetrics}
              liveDatabases={liveDatabases}
              activities={activities}
              onRefresh={refreshAll}
              refreshing={refreshing}
              onNavigate={navigateTo}
            />
          )}

          {activeSection === 'users' && (
            <UsersPage
              connection={connection}
              users={users}
              availableRoles={roles.map((r) => r.name)}
              onRefreshUsers={refreshUsers}
              onLogActivity={logActivity}
              onNotify={pushNotification}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'privileges' && (
            <PrivilegesPage
              connection={connection}
              users={users}
              onLogActivity={logActivity}
              onNotify={pushNotification}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'roles' && (
            <RolesPage
              connection={connection}
              roles={roles}
              users={users}
              onRefreshRoles={refreshRoles}
              onUpdateLocalRoles={setRoles}
              onLogActivity={logActivity}
              onNotify={pushNotification}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'resources' && (
            <ResourcesPage
              connection={connection}
              users={users}
              onRefreshUsers={refreshUsers}
              onLogActivity={logActivity}
              onNotify={pushNotification}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'variables' && (
            <VariablesPage
              connection={connection}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'sql-editor' && (
            <SqlEditorPage
              connection={connection}
              theme={theme}
              history={sqlHistory}
              onAddHistory={(item) => setSqlHistory((prev) => [item, ...prev].slice(0, 30))}
              onLogActivity={logActivity}
              onOpenConnectionSettings={() => navigateTo('about')}
            />
          )}

          {activeSection === 'utilities' && (
            <UtilitiesPage onNotify={pushNotification} />
          )}

          {activeSection === 'about' && (
            <AboutAndConnectionPage
              connection={connection}
              savedHint={connHint}
              onUpdateHint={setConnHint}
              onConnectionChanged={refreshAll}
              onLogActivity={logActivity}
              onNotify={pushNotification}
            />
          )}
        </main>
      </div>

      {/* Subtle Bottom-Right Action Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] px-4 py-3 shadow-xl text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">{toast.title}</div>
          <div className="mt-0.5 text-slate-500 dark:text-slate-400 break-words">{toast.message}</div>
        </div>
      )}
    </div>
  );
}
