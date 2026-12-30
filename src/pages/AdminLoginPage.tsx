import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { User } from '../types/index.ts';

interface AdminStatus {
  adminClaimed: boolean;
  envPasscodeConfigured: boolean;
}

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<AdminStatus>('/api/auth/admin-status')
      .then(setStatus)
      .catch(() => setStatus({ adminClaimed: true, envPasscodeConfigured: false }));
  }, []);

  const needsFirstRunClaim =
    status !== null && !status.adminClaimed && !status.envPasscodeConfigured;

  const handleClaim = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/admin-claim', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      setSession(res.token, res.user, null);
      showToast('Administrator account claimed and initialized.', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.token, res.user, null);
      showToast('Administrator signed in.', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-md w-full">
          <div className="w-10 h-10 rounded-lg bg-[#142B4A] text-white flex items-center justify-center mb-4">
            <Shield className="w-5 h-5" />
          </div>

          {status === null ? (
            <p className="text-sm text-slate-500">Checking administrator configuration...</p>
          ) : needsFirstRunClaim ? (
            <>
              <p className="text-xs font-medium text-[#2563EB] mb-1">First-Run Setup</p>
              <h1 className="font-display text-2xl font-bold text-[#142B4A]">
                Initialize System Administrator
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                No administrator account has been configured yet. Claim the primary administrator
                credentials below to unlock institution approvals and smart contract governance.
              </p>

              {error && (
                <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
                  {error}
                </div>
              )}

              <form onSubmit={handleClaim} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Dr. Marcus Vance"
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="admin@veriledger.edu"
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Admin Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 bg-[#142B4A] hover:bg-[#1e3d68] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {loading ? 'Initializing Admin...' : 'Claim Administrator Account'}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#2563EB] mb-1">Governance Access</p>
              <h1 className="font-display text-2xl font-bold text-[#142B4A]">
                Administrator Login
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                {status.envPasscodeConfigured
                  ? 'Enter your administrator email and server passcode.'
                  : 'Sign in with your administrator email and password.'}
              </p>

              {error && (
                <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required={!status.envPasscodeConfigured}
                    placeholder="admin@veriledger.edu"
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {status.envPasscodeConfigured ? 'Admin Passcode' : 'Password'}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 bg-[#142B4A] hover:bg-[#1e3d68] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {loading ? 'Authenticating...' : 'Sign In as Administrator'}
                </button>
              </form>
            </>
          )}

          <p className="mt-5 text-center text-xs text-slate-600">
            Student or Institution?{' '}
            <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
              Standard Sign In
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
