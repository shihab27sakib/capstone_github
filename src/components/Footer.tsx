import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 mt-auto">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1">
            <Link to="/" className="font-display text-lg font-bold text-[#142B4A]">
              VeriLedger
            </Link>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Blockchain-Based Secure Document Verification System Using QR Code Technology.
              Immutable SHA-256 credential registry for universities and employers.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Verification</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/verify" className="hover:text-[#142B4A] transition-colors">
                  Verify Certificate
                </Link>
              </li>
              <li>
                <Link to="/scan" className="hover:text-[#142B4A] transition-colors">
                  QR Code Scanner
                </Link>
              </li>
              <li>
                <Link to="/transactions" className="hover:text-[#142B4A] transition-colors">
                  Blockchain Transactions
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Portals</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/login" className="hover:text-[#142B4A] transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register/student" className="hover:text-[#142B4A] transition-colors">
                  Student Registration
                </Link>
              </li>
              <li>
                <Link to="/register/institution" className="hover:text-[#142B4A] transition-colors">
                  Institution Registration
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="hover:text-[#142B4A] transition-colors">
                  Administrator Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Documentation</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/about" className="hover:text-[#142B4A] transition-colors">
                  About Project
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#142B4A] transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#142B4A] transition-colors">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} VeriLedger Academic Credential Registry. All rights
            reserved.
          </p>
          <p className="font-mono">SHA-256 · Ethereum EVM · QR Verification</p>
        </div>
      </div>
    </footer>
  );
}
