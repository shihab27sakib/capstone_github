import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';

export function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />
      <main className="flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#2563EB] mb-2">Project Overview</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#142B4A]">
            Blockchain-Based Secure Document Verification System Using QR Code Technology
          </h1>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            Academic credential fraud undermines trust between graduates, universities, and global
            employers. Traditional paper certificates and centralized PDFs are easily forged and
            require slow manual registrar inquiries to authenticate.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white rounded-xl border border-slate-200 p-8 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#142B4A]">
              Core Security & Privacy Architecture
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This platform combines deterministic SHA-256 cryptographic hashing, QR code URL
              binding, and an Ethereum Solidity smart contract (
              <span className="font-mono text-xs text-slate-800">DocumentVerification.sol</span>)
              to establish a tamper-evident verification trail.
            </p>
            <ul className="space-y-3 text-sm text-slate-700">
              <li>
                <span className="font-semibold text-[#142B4A]">Zero On-Chain PII:</span> Only the
                64-character SHA-256 digest, unique Certificate ID, issuer wallet address, and
                timestamps are written to the blockchain. Student names and family details stay
                off-chain.
              </li>
              <li>
                <span className="font-semibold text-[#142B4A]">QR Code as Pointer Only:</span> The
                QR code encodes the public verification URL and never serves as proof on its own.
                Verification always inspects live smart contract state.
              </li>
              <li>
                <span className="font-semibold text-[#142B4A]">Strict PDF Validation:</span>{' '}
                Uploaded PDFs undergo MIME type, <span className="font-mono text-xs">%PDF-</span>{' '}
                magic-byte, and structural parsing checks before hashing.
              </li>
            </ul>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-8 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#142B4A]">
              Technology Stack Implemented
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200">
                <div className="font-semibold text-[#142B4A]">Frontend</div>
                <p className="mt-1 text-slate-600 text-xs leading-relaxed">
                  React, Vite, Tailwind CSS, React Router, Lucide Icons, qrcode, html5-qrcode
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200">
                <div className="font-semibold text-[#142B4A]">Backend & Security</div>
                <p className="mt-1 text-slate-600 text-xs leading-relaxed">
                  Node.js, Express, JWT Auth, bcryptjs, Multer, Helmet, Rate Limiting, pdf-lib
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200">
                <div className="font-semibold text-[#142B4A]">Database</div>
                <p className="mt-1 text-slate-600 text-xs leading-relaxed">
                  MongoDB & Mongoose ODM schemas (User, Institution, Certificate, ActivityLog)
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200">
                <div className="font-semibold text-[#142B4A]">Blockchain</div>
                <p className="mt-1 text-slate-600 text-xs leading-relaxed">
                  Solidity 0.8.20, Hardhat config & tests, Ethers.js v6, MetaMask, Embedded EVM
                </p>
              </div>
            </div>

            <div className="pt-2">
              <Link
                to="/how-it-works"
                className="inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-[#142B4A] rounded-lg hover:bg-[#1e3d68] transition-colors"
              >
                Explore Technical Workflow
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
