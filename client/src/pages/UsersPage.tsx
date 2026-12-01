import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth, UserRole } from '../context/AuthContext';

interface UserRow {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  isActive: boolean;
}

export const UsersPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'ANALYST', department: 'Operations' });
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ items: UserRow[] }>('/governance/users')
      .then((res) => setUsers(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load users (Admin/Manager only).'));
  };

  useEffect(() => {
    load();
  }, []);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/governance/users', { method: 'POST', body: JSON.stringify(form) });
      setModalOpen(false);
      setForm({ name: '', email: '', password: '', role: 'ANALYST', department: 'Operations' });
      pushNotification('User created.', 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const updateRole = async (userId: string, role: UserRole) => {
    try {
      await apiRequest(`/governance/users/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) });
      pushNotification(`Updated ${userId} to ${role}`, 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">User Management</h1>
          <p className="text-xs text-slate-500">Manage workspace operators and RBAC role assignments.</p>
        </div>
        {hasPermission('users:write') && (
          <button
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-electric-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add User
          </button>
        )}
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[600px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Email</th>
              <th className="text-left p-3">Department</th>
              <th className="text-left p-3">Role</th>
              <th className="text-center p-3">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {users.map((u) => (
              <tr key={u.userId}>
                <td className="p-3 font-mono text-electric-400">{u.userId}</td>
                <td className="p-3 font-medium">{u.name}</td>
                <td className="p-3">{u.email}</td>
                <td className="p-3">{u.department}</td>
                <td className="p-3">
                  {hasPermission('users:write') ? (
                    <select
                      value={u.role}
                      onChange={(e) => updateRole(u.userId, e.target.value as UserRole)}
                      className="px-2 py-1 rounded bg-slate-100 dark:bg-obsidian-950 border border-slate-700 text-xs font-semibold"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="MANAGER">MANAGER</option>
                      <option value="ANALYST">ANALYST</option>
                      <option value="STAFF">STAFF</option>
                    </select>
                  ) : (
                    <span className="font-bold">{u.role}</span>
                  )}
                </td>
                <td className="p-3 text-center">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                    {u.isActive ? 'ACTIVE' : 'DISABLED'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={createUser}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-700 p-5 space-y-3"
          >
            <h2 className="text-base font-bold">Create Workspace User</h2>
            <input
              required
              placeholder="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <input
              required
              type="password"
              placeholder="Password (min 6 chars)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              >
                <option value="ANALYST">ANALYST</option>
                <option value="STAFF">STAFF</option>
                <option value="MANAGER">MANAGER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <input
                required
                placeholder="Department"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-700">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 text-xs rounded-lg bg-electric-600 text-white font-semibold">
                Create User
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
