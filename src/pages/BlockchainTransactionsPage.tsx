import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { apiRequest } from '../services/api.ts';
import type { ChainTxRecord } from '../types/index.ts';

interface TransactionsResponse {
  blockchain: {
    available: boolean;
    network: string;
    contractAddress: string;
    chainId: number;
    blockNumber: number;
  };
  transactions: ChainTxRecord[];
}

const PAGE_SIZE = 12;

export function BlockchainTransactionsPage() {
  const [data, setData] = useState<TransactionsResponse | null>(null);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<TransactionsResponse>('/api/public/transactions')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = (data?.transactions || []).filter((tx) => {
    if (methodFilter !== 'all' && !tx.method.toLowerCase().includes(methodFilter.toLowerCase())) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      tx.txHash.toLowerCase().includes(q) ||
      tx.method.toLowerCase().includes(q) ||
      (tx.certificateId && tx.certificateId.toLowerCase().includes(q)) ||
      tx.details.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />
      <main className="flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-[#2563EB] mb-1">Smart Contract Explorer</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#142B4A]">
              Blockchain Transaction History
            </h1>
            {data && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                <span>
                  {data.blockchain.network} · Contract {data.blockchain.contractAddress} · Block #
                  {data.blockchain.blockNumber}
                </span>
                {data.blockchain.contractAddress && (
                  <CopyButton value={data.blockchain.contractAddress} label="Contract" />
                )}
              </div>
            )}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search tx hash, method, cert ID..."
              className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="mb-4 inline-flex flex-wrap p-1 bg-slate-200/70 rounded-lg gap-1">
          {[
            { id: 'all', label: 'All Methods' },
            { id: 'issueDocument', label: 'issueDocument' },
            { id: 'revokeDocument', label: 'revokeDocument' },
            { id: 'registerIssuer', label: 'registerIssuer' },
            { id: 'removeIssuer', label: 'removeIssuer' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMethodFilter(m.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                methodFilter === m.id
                  ? 'bg-white text-[#142B4A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Tx Hash</th>
                  <th className="py-3 px-4">Block</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Gas Used</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Loading on-chain transactions...
                    </td>
                  </tr>
                )}
                {!loading && paged.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No matching blockchain transactions found.
                    </td>
                  </tr>
                )}
                {paged.map((tx) => (
                  <tr key={tx.txHash} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs text-[#142B4A] whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>
                          {tx.txHash.slice(0, 12)}...{tx.txHash.slice(-6)}
                        </span>
                        <CopyButton value={tx.txHash} label="Tx" />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      #{tx.blockNumber}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-medium text-[#2563EB] whitespace-nowrap">
                      {tx.method}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 max-w-md">
                      <div className="truncate">{tx.details}</div>
                      {tx.certificateId && (
                        <Link
                          to={`/verify/${encodeURIComponent(tx.certificateId)}`}
                          className="text-xs font-mono text-[#2563EB] hover:underline"
                        >
                          Verify {tx.certificateId}
                        </Link>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 text-right tabular-nums">
                      {Number(tx.gasUsed).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-500 text-right whitespace-nowrap tabular-nums">
                      {new Date(tx.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {page} of {totalPages} ({filtered.length} transactions)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
