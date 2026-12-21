"use client";

import { useState } from "react";
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Percent,
  Clock,
  Info,
} from "lucide-react";
import WithdrawalModal from "@/components/dashboard/WithdrawalModal";
import { calculatePlatformFee, calculateNetAmount } from "@/lib/platform";
import { CANCELLATION_WINDOW_HOURS } from "@/lib/config";

interface DepositItem {
  id: string;
  createdAt: string | Date;
  amount: number;
  chapaReference: string | null;
  status: string;
  bookingStatus: string;
  isRefunded: boolean;
  isAvailable: boolean;
  unlocksAt: string;
  renterName: string;
  renterEmail: string;
  propertyTitle: string;
  nights: number;
}

interface WithdrawalItem {
  id: string;
  createdAt: string | Date;
  amount: number;
  platformFee: number;
  netAmount: number;
  accountType: string;
  accountNumber: string;
  accountName: string;
  status: string;
  note: string | null;
  chapaReference: string | null;
}

interface RevenueClientProps {
  stats: {
    totalEarned: number;
    platformFeesDeducted: number;
    hostEarnings: number;
    pendingGross: number;
    pendingFees: number;
    pendingEarnings: number;
    totalWithdrawn: number;
    pendingWithdrawals: number;
    availableBalance: number;
    refundedCount: number;
    refundedAmount: number;
  };
  deposits: DepositItem[];
  withdrawals: WithdrawalItem[];
}

