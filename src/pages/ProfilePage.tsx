import { useEffect, useState, type FormEvent } from 'react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { Institution, User } from '../types/index.ts';

interface ProfileResponse {
  user: User;
  institution?: Institution | null;
  blockchain: {
    adminWallet: string;
    contractAddress: string;
    network: string;
  };
}

export function ProfilePage() {
  const { token, user, updateUserState } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiRequest<ProfileResponse>('/api/auth/profile', {}, token)
      .then((res) => {
        setProfile(res);
        setName(res.user.name);
        setDepartment(res.user.department || '');
        updateUserState(res.user, res.institution);
      })
      .catch(() => {});
  }, [token, updateUserState]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>(
        '/api/auth/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            department,
            ...(newPassword ? { newPassword } : {}),
          }),
        },
        token
      );
      updateUserState(res.user);
      setNewPassword('');
      showToast('Profile settings updated.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="User Profile" breadcrumbs={['Portal', 'Profile']}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="font-display text-lg font-bold text-[#142B4A] mb-4">Account Details</h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Role</label>
                <input
                  type="text"
                  value={user?.role || ''}
                  disabled
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 text-slate-500 capitalize border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {user?.studentId && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Student ID
                </label>
                <input
                  type="text"
                  value={user.studentId}
                  disabled
                  className="w-full h-11 px-3.5 text-sm font-mono bg-slate-50 text-slate-600 border border-slate-200 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                New Password (leave blank to keep current)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                placeholder="Minimum 8 characters"
                className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#142B4A] hover:bg-[#1e3d68] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {profile?.institution && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#142B4A]">
                  Linked Institution
                </h2>
                <StatusBadge status={profile.institution.approvalStatus} />
              </div>
              <div className="text-sm text-slate-900 font-medium">
                {profile.institution.institutionName}
              </div>
              <div className="text-xs font-mono text-slate-600">
                Code: {profile.institution.institutionCode}
              </div>
              <div className="text-xs font-mono text-slate-500 break-all">
                Wallet: {profile.institution.walletAddress}
              </div>
            </div>
          )}

          {profile?.blockchain && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
              <h2 className="font-display text-base font-bold text-[#142B4A]">
                Blockchain Network Info
              </h2>
              <div className="text-xs text-slate-600">{profile.blockchain.network}</div>
              <div className="text-xs font-mono text-slate-500 break-all">
                Contract: {profile.blockchain.contractAddress}
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
