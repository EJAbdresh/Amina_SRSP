import { useState } from 'react';
import { Edit3, Plus, ShieldCheck, Trash2, UserMinus, UserPlus } from 'lucide-react';
import type { ConnectionStatus, MysqlRole, MysqlUser } from '../types/mysql';
import { mysqlApi } from '../services/api';
import { Modal } from '../components/Modal';
import { SqlPreviewBox } from '../components/SqlPreviewBox';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface RolesPageProps {
  connection: ConnectionStatus;
  roles: MysqlRole[];
  users: MysqlUser[];
  onRefreshRoles: () => Promise<void>;
  onUpdateLocalRoles: (roles: MysqlRole[]) => void;
  onLogActivity: (type: 'role', title: string, detail: string) => void;
  onNotify: (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenConnectionSettings: () => void;
}

export function RolesPage({
  connection,
  roles,
  users,
  onRefreshRoles,
  onUpdateLocalRoles,
  onLogActivity,
  onNotify,
  onOpenConnectionSettings,
}: RolesPageProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<MysqlRole | null>(null);
  const [assignRole, setAssignRole] = useState<MysqlRole | null>(null);
  const [selectedRoleDetail, setSelectedRoleDetail] = useState<MysqlRole>(roles[0]);

  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePrivsText, setRolePrivsText] = useState('SELECT, INSERT, UPDATE');
  const [targetUserKey, setTargetUserKey] = useState(
    users[0] ? `${users[0].username}@${users[0].host}` : 'root@localhost'
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = roleName.trim();
    if (!cleanName) {
      setErrorMsg('Рөл атауын енгізіңіз.');
      return;
    }

    if (!connection.connected) {
      setErrorMsg('MySQL серверіне қосылым жоқ. Серверде рөл құру үшін алдымен қосылым орнатыңыз.');
      return;
    }

    setSubmitting(true);
    const res = await mysqlApi.manageRole({ operation: 'CREATE', roleName: cleanName });
    setSubmitting(false);

    if (res.ok && res.data.success) {
      onNotify('Рөл құрылды', res.data.message || `'${cleanName}' рөлі құрылды.`, 'success');
      onLogActivity('role', 'Жаңа рөл құрылды', `CREATE ROLE '${cleanName}';`);
      setCreateOpen(false);
      await onRefreshRoles();
    } else {
      setErrorMsg(res.data.error || 'Рөл құру кезінде қате орын алды.');
    }
  };

  const handleSaveRoleMetadata = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;
    const updated = roles.map((r) =>
      r.name === editingRole.name
        ? {
            ...r,
            description: roleDesc.trim() || r.description,
            privileges: rolePrivsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : r
    );
    onUpdateLocalRoles(updated);
    onNotify('Рөл ақпараты жаңартылды', `${editingRole.name} рөлінің сипаттамасы сақталды.`, 'info');
    setEditingRole(null);
  };

  const handleDeleteRole = async (role: MysqlRole) => {
    if (!connection.connected) {
      onNotify('Сервер қосылмаған', `Серверде жою үшін орындаңыз: DROP ROLE '${role.name}';`, 'warning');
      return;
    }
    const res = await mysqlApi.manageRole({ operation: 'DROP', roleName: role.name });
    if (res.ok && res.data.success) {
      onNotify('Рөл жойылды', res.data.message || `${role.name} жойылды.`, 'success');
      onLogActivity('role', 'Рөл жойылды', `DROP ROLE '${role.name}';`);
      await onRefreshRoles();
    } else {
      onNotify('Қате', res.data.error || 'Рөлді жою сәтсіз аяқталды.', 'error');
    }
  };

  const handleRoleMemberAction = async (role: MysqlRole, operation: 'ASSIGN' | 'REVOKE', memberKey: string) => {
    const [username, ...hostParts] = memberKey.split('@');
    const host = hostParts.join('@') || 'localhost';

    if (!connection.connected) {
      setErrorMsg('MySQL серверіне қосылым жоқ. Тағайындауды серверде орындау үшін алдымен қосылым орнатыңыз.');
      return;
    }

    setSubmitting(true);
    const res = await mysqlApi.manageRole({
      operation,
      roleName: role.name,
      username,
      host,
    });
    setSubmitting(false);

    if (res.ok && res.data.success) {
      onNotify(
        operation === 'ASSIGN' ? 'Рөл тағайындалды' : 'Рөл қайтарылды',
        res.data.message || 'Операция сәтті аяқталды.',
        'success'
      );
      onLogActivity(
        'role',
        operation === 'ASSIGN' ? 'Рөл тағайындалды' : 'Рөл қайтарылды',
        operation === 'ASSIGN'
          ? `GRANT '${role.name}' TO '${username}'@'${host}';`
          : `REVOKE '${role.name}' FROM '${username}'@'${host}';`
      );
      setAssignRole(null);
      await onRefreshRoles();
    } else {
      setErrorMsg(res.data.error || 'Операция кезінде қате орын алды.');
    }
  };

  const activeRole = roles.find((r) => r.name === selectedRoleDetail?.name) ?? roles[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Рөлдерді басқару (RBAC)
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            MySQL 8.0+ рөлдік моделін құру, құқықтарды топтастыру және пайдаланушыларға тағайындау
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setRoleName('');
            setErrorMsg(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Жаңа рөл құру</span>
        </button>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} compact />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {roles.map((role) => {
            const isSelected = activeRole?.name === role.name;
            return (
              <div
                key={role.name}
                onClick={() => setSelectedRoleDetail(role)}
                className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-sky-500 bg-white dark:bg-[#171B22]'
                    : 'border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] hover:border-slate-300 dark:hover:border-[#343C4C]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
                      <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {role.name}
                      </h3>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {role.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setRoleDesc(role.description);
                        setRolePrivsText(role.privileges.join(', '));
                        setEditingRole(role);
                      }}
                      title="Рөл ақпаратын өңдеу"
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#242B38]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setAssignRole(role);
                      }}
                      title="Пайдаланушыға тағайындау"
                      className="p-1.5 rounded-md text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#242B38]"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(role)}
                      title="Рөлді жою"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#242A35] space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400">Құқықтары: </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {role.privileges.length > 0 ? role.privileges.join(', ') : 'Көрсетілмеген'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Қатысушылар ({role.members.length}): </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {role.members.length > 0 ? role.members.join(' · ') : 'Тағайындалмаған'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Detail & SQL Reference */}
        {activeRole && (
          <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 space-y-4 h-fit">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Рөл бойынша SQL операциялары: <span className="font-mono text-sky-500">{activeRole.name}</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                MySQL рөлдерін басқарудың стандартты синтаксисі
              </p>
            </div>

            <SqlPreviewBox
              title="Негізгі RBAC пәрмендері"
              sql={`CREATE ROLE '${activeRole.name}';\nGRANT '${activeRole.name}' TO 'user_name'@'localhost';\nSET DEFAULT ROLE '${activeRole.name}' TO 'user_name'@'localhost';\nREVOKE '${activeRole.name}' FROM 'user_name'@'localhost';\nDROP ROLE '${activeRole.name}';`}
            />

            <div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Тағайындалған пайдаланушылар ({activeRole.members.length})
              </div>
              {activeRole.members.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Бұл рөлге әзірге пайдаланушылар бекітілмеген.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#242A35] border border-slate-200 dark:border-[#242A35] rounded-lg">
                  {activeRole.members.map((m) => (
                    <div key={m} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono text-slate-700 dark:text-slate-200">{m}</span>
                      <button
                        type="button"
                        onClick={() => handleRoleMemberAction(activeRole, 'REVOKE', m)}
                        className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Қайтару</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Role Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Жаңа рөл құру"
        subtitle="CREATE ROLE пәрмені арқылы серверде жаңа рөл анықталады"
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Рөл атауы
            </label>
            <input
              type="text"
              required
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="мысалы: finance_auditor"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
            />
          </div>

          <SqlPreviewBox sql={`CREATE ROLE '${roleName.trim() || 'new_role'}';`} />

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Бас тарту
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-60"
            >
              {submitting ? 'Орындалуда...' : 'Рөлді құру'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Role Info Modal */}
      <Modal
        open={Boolean(editingRole)}
        onClose={() => setEditingRole(null)}
        title={editingRole ? `Рөл сипаттамасын өңдеу: ${editingRole.name}` : ''}
      >
        <form onSubmit={handleSaveRoleMetadata} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Сипаттамасы
            </label>
            <textarea
              rows={3}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Құқықтар тізімі (үтір арқылы)
            </label>
            <input
              type="text"
              value={rolePrivsText}
              onChange={(e) => setRolePrivsText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditingRole(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Бас тарту
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
            >
              Сақтау
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Role Modal */}
      <Modal
        open={Boolean(assignRole)}
        onClose={() => setAssignRole(null)}
        title={assignRole ? `'${assignRole.name}' рөлін пайдаланушыға тағайындау` : ''}
      >
        {assignRole && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Пайдаланушыны таңдаңыз
              </label>
              <select
                value={targetUserKey}
                onChange={(e) => setTargetUserKey(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
              >
                {users.map((u) => (
                  <option key={`${u.username}@${u.host}`} value={`${u.username}@${u.host}`}>
                    {u.username}@{u.host}
                  </option>
                ))}
              </select>
            </div>

            <SqlPreviewBox
              sql={`GRANT '${assignRole.name}' TO '${targetUserKey.split('@')[0]}'@'${targetUserKey.split('@').slice(1).join('@')}';\nSET DEFAULT ROLE '${assignRole.name}' TO '${targetUserKey.split('@')[0]}'@'${targetUserKey.split('@').slice(1).join('@')}';`}
            />

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAssignRole(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Жабу
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRoleMemberAction(assignRole, 'ASSIGN', targetUserKey)}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-60"
              >
                {submitting ? 'Орындалуда...' : 'Тағайындау'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
