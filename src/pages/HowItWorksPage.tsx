import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';

export function HowItWorksPage() {
  const steps = [
    {
      num: '01.',
      title: 'Institution Accreditation & Wallet Authorization',
      desc: 'A university registers its profile and binds an Ethereum wallet address. The system administrator reviews accreditation documents and executes registerIssuer() on the DocumentVerification smart contract.',
    },
    {
      num: '02.',
      title: 'Certificate PDF Sealing & SHA-256 Fingerprinting',
      desc: 'When an approved institution issues a credential, the backend validates the PDF structure, generates a unique Certificate ID and verification QR code, embeds the QR seal into the PDF, and computes its 64-character SHA-256 hash.',
    },
    {
      num: '03.',
      title: 'On-Chain Immutable Commitment',
      desc: 'The server submits issueDocument(certificateId, documentHash, issuerWallet) to the smart contract and waits for transaction confirmation before recording the certificate metadata and transaction hash.',
    },
    {
      num: '04.',
      title: 'Dual-Method Public Verification',
      desc: 'Anyone can scan the QR code (Method A) or upload the PDF file (Method B). The verifier queries the smart contract directly to return Authentic (Green), Invalid/Tampered (Red), or Revoked (Orange).',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />
      <main className="flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center mb-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-[#2563EB] mb-2">System Architecture</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#142B4A]">
              From Issuance to Cryptographic Proof
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              VeriLedger separates heavy document files from immutable consensus state. Every issued
              certificate produces an exact SHA-256 fingerprint verifiable by anyone in seconds.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/verify"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-blue-700 transition-colors"
              >
                Try Live Verification
              </Link>
              <Link
                to="/transactions"
                className="px-5 py-2.5 text-sm font-semibold text-[#142B4A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Inspect Blockchain Ledger
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white aspect-video">
              <img
                src="/src/assets/images/blockchain_vault_architecture_1796716576136.jpg"
                alt="Cryptographic blockchain verification architecture diagram"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {steps.map((s) => (
            <div key={s.num} className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="text-sm font-semibold text-[#2563EB] mb-2">{s.num}</div>
              <h2 className="font-display text-lg font-bold text-[#142B4A]">{s.title}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
