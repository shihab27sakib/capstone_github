import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center max-w-md w-full">
          <p className="font-mono text-sm font-semibold text-[#2563EB]">404</p>
          <h1 className="font-display text-2xl font-bold text-[#142B4A] mt-2">Page Not Found</h1>
          <p className="mt-2 text-sm text-slate-600">
            The requested registry route or verification page does not exist.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to="/"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#142B4A] rounded-lg hover:bg-[#1e3d68] transition-colors"
            >
              Return Home
            </Link>
            <Link
              to="/verify"
              className="px-4 py-2 text-sm font-semibold text-[#142B4A] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Verify Certificate
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
