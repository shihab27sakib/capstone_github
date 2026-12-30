import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Search, AlertTriangle, Eye, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type {
  ActivityLog,
  Certificate,
  ChainTxRecord,
  Institution,
  User,
} from '../types/index.ts';

interface AdminDashboardPayload {
  stats: {
    totalUsers: number;
    totalInstitutions: number;
    approvedInstitutions: number;
    pendingInstitutions: number;
    totalCertificates: number;
    activeCertificates: number;
    revokedCertificates: number;
    totalVerifications: number;
  };
  recentCertificates: Certificate[];
  recentTransactions: ChainTxRecord[];
  activityLogs: ActivityLog[];
}

const PAGE_SIZE = 8;

export function AdminDashboardPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [instSearch, setInstSearch] = useState('');
  const [instStatus, setInstStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [instPage, setInstPage] = useState(1);

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'student' | 'institution' | 'admin'>(
    'all'
  );
  const [userPage, setUserPage] = useState(1);

  const [activeTab, setActiveTab] = useState<'institutions' | 'users' | 'certificates' | 'logs'>(
    'institutions'
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [inspectInst, setInspectInst] = useState<Institution | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Institution | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Certificate | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [dashRes, instRes, userRes] = await Promise.all([
        apiRequest<AdminDashboardPayload>('/api/admin/dashboard', {}, token),
        apiRequest<{ institutions: Institution[] }>('/api/institutions', {}, token),
        apiRequest<{ users: User[] }>('/api/admin/users', {}, token),
      ]);
      setDashboard(dashRes);
      setInstitutions(instRes.institutions);
      setUsers(userRes.users);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleApproveInstitution = async (inst: Institution) => {
    if (!token) return;
    setActionLoading(true);
    try {
      await apiRequest(
        `/api/institutions/${encodeURIComponent(inst.id)}/approve`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'approved' }),
        },
        token
      );
      showToast(`Approved ${inst.institutionName} and registered wallet on-chain.`, 'success');
      setInspectInst(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectInstitution = async (reason?: string) => {
    if (!token || !rejectTarget) return;
    setActionLoading(true);
    try {
      await apiRequest(
        `/api/institutions/${encodeURIComponent(rejectTarget.id)}/approve`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'rejected', rejectionReason: reason }),
        },
        token
      );
      showToast(`Rejected ${rejectTarget.institutionName}.`, 'info');
      setRejectTarget(null);
      setInspectInst(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleUserStatus = async (target: User) => {
    if (!token) return;
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(
        `/api/admin/users/${encodeURIComponent(target.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        },
        token
      );
      showToast(`Updated ${target.email} to ${nextStatus}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRevokeCertificate = async (reason?: string) => {
    if (!token || !revokeTarget) return;
    setActionLoading(true);
    try {
      await apiRequest(
        `/api/certificates/${encodeURIComponent(revokeTarget.certificateId)}/revoke`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
        token
      );
      showToast(`Revoked ${revokeTarget.certificateId} on the smart contract.`, 'warning');
      setRevokeTarget(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredInstitutions = institutions.filter((inst) => {
    if (instStatus !== 'all' && inst.approvalStatus !== instStatus) return false;
    if (instSearch.trim()) {
      const q = instSearch.toLowerCase();
      return (
        inst.institutionName.toLowerCase().includes(q) ||
        inst.institutionCode.toLowerCase().includes(q) ||
        inst.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const instTotalPages = Math.max(1, Math.ceil(filteredInstitutions.length / PAGE_SIZE));
  const pagedInstitutions = filteredInstitutions.slice(
    (instPage - 1) * PAGE_SIZE,
    instPage * PAGE_SIZE
  );

  const filteredUsers = users.filter((u) => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.studentId && u.studentId.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const userTotalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const pagedUsers = filteredUsers.slice((userPage - 1) * PAGE_SIZE, userPage * PAGE_SIZE);

  const pendingCount = dashboard?.stats.pendingInstitutions ?? 0;

  return (
    <DashboardLayout
      title="Administrator Governance Console"
      breadcrumbs={['Admin', 'Dashboard']}
      action={
        <Link
          to="/transactions"
          className="px-3.5 py-2 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          View Blockchain Ledger
        </Link>
      }
    >
      {/* KPI Metrics Grid */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6"
      >
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Registered Users</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
            {dashboard?.stats.totalUsers ?? '—'}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Approved Institutions</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#16A34A] tabular-nums">
            {dashboard?.stats.approvedInstitutions ?? '—'}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Pending Requests</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#F59E0B] tabular-nums">
            {pendingCount}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Issued Certificates</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
            {dashboard?.stats.totalCertificates ?? '—'}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Total Verifications</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#2563EB] tabular-nums">
            {dashboard?.stats.totalVerifications ?? '—'}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Revoked Certificates</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#DC2626] tabular-nums">
            {dashboard?.stats.revokedCertificates ?? '—'}
          </div>
        </div>
      </motion.div>

      {/* Pending Institution Alert Banner */}
      {pendingCount > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-300 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0" />
            <p className="text-sm text-slate-800">
              <strong>{pendingCount}</strong> institution registration
              {pendingCount > 1 ? 's' : ''} awaiting accreditation review and on-chain wallet
              authorization.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('institutions');
              setInstStatus('pending');
              setInstPage(1);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-[#142B4A] bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Review Pending Requests
          </button>
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg mb-6">
        {[
          { id: 'institutions', label: `Institutions (${institutions.length})` },
          { id: 'users', label: `Users (${users.length})` },
          {
            id: 'certificates',
            label: `Recent Certificates (${dashboard?.recentCertificates.length || 0})`,
          },
          { id: 'logs', label: 'Activity & Transactions' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white text-[#142B4A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Institutions Tab */}
      {activeTab === 'institutions' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={instSearch}
                onChange={(e) => {
                  setInstSearch(e.target.value);
                  setInstPage(1);
                }}
                placeholder="Search institution or code..."
                className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="inline-flex p-1 bg-slate-100 rounded-lg">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInstStatus(s);
                    setInstPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    instStatus === s ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Institution</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Wallet Address</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Loading institutions...
                    </td>
                  </tr>
                )}
                {!loading && pagedInstitutions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No institutions match your filter.
                    </td>
                  </tr>
                )}
                {pagedInstitutions.map((inst) => (
                  <tr key={inst.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{inst.institutionName}</div>
                      <div className="text-xs text-slate-500">
                        {inst.email} · {inst.address}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                      {inst.institutionCode}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <span>
                          {inst.walletAddress.slice(0, 10)}...{inst.walletAddress.slice(-6)}
                        </span>
                        <CopyButton value={inst.walletAddress} label="Wallet" />
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={inst.approvalStatus} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setInspectInst(inst)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                      {inst.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleApproveInstitution(inst)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50"
                        >
                          Approve On-Chain
                        </button>
                      )}
                      {inst.approvalStatus !== 'rejected' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => setRejectTarget(inst)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {instPage} of {instTotalPages} ({filteredInstitutions.length} institutions)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={instPage <= 1}
                onClick={() => setInstPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={instPage >= instTotalPages}
                onClick={() => setInstPage((p) => p + 1)}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
                placeholder="Search user name, email, student ID..."
                className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="inline-flex p-1 bg-slate-100 rounded-lg">
              {(['all', 'student', 'institution', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setUserRoleFilter(r);
                    setUserPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    userRoleFilter === r ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {pagedUsers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No users match your filter.
                    </td>
                  </tr>
                )}
                {pagedUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500">
                        {u.email}
                        {u.studentId ? ` · ${u.studentId}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 capitalize text-slate-700">{u.role}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {userPage} of {userTotalPages} ({filteredUsers.length} users)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={userPage >= userTotalPages}
                onClick={() => setUserPage((p) => p + 1)}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Certificates Tab */}
      {activeTab === 'certificates' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#142B4A]">
              Recent Certificate Issuance
            </h2>
            <Link
              to="/certificates"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Manage All Certificates
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Certificate ID</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Institution</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {(dashboard?.recentCertificates || []).map((cert) => (
                  <tr key={cert.certificateId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#142B4A]">
                      {cert.certificateId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{cert.studentName}</div>
                      <div className="text-xs text-slate-500">{cert.degree}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{cert.institutionName}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={cert.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                      <Link
                        to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                        className="px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        Details
                      </Link>
                      {cert.status === 'issued' && (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(cert)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-md"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Activity & Blockchain Transactions Tab */}
      {activeTab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="font-display text-base font-bold text-[#142B4A] mb-4">
              Recent Blockchain Transactions
            </h2>
            <div className="divide-y divide-slate-200">
              {(dashboard?.recentTransactions || []).map((tx) => (
                <div key={tx.txHash} className="py-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#2563EB]">{tx.method}</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      Block #{tx.blockNumber}
                    </span>
                  </div>
                  <div className="text-slate-700">{tx.details}</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-400 truncate">Tx: {tx.txHash}</span>
                    <CopyButton value={tx.txHash} label="Tx" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="font-display text-base font-bold text-[#142B4A] mb-4">
              System Activity Audit Log
            </h2>
            <div className="divide-y divide-slate-200">
              {(dashboard?.activityLogs || []).length === 0 && (
                <p className="text-sm text-slate-500 py-4">No activity logs recorded yet.</p>
              )}
              {(dashboard?.activityLogs || []).map((log) => (
                <div key={log.id} className="py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#142B4A]">{log.action}</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-slate-700">{log.details}</div>
                  <div className="text-slate-500">
                    Actor: {log.actorName} ({log.actorRole})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Institution Inspection Modal */}
      {inspectInst && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#142B4A]">
                  {inspectInst.institutionName}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  Code: {inspectInst.institutionCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectInst(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Approval Status</div>
                <div className="mt-1">
                  <StatusBadge status={inspectInst.approvalStatus} />
                </div>
              </div>
              <div>
                <div className="text-slate-500">Registrar / Signatory</div>
                <div className="font-medium text-slate-900 mt-1">
                  {inspectInst.registrarName || 'Not provided'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Official Email</div>
                <div className="text-slate-900 mt-1">{inspectInst.email}</div>
              </div>
              <div>
                <div className="text-slate-500">Accreditation Ref</div>
                <div className="font-mono text-slate-800 mt-1">
                  {inspectInst.registrationDocReference || 'Not submitted'}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-slate-500">Campus Address</div>
                <div className="text-slate-800 mt-1">{inspectInst.address}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Ethereum Issuer Wallet</span>
                  <CopyButton value={inspectInst.walletAddress} label="Wallet" />
                </div>
                <div className="font-mono text-slate-800 mt-1 break-all">
                  {inspectInst.walletAddress}
                </div>
              </div>
              {inspectInst.authorizationTxHash && (
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>On-Chain Authorization Tx Hash</span>
                    <CopyButton value={inspectInst.authorizationTxHash} label="Tx" />
                  </div>
                  <div className="font-mono text-slate-700 mt-1 break-all">
                    {inspectInst.authorizationTxHash}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap justify-end gap-2">
              {inspectInst.approvalStatus !== 'rejected' && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setRejectTarget(inspectInst)}
                  className="px-4 py-2 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                >
                  Reject Institution
                </button>
              )}
              {inspectInst.approvalStatus !== 'approved' && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleApproveInstitution(inspectInst)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 rounded-lg"
                >
                  Approve & Authorize On-Chain
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title="Reject Institution Registration"
        description={`Reject ${rejectTarget?.institutionName || ''}? If previously authorized on-chain, its issuer authorization will be revoked.`}
        confirmLabel="Confirm Rejection"
        requireReason
        reasonPlaceholder="Specify accreditation mismatch or missing documentation..."
        loading={actionLoading}
        onCancel={() => setRejectTarget(null)}
        onConfirm={handleRejectInstitution}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Certificate On-Chain"
        description={`Revoking ${revokeTarget?.certificateId || ''} permanently marks it as revoked in the DocumentVerification smart contract.`}
        confirmLabel="Revoke Certificate"
        requireReason
        reasonPlaceholder="e.g., Clerical error, superseded record, or academic integrity review"
        loading={actionLoading}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevokeCertificate}
      />
    </DashboardLayout>
  );
}