export default function RevenueClient({
  stats,
  deposits,
  withdrawals,
}: RevenueClientProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const maskAccountNumber = (acc: string) => {
    if (!acc || acc.length <= 4) return acc;
    return `•••• ${acc.slice(-4)}`;
  };

  return (
    <div className="space-y-8 font-sans">
      {/* Header & Withdraw Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1a1208] dark:text-[#f5f0e8] tracking-tight">
            Earnings &amp; payouts
          </h1>
          <p className="text-sm text-[#6b5e4e] dark:text-[#8a8278] mt-0.5">
            Track your pending holds, available balance, and payouts.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          disabled={stats.availableBalance <= 0}
          className="btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ArrowUpRight className="size-4" />
          Withdraw earnings
        </button>
      </div>

      {/* 24-Hour Hold Explanation */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#b8943d]/[0.06] dark:bg-[#c9a84c]/[0.06] border border-[#b8943d]/20 dark:border-[#c9a84c]/20 text-xs text-[#6b5e4e] dark:text-[#d4cfc7]">
        <Info className="size-4 text-[#b8943d] dark:text-[#c9a84c] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Booking earnings are held in <strong>Pending</strong> for {CANCELLATION_WINDOW_HOURS} hours after payment confirmation to cover the guest free cancellation window. Once {CANCELLATION_WINDOW_HOURS} hours pass without a cancellation or refund, the net amount (97%) moves to <strong>Available Balance</strong> for withdrawal.
        </p>
      </div>

      {/* Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Pending (On Hold) */}
        <div className="bg-white dark:bg-[#141310] rounded-2xl p-4.5 shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] border border-amber-200 dark:border-[rgba(245,158,11,0.2)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-[#fcd34d]">
              Pending ({CANCELLATION_WINDOW_HOURS}h Hold)
            </span>
            <div className="p-2 bg-amber-50 dark:bg-[rgba(245,158,11,0.08)] rounded-xl text-amber-600 dark:text-[#fcd34d]">
              <Clock className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-xl font-black text-amber-600 dark:text-[#fcd34d]">
              {stats.pendingEarnings.toLocaleString()}{" "}
              <span className="text-xs font-semibold">ETB</span>
            </p>
            <p className="text-[10px] text-[#6b5e4e] dark:text-[#8a8278] mt-0.5">
              Unlocks after {CANCELLATION_WINDOW_HOURS}h window
            </p>
          </div>
        </div>

        {/* Cleared Gross */}
        <div className="bg-white dark:bg-[#141310] rounded-2xl p-4.5 shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] border border-black/[0.08] dark:border-[#fff8dc]/[0.06] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b5e4e] dark:text-[#8a8278]">
              Cleared Gross
            </span>
            <div className="p-2 bg-blue-50 dark:bg-[rgba(59,130,246,0.08)] rounded-xl text-blue-600 dark:text-[#93c5fd]">
              <ArrowDownLeft className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-xl font-black text-[#1a1208] dark:text-[#f5f0e8]">
              {stats.totalEarned.toLocaleString()}{" "}
              <span className="text-xs font-semibold text-[#6b5e4e] dark:text-[#8a8278]">ETB</span>
            </p>
            <p className="text-[10px] text-[#6b5e4e] dark:text-[#524d47] mt-0.5">
              Fee: -{stats.platformFeesDeducted.toLocaleString()} ETB (3%)
            </p>
          </div>
        </div>

        {/* Cleared Earnings (97%) */}
        <div className="bg-white dark:bg-[#141310] rounded-2xl p-4.5 shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] border border-[#b8943d]/20 dark:border-[rgba(201,168,76,0.18)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#b8943d] dark:text-[#c9a84c]">
              Cleared Net (97%)
            </span>
            <div className="p-2 bg-[#b8943d]/10 dark:bg-[rgba(201,168,76,0.08)] rounded-xl text-[#b8943d] dark:text-[#c9a84c]">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-xl font-black text-[#b8943d] dark:text-[#c9a84c]">
              {stats.hostEarnings.toLocaleString()}{" "}
              <span className="text-xs font-semibold text-[#b8943d] dark:text-[#c9a84c]">ETB</span>
            </p>
            <p className="text-[10px] text-[#b8943d]/80 dark:text-[#8a8278] mt-0.5 font-medium">
              Past {CANCELLATION_WINDOW_HOURS}h window
            </p>
          </div>
        </div>

        {/* Total Withdrawn */}
        <div className="bg-white dark:bg-[#141310] rounded-2xl p-4.5 shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] border border-black/[0.08] dark:border-[#fff8dc]/[0.06] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b5e4e] dark:text-[#8a8278]">
              Total Withdrawn
            </span>
            <div className="p-2 bg-black/5 dark:bg-[#fff8dc]/[0.04] rounded-xl text-[#6b5e4e] dark:text-[#8a8278]">
              <ArrowUpRight className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-xl font-black text-[#1a1208] dark:text-[#f5f0e8]">
              - {stats.totalWithdrawn.toLocaleString()}{" "}
              <span className="text-xs font-semibold text-[#6b5e4e] dark:text-[#8a8278]">ETB</span>
            </p>
            <p className="text-[10px] text-[#6b5e4e] dark:text-[#524d47] mt-0.5">
              Transferred to accounts
            </p>
          </div>
        </div>

        {/* Available Balance */}
        <div className="bg-gradient-to-br from-[#1c1a16] to-[#141310] text-white rounded-2xl p-4.5 shadow-md border border-[#c9a84c]/30 flex flex-col justify-between sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#c9a84c]">
              Available Balance
            </span>
            <div className="p-2 bg-[#c9a84c]/20 rounded-xl text-[#c9a84c]">
              <Wallet className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-[#f5f0e8]">
              {stats.availableBalance.toLocaleString()}{" "}
              <span className="text-xs font-semibold text-[#c9a84c]">ETB</span>
            </p>
            <p className="text-[10px] text-[#8a8278] mt-0.5 font-medium">Ready for withdrawal</p>
          </div>
        </div>
      </div>

      {/* Deposit History Section */}
      <div className="bg-white dark:bg-[#141310] rounded-2xl border border-black/[0.08] dark:border-[#fff8dc]/[0.06] shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.06] dark:border-[#fff8dc]/[0.05] flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#1a1208] dark:text-[#f5f0e8] text-sm">
              Payment Deposits &amp; Revenue Breakdown
            </h2>
            <p className="text-xs text-[#6b5e4e] dark:text-[#8a8278]">
              Successful guest booking payments with 3% platform fee and net earnings calculation
            </p>
          </div>
          <span className="text-xs font-bold text-[#b8943d] dark:text-[#c9a84c] bg-[#b8943d]/10 dark:bg-[rgba(201,168,76,0.08)] px-2.5 py-1 rounded-lg">
            {deposits.length} Received
          </span>
        </div>

        {deposits.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <ArrowDownLeft className="size-8 text-[#6b5e4e] dark:text-[#524d47] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#1a1208] dark:text-[#f5f0e8]">
              No deposit history yet
            </p>
            <p className="text-xs text-[#6b5e4e] dark:text-[#8a8278]">
              Deposits will show up here automatically when guests pay for bookings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f5f3ef] dark:bg-[#fff8dc]/[0.02] text-[#6b5e4e] dark:text-[#524d47] border-b border-black/[0.06] dark:border-[#fff8dc]/[0.05] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Renter</th>
                  <th className="px-6 py-3">Property</th>
                  <th className="px-6 py-3">Stay</th>
                  <th className="px-6 py-3">Total Paid</th>
                  <th className="px-6 py-3 text-amber-600 dark:text-[#fcd34d]">Platform Fee (3%)</th>
                  <th className="px-6 py-3 text-[#b8943d] dark:text-[#c9a84c]">Your Earnings (97%)</th>
                  <th className="px-6 py-3">Availability / Unlock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-[#fff8dc]/[0.04] font-medium text-[#1a1208] dark:text-[#d4cfc7]">
                {deposits.map((item) => {
                  const fee = calculatePlatformFee(item.amount);
                  const net = calculateNetAmount(item.amount);

                  return (
                    <tr key={item.id} className="hover:bg-black/[0.02] dark:hover:bg-[#fff8dc]/[0.02] transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-[#6b5e4e] dark:text-[#8a8278]">
                        {new Date(item.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-6 py-4 font-semibold text-[#1a1208] dark:text-[#f5f0e8]">
                        {item.renterName || item.renterEmail}
                      </td>
                      <td className="px-6 py-4 max-w-[180px] truncate text-[#6b5e4e] dark:text-[#8a8278]">
                        {item.propertyTitle}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[#6b5e4e] dark:text-[#8a8278]">
                        {item.nights} {item.nights === 1 ? "night" : "nights"}
                      </td>
                      <td className="px-6 py-4 font-extrabold text-[#1a1208] dark:text-[#f5f0e8] whitespace-nowrap">
                        {item.amount.toLocaleString()} ETB
                      </td>
                      <td className="px-6 py-4 font-semibold text-amber-600 dark:text-[#fcd34d] whitespace-nowrap">
                        - {fee.toLocaleString()} ETB
                      </td>
                      <td className="px-6 py-4 font-extrabold text-[#b8943d] dark:text-[#c9a84c] whitespace-nowrap">
                        {item.isRefunded ? "0 ETB" : `+ ${net.toLocaleString()} ETB`}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {item.isRefunded ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 dark:bg-[#ef4444]/10 text-red-700 dark:text-[#fca5a5] border border-red-200 dark:border-[#ef4444]/20">
                            REFUNDED (Excluded)
                          </span>
                        ) : item.isAvailable ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-[rgba(34,197,94,0.08)] text-emerald-700 dark:text-[#86efac] border border-emerald-200 dark:border-[rgba(34,197,94,0.15)]">
                            <CheckCircle2 className="size-3" /> Available
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-[#f59e0b]/10 text-amber-700 dark:text-[#fcd34d] border border-amber-200 dark:border-[#f59e0b]/20">
                              <Clock className="size-3" /> Pending Hold
                            </span>
                            <p className="text-[10px] text-[#6b5e4e] dark:text-[#8a8278]">
                              Unlocks {new Date(item.unlocksAt).toLocaleString()}
                            </p>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Withdrawal History Section */}
      <div className="bg-white dark:bg-[#141310] rounded-2xl border border-black/[0.08] dark:border-[#fff8dc]/[0.06] shadow-xs dark:shadow-[0_1px_0_rgba(255,255,255,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.06] dark:border-[#fff8dc]/[0.05] flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#1a1208] dark:text-[#f5f0e8] text-sm">
              Withdrawal History
            </h2>
            <p className="text-xs text-[#6b5e4e] dark:text-[#8a8278]">
              Payout transfer requests
            </p>
          </div>
          <span className="text-xs font-bold text-[#b8943d] dark:text-[#c9a84c] bg-[#b8943d]/10 dark:bg-[rgba(201,168,76,0.08)] px-2.5 py-1 rounded-lg">
            {withdrawals.length} Requests
          </span>
        </div>

        {withdrawals.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <ArrowUpRight className="size-8 text-[#6b5e4e] dark:text-[#524d47] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#1a1208] dark:text-[#f5f0e8]">
              No withdrawal requests yet
            </p>
            <p className="text-xs text-[#6b5e4e] dark:text-[#8a8278]">
              Click &quot;Withdraw earnings&quot; above to request a payout transfer.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f5f3ef] dark:bg-[#fff8dc]/[0.02] text-[#6b5e4e] dark:text-[#524d47] border-b border-black/[0.06] dark:border-[#fff8dc]/[0.05] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Date Requested</th>
                  <th className="px-6 py-3">Requested</th>
                  <th className="px-6 py-3 text-amber-600 dark:text-[#fcd34d]">Fee (3%)</th>
                  <th className="px-6 py-3 text-[#b8943d] dark:text-[#c9a84c]">Net Transferred</th>
                  <th className="px-6 py-3">Destination</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Chapa Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-[#fff8dc]/[0.04] font-medium text-[#1a1208] dark:text-[#d4cfc7]">
                {withdrawals.map((item) => (
                  <tr key={item.id} className="hover:bg-black/[0.02] dark:hover:bg-[#fff8dc]/[0.02] transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-[#6b5e4e] dark:text-[#8a8278]">
                      {new Date(item.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-6 py-4 font-semibold text-[#1a1208] dark:text-[#f5f0e8] whitespace-nowrap">
                      {item.amount.toLocaleString()} ETB
                    </td>
                    <td className="px-6 py-4 font-semibold text-amber-600 dark:text-[#fcd34d] whitespace-nowrap">
                      - {item.platformFee.toLocaleString()} ETB
                    </td>
                    <td className="px-6 py-4 font-extrabold text-[#b8943d] dark:text-[#c9a84c] whitespace-nowrap">
                      {item.netAmount.toLocaleString()} ETB
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="capitalize font-semibold text-[#1a1208] dark:text-[#f5f0e8]">{item.accountType}</span>{" "}
                      <span className="text-[#6b5e4e] dark:text-[#8a8278] font-mono">({maskAccountNumber(item.accountNumber)})</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-[rgba(34,197,94,0.08)] text-emerald-700 dark:text-[#86efac] border border-emerald-200 dark:border-[rgba(34,197,94,0.15)]">
                        <CheckCircle2 className="size-3" /> COMPLETED
                      </span>
                    </td>
                    <td className="px-6 py-4 max-w-[150px] truncate text-[#6b5e4e] dark:text-[#8a8278] font-mono text-[10px]">
                      {item.chapaReference || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Withdrawal Modal Component */}
      <WithdrawalModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        availableBalance={stats.availableBalance}
      />
    </div>
  );
}
