import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Edit3,
  Eye,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  AccountStatus,
  AuthPlugin,
  ConnectionStatus,
  MysqlUser,
  PasswordExpiry,
} from '../types/mysql';
import { mysqlApi } from '../services/api';
import { Modal } from '../components/Modal';
import { SqlPreviewBox } from '../components/SqlPreviewBox';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface UsersPageProps {
  connection: ConnectionStatus;
  users: MysqlUser[];
  availableRoles: string[];
  onRefreshUsers: () => Promise<void>;
  onLogActivity: (type: 'user', title: string, detail: string) => void;
  onNotify: (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenConnectionSettings: () => void;
}

type SortKey = 'username' | 'host' | 'plugin' | 'status';

interface UserFormState {
  username: string;
  host: string;
  password: string;
  plugin: AuthPlugin;
  status: AccountStatus;
  passwordExpiry: PasswordExpiry;
}

const DEFAULT_FORM: UserFormState = {
  username: '',
  host: 'localhost',
  password: '',
  plugin: 'caching_sha2_password',
  status: 'active',
  passwordExpiry: 'default',
};

export function UsersPage({
  connection,
  users,
  availableRoles,
  onRefreshUsers,
  onLogActivity,
  onNotify,
  onOpenConnectionSettings,
}: UsersPageProps) {
  const [search, setSearch] = useState('');
  const [pluginFilter, setPluginFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('username');
  const [sortAsc, setSortAsc] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<MysqlUser | null>(null);
  const [viewUser, setViewUser] = useState<MysqlUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MysqlUser | null>(null);
  const [form, setForm] = useState<UserFormState>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (pluginFilter !== 'all' && u.plugin !== pluginFilter) return false;
        if (statusFilter !== 'all' && u.status !== statusFilter) return false;
        if (q) {
          return (
            u.username.toLowerCase().includes(q) ||
            u.host.toLowerCase().includes(q) ||
            u.roles.some((r) => r.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey].toLowerCase();
        const bv = b[sortKey].toLowerCase();
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
  }, [users, search, pluginFilter, statusFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const buildCreateSql = (f: UserFormState) => {
    const uname = f.username.trim() || 'new_user';
    const host = f.host.trim() || 'localhost';
    const pwdMask = f.password ? "'••••••••'" : "'<құпиясөз>'";
    const expiryClause =
      f.passwordExpiry === 'immediate'
        ? 'PASSWORD EXPIRE'
        : f.passwordExpiry === 'never'
          ? 'PASSWORD EXPIRE NEVER'
          : f.passwordExpiry === '90days'
            ? 'PASSWORD EXPIRE INTERVAL 90 DAY'
            : 'PASSWORD EXPIRE DEFAULT';
    const lockClause = f.status === 'locked' ? 'ACCOUNT LOCK' : 'ACCOUNT UNLOCK';
    return `CREATE USER '${uname}'@'${host}'\n  IDENTIFIED WITH ${f.plugin} BY ${pwdMask}\n  ${expiryClause}\n  ${lockClause};`;
  };

  const buildEditSql = (orig: MysqlUser, f: UserFormState) => {
    const parts: string[] = [];
    const uname = f.username.trim() || orig.username;
    const host = f.host.trim() || orig.host;
    if (uname !== orig.username || host !== orig.host) {
      parts.push(`RENAME USER '${orig.username}'@'${orig.host}' TO '${uname}'@'${host}';`);
    }
    const alterClauses: string[] = [];
    if (f.password) {
      alterClauses.push(`IDENTIFIED WITH ${f.plugin} BY '••••••••'`);
    }
    if (f.passwordExpiry === 'immediate') alterClauses.push('PASSWORD EXPIRE');
    else if (f.passwordExpiry === 'never') alterClauses.push('PASSWORD EXPIRE NEVER');
    else if (f.passwordExpiry === '90days') alterClauses.push('PASSWORD EXPIRE INTERVAL 90 DAY');
    alterClauses.push(f.status === 'locked' ? 'ACCOUNT LOCK' : 'ACCOUNT UNLOCK');
    parts.push(`ALTER USER '${uname}'@'${host}'\n  ${alterClauses.join('\n  ')};`);
    return parts.join('\n\n');
  };

  const openCreateModal = () => {
    setForm(DEFAULT_FORM);
    setFormError(null);
    setCreateOpen(true);
  };

  const openEditModal = (u: MysqlUser) => {
    setForm({
      username: u.username,
      host: u.host,
      password: '',
      plugin: (u.plugin as AuthPlugin) || 'caching_sha2_password',
      status: u.status,
      passwordExpiry: u.passwordExpiryPolicy ?? (u.passwordExpired ? 'immediate' : 'default'),
    });
    setFormError(null);
    setEditUser(u);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.username.trim()) {
      setFormError('Пайдаланушы атын енгізіңіз.');
      return;
    }
    if (!connection.connected) {
      setFormError('MySQL серверіне қосылым жоқ. Пәрменді орындау үшін алдымен серверге қосылыңыз.');
      onNotify('Сервер қосылмаған', 'Пайдаланушы құру SQL пәрменін көшіруге дайын, бірақ серверге қосылмаған.', 'warning');
      return;
    }

    setSubmitting(true);
    const res = await mysqlApi.createUser({
      username: form.username.trim(),
      host: form.host.trim() || 'localhost',
      password: form.password,
      plugin: form.plugin,
      status: form.status,
      passwordExpire: form.passwordExpiry,
    });
    setSubmitting(false);

    if (res.ok && res.data.success) {
      onNotify('Пайдаланушы қосылды', res.data.message || 'Жаңа тіркелгі сәтті құрылды.', 'success');
      onLogActivity('user', 'Пайдаланушы қосылды', `CREATE USER '${form.username.trim()}'@'${form.host.trim()}'`);
      setCreateOpen(false);
      await onRefreshUsers();
    } else {
      setFormError(res.data.error || 'Пайдаланушы құру кезінде қате орын алды.');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setFormError(null);
    if (!connection.connected) {
      setFormError('MySQL серверіне қосылым жоқ. Өзгерістерді серверде орындау үшін қосылым орнатыңыз.');
      return;
    }

    setSubmitting(true);
    const res = await mysqlApi.updateUser({
      originalUsername: editUser.username,
      originalHost: editUser.host,
      username: form.username.trim(),
      host: form.host.trim(),
      password: form.password,
      plugin: form.plugin,
      status: form.status,
      passwordExpire: form.passwordExpiry,
    });
    setSubmitting(false);

    if (res.ok && res.data.success) {
      onNotify('Пайдаланушы жаңартылды', res.data.message || 'Параметрлер сәтті сақталды.', 'success');
      onLogActivity('user', 'Пайдаланушы жаңартылды', `ALTER USER '${form.username.trim()}'@'${form.host.trim()}'`);
      setEditUser(null);
      await onRefreshUsers();
    } else {
      setFormError(res.data.error || 'Жаңарту кезінде қате орын алды.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    if (!connection.connected) {
      setFormError('MySQL серверіне қосылым жоқ. Тіркелгіні серверден жою үшін алдымен қосылыңыз.');
      return;
    }
    setSubmitting(true);
    const res = await mysqlApi.deleteUser({
      username: deleteTarget.username,
      host: deleteTarget.host,
    });
    setSubmitting(false);

    if (res.ok && res.data.success) {
      onNotify('Пайдаланушы жойылды', res.data.message || 'Тіркелгі жойылды.', 'success');
      onLogActivity('user', 'Пайдаланушы жойылды', `DROP USER '${deleteTarget.username}'@'${deleteTarget.host}'`);
      setDeleteTarget(null);
      await onRefreshUsers();
    } else {
      setFormError(res.data.error || 'Жою кезінде қате орын алды.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Пайдаланушыларды басқару
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            MySQL есептік жазбаларын құру, аутентификация плагиндерін баптау және кіру күйін басқару
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Жаңа пайдаланушы</span>
        </button>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} compact />

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Пайдаланушы, хост немесе рөл бойынша іздеу..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={pluginFilter}
          onChange={(e) => setPluginFilter(e.target.value)}
          aria-label="Аутентификация әдісі бойынша сүзгі"
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
        >
          <option value="all">Барлық плагиндер</option>
          <option value="caching_sha2_password">caching_sha2_password</option>
          <option value="mysql_native_password">mysql_native_password</option>
          <option value="sha256_password">sha256_password</option>
        </select>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101318] border border-slate-200 dark:border-[#242A35]">
          {[
            { id: 'all', label: 'Барлығы' },
            { id: 'active', label: 'Белсенді' },
            { id: 'locked', label: 'Бұғатталған' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-[#1E242E] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#242A35] bg-slate-50/70 dark:bg-[#141820] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('username')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <span>Пайдаланушы</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('host')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <span>Хост</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('plugin')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <span>Аутентификация әдісі</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <span>Күйі</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4">Рөлдері</th>
                <th className="py-3 px-4 text-right">Әрекеттер</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#242A35] text-xs">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Сүзгі шарттарына сәйкес пайдаланушылар табылмады.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr
                    key={`${u.username}@${u.host}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#1B2029] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {u.username}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">{u.host}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">{u.plugin}</td>
                    <td className="py-3 px-4">
                      {u.status === 'active' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Белсенді</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Бұғатталған</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                      {u.roles.length > 0 ? u.roles.join(' · ') : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewUser(u)}
                          title="Толық ақпарат"
                          className="p-1.5 rounded-md text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#242B38] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          title="Өңдеу"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#242B38] transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError(null);
                            setDeleteTarget(u);
                          }}
                          title="Жою"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Жаңа MySQL пайдаланушысын құру"
        subtitle="Есептік жазба параметрлері автоматты түрде CREATE USER пәрменіне түрлендіріледі"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Пайдаланушы аты
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="мысалы: app_service"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Хост (Host)
              </label>
              <input
                type="text"
                required
                value={form.host}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
                placeholder="localhost немесе %"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Құпиясөз
              </label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Күшті құпиясөз енгізіңіз"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Аутентификация плагині
              </label>
              <select
                value={form.plugin}
                onChange={(e) => setForm({ ...form, plugin: e.target.value as AuthPlugin })}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="caching_sha2_password">caching_sha2_password</option>
                <option value="mysql_native_password">mysql_native_password</option>
                <option value="sha256_password">sha256_password</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Тіркелгі күйі
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AccountStatus })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="active">Белсенді (ACCOUNT UNLOCK)</option>
                <option value="locked">Бұғатталған (ACCOUNT LOCK)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Құпиясөз мерзімі
              </label>
              <select
                value={form.passwordExpiry}
                onChange={(e) => setForm({ ...form, passwordExpiry: e.target.value as PasswordExpiry })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="default">Әдепкі саясат (DEFAULT)</option>
                <option value="90days">90 күн сайын жаңарту</option>
                <option value="never">Мерзімсіз (NEVER)</option>
                <option value="immediate">Кіру кезінде ауыстыру (EXPIRE)</option>
              </select>
            </div>
          </div>

          <SqlPreviewBox sql={buildCreateSql(form)} />

          {formError && (
            <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E242E]"
            >
              Бас тарту
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-60"
            >
              {submitting ? 'Орындалуда...' : 'Серверде құру'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={editUser ? `Пайдаланушыны өңдеу: ${editUser.username}@${editUser.host}` : ''}
        subtitle="Өзгерістер RENAME USER және ALTER USER пәрмендерімен орындалады"
      >
        {editUser && (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Пайдаланушы аты
                </label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Хост
                </label>
                <input
                  type="text"
                  required
                  value={form.host}
                  onChange={(e) => setForm({ ...form, host: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Жаңа құпиясөз (өзгертпеу үшін бос қалдырыңыз)
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Аутентификация плагині
                </label>
                <select
                  value={form.plugin}
                  onChange={(e) => setForm({ ...form, plugin: e.target.value as AuthPlugin })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                >
                  <option value="caching_sha2_password">caching_sha2_password</option>
                  <option value="mysql_native_password">mysql_native_password</option>
                  <option value="sha256_password">sha256_password</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Тіркелгі күйі
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as AccountStatus })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                >
                  <option value="active">Белсенді (ACCOUNT UNLOCK)</option>
                  <option value="locked">Бұғатталған (ACCOUNT LOCK)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Құпиясөз мерзімі
                </label>
                <select
                  value={form.passwordExpiry}
                  onChange={(e) => setForm({ ...form, passwordExpiry: e.target.value as PasswordExpiry })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                >
                  <option value="default">Әдепкі саясат</option>
                  <option value="90days">90 күн сайын</option>
                  <option value="never">Мерзімсіз</option>
                  <option value="immediate">Бірден жаңарту</option>
                </select>
              </div>
            </div>

            <SqlPreviewBox sql={buildEditSql(editUser, form)} />

            {formError && (
              <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Жабу
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-60"
              >
                {submitting ? 'Сақталуда...' : 'Өзгерістерді сақтау'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* View User Details Modal */}
      <Modal
        open={Boolean(viewUser)}
        onClose={() => setViewUser(null)}
        title={viewUser ? `Тіркелгі мәліметтері: '${viewUser.username}'@'${viewUser.host}'` : ''}
      >
        {viewUser && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-[#242A35] p-3.5">
              <div>
                <div className="text-slate-400">Пайдаланушы</div>
                <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">{viewUser.username}</div>
              </div>
              <div>
                <div className="text-slate-400">Хост</div>
                <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">{viewUser.host}</div>
              </div>
              <div>
                <div className="text-slate-400">Аутентификация плагині</div>
                <div className="mt-1 font-mono text-slate-800 dark:text-slate-200">{viewUser.plugin}</div>
              </div>
              <div>
                <div className="text-slate-400">Күйі</div>
                <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                  {viewUser.status === 'active' ? 'Белсенді' : 'Бұғатталған'}
                  {viewUser.passwordExpired ? ' · Құпиясөз мерзімі өткен' : ''}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-400">Тағайындалған рөлдер</div>
                <div className="mt-1 font-mono text-slate-800 dark:text-slate-200">
                  {viewUser.roles.length > 0 ? viewUser.roles.join(', ') : `Тағайындалмаған (қолжетімді рөлдер: ${availableRoles.join(', ')})`}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-[#242A35] p-3.5">
              <div className="font-medium text-slate-800 dark:text-slate-200 mb-2">Ресурс шектеулері</div>
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <div>MAX_QUERIES_PER_HOUR: {viewUser.limits.maxQueriesPerHour}</div>
                <div>MAX_UPDATES_PER_HOUR: {viewUser.limits.maxUpdatesPerHour}</div>
                <div>MAX_CONNECTIONS_PER_HOUR: {viewUser.limits.maxConnectionsPerHour}</div>
                <div>MAX_USER_CONNECTIONS: {viewUser.limits.maxUserConnections}</div>
              </div>
            </div>

            <SqlPreviewBox
              title="Тіркелгіні тексеру сұраулары"
              sql={`SHOW GRANTS FOR '${viewUser.username}'@'${viewUser.host}';\nSELECT User, Host, plugin, account_locked FROM mysql.user WHERE User = '${viewUser.username}' AND Host = '${viewUser.host}';`}
            />
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Пайдаланушыны жоюды растау"
        subtitle="Бұл әрекет сервердегі есептік жазбаны және оның барлық құқықтарын өшіреді"
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Сіз <span className="font-mono font-semibold text-slate-900 dark:text-white">'{deleteTarget.username}'@'{deleteTarget.host}'</span> пайдаланушысын жоюға сенімдісіз бе?
            </p>
            <SqlPreviewBox
              title="Орындалатын DROP USER пәрмені"
              sql={`DROP USER '${deleteTarget.username}'@'${deleteTarget.host}';`}
            />
            {formError && (
              <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
                {formError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Бас тарту
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium disabled:opacity-60"
              >
                {submitting ? 'Жойылуда...' : 'Иә, жою'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
