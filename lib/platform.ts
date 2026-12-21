import prisma from "@/lib/prisma";
import {
  PLATFORM_FEE_PERCENT,
  CANCELLATION_WINDOW_HOURS,
  getFundsUnlockTime,
  isPastCancellationWindow,
} from "@/lib/config";

export { PLATFORM_FEE_PERCENT, CANCELLATION_WINDOW_HOURS };

export function calculatePlatformFee(amount: number): number {
  return Math.round(((amount * PLATFORM_FEE_PERCENT) / 100) * 100) / 100;
}

export function calculateNetAmount(amount: number): number {
  return Math.round((amount - calculatePlatformFee(amount)) * 100) / 100;
}

export interface HostBalanceBreakdown {
  totalEarned: number;
  platformFeesDeducted: number;
  hostEarnings: number;
  pendingGross: number;
  pendingFees: number;
  pendingEarnings: number;
  totalWithdrawn: number;
  availableBalance: number;
  pendingWithdrawals: number;
  refundedCount: number;
  refundedAmount: number;
}

export async function getHostAvailableBalance(
  hostId: string,
  now: Date = new Date()
): Promise<HostBalanceBreakdown> {
  let totalEarned = 0;
  let pendingGross = 0;
  let refundedCount = 0;
  let refundedAmount = 0;

  try {
    const bookings = await prisma.booking.findMany({
      where: {
        property: { hostId },
        status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED"] },
      },
      include: {
        payment: true,
      },
    });

    for (const booking of bookings) {
      const paymentStatus = booking.payment?.status;
      if (
        booking.status === "CANCELLED" ||
        paymentStatus === "REFUNDED" ||
        paymentStatus === "FAILED"
      ) {
        if (paymentStatus === "REFUNDED") {
          refundedCount += 1;
          refundedAmount += Number(
            booking.payment?.refundAmount ?? booking.payment?.amount ?? booking.totalPrice ?? 0
          );
        }
        continue;
      }

      if (booking.payment && paymentStatus !== "SUCCESS") {
        continue;
      }

      const amount = Number(booking.payment?.amount ?? booking.totalPrice ?? 0);
      const confirmedAt =
        booking.payment?.paidAt || booking.payment?.createdAt || booking.createdAt;

      if (isPastCancellationWindow(confirmedAt, now)) {
        totalEarned += amount;
      } else {
        pendingGross += amount;
      }
    }
  } catch (err) {
    console.error("[Platform Balance Error] Failed to aggregate host earnings:", err);
  }

  totalEarned = Math.round(totalEarned * 100) / 100;
  pendingGross = Math.round(pendingGross * 100) / 100;
  refundedAmount = Math.round(refundedAmount * 100) / 100;

  const platformFeesDeducted = calculatePlatformFee(totalEarned);
  const hostEarnings = calculateNetAmount(totalEarned);
  const pendingFees = calculatePlatformFee(pendingGross);
  const pendingEarnings = calculateNetAmount(pendingGross);

  let totalWithdrawn = 0;
  try {
    const completedWithdrawals = await prisma.withdrawalRequest.aggregate({
      where: {
        hostId,
        status: "COMPLETED",
      },
      _sum: { netAmount: true },
    });
    totalWithdrawn = Number(completedWithdrawals._sum.netAmount || 0);
  } catch (err) {
    console.error("[Platform Balance Error] Failed to aggregate withdrawals:", err);
  }

  let pendingWithdrawals = 0;
  try {
    const pendingWithdrawalsResult = await prisma.withdrawalRequest.aggregate({
      where: {
        hostId,
        status: { in: ["PENDING", "PROCESSING"] },
      },
      _sum: { netAmount: true },
    });
    pendingWithdrawals = Number(pendingWithdrawalsResult._sum.netAmount || 0);
  } catch (err) {
    console.error("[Platform Balance Error] Failed to aggregate pending withdrawals:", err);
  }

  // Only cleared earnings (past the cancellation window and not refunded) can be withdrawn
  const availableBalance = Math.max(
    0,
    Math.round((hostEarnings - totalWithdrawn - pendingWithdrawals) * 100) / 100
  );

  return {
    totalEarned,
    platformFeesDeducted,
    hostEarnings,
    pendingGross,
    pendingFees,
    pendingEarnings,
    totalWithdrawn,
    availableBalance,
    pendingWithdrawals,
    refundedCount,
    refundedAmount,
  };
}

export interface ClearedPlatformEntry {
  id: string;
  bookingId: string;
  amount: number;
  chapaReference: string;
  confirmedAt: Date;
  unlocksAt: Date;
  renterName: string;
  renterEmail: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  hostId: string;
  hostName: string;
  hostEmail: string;
}

export interface PlatformRevenueSummary {
  clearedGrossVolume: number;
  clearedBookingCommission: number;
  pendingGrossVolume: number;
  pendingCommission: number;
  totalWithdrawalFees: number;
  totalPlatformRevenue: number;
  totalPaidToHosts: number;
  totalPlatformWithdrawn: number;
  walletBalance: number;
  refundedCount: number;
  refundedVolume: number;
  pendingBookingsCount: number;
  clearedEntries: ClearedPlatformEntry[];
}

export async function getPlatformRevenueSummary(
  now: Date = new Date()
): Promise<PlatformRevenueSummary> {
  let clearedGrossVolume = 0;
  let pendingGrossVolume = 0;
  let refundedCount = 0;
  let refundedVolume = 0;
  let pendingBookingsCount = 0;
  const clearedEntries: ClearedPlatformEntry[] = [];

  try {
    const bookings = await prisma.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED"] },
      },
      include: {
        payment: true,
        renter: { select: { name: true, email: true } },
        property: {
          select: {
            id: true,
            title: true,
            city: true,
            host: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    for (const b of bookings) {
      const paymentStatus = b.payment?.status;
      if (
        b.status === "CANCELLED" ||
        paymentStatus === "REFUNDED" ||
        paymentStatus === "FAILED"
      ) {
        if (paymentStatus === "REFUNDED") {
          refundedCount += 1;
          refundedVolume += Number(
            b.payment?.refundAmount ?? b.payment?.amount ?? b.totalPrice ?? 0
          );
        }
        continue;
      }

      if (b.payment && paymentStatus !== "SUCCESS") {
        continue;
      }

      const amount = Number(b.payment?.amount ?? b.totalPrice ?? 0);
      const confirmedAt = b.payment?.paidAt || b.payment?.createdAt || b.createdAt;

      if (isPastCancellationWindow(confirmedAt, now)) {
        clearedGrossVolume += amount;
        clearedEntries.push({
          id: b.payment?.id || `fallback-${b.id}`,
          bookingId: b.id,
          amount,
          chapaReference: b.payment?.chapaReference || "CONFIRMED-BOOKING",
          confirmedAt: new Date(confirmedAt),
          unlocksAt: getFundsUnlockTime(confirmedAt),
          renterName: b.renter?.name || "Guest",
          renterEmail: b.renter?.email || "",
          propertyId: b.property.id,
          propertyTitle: b.property.title,
          propertyCity: b.property.city,
          hostId: b.property.host.id,
          hostName: b.property.host.name || "Host",
          hostEmail: b.property.host.email,
        });
      } else {
        pendingGrossVolume += amount;
        pendingBookingsCount += 1;
      }
    }
  } catch (err) {
    console.error("[Platform Revenue Error] Failed to fetch bookings:", err);
  }

  clearedGrossVolume = Math.round(clearedGrossVolume * 100) / 100;
  pendingGrossVolume = Math.round(pendingGrossVolume * 100) / 100;
  refundedVolume = Math.round(refundedVolume * 100) / 100;

  const clearedBookingCommission = calculatePlatformFee(clearedGrossVolume);
  const pendingCommission = calculatePlatformFee(pendingGrossVolume);

  let totalWithdrawalFees = 0;
  let totalPaidToHosts = 0;
  let totalPlatformWithdrawn = 0;

  try {
    const [withdrawalAgg, platformWithdrawnAgg] = await Promise.all([
      prisma.withdrawalRequest.aggregate({
        where: { status: "COMPLETED" },
        _sum: { platformFee: true, netAmount: true },
      }),
      prisma.platformWithdrawal.aggregate({
        where: { status: "COMPLETED" },
        _sum: { netAmount: true },
      }),
    ]);

    totalWithdrawalFees = Number(withdrawalAgg._sum?.platformFee || 0);
    totalPaidToHosts = Number(withdrawalAgg._sum?.netAmount || 0);
    totalPlatformWithdrawn = Number(platformWithdrawnAgg._sum?.netAmount || 0);
  } catch (err) {
    console.error("[Platform Revenue Error] Failed to aggregate withdrawals:", err);
  }

  const totalPlatformRevenue =
    Math.round((clearedBookingCommission + totalWithdrawalFees) * 100) / 100;
  const walletBalance = Math.max(
    0,
    Math.round((clearedBookingCommission - totalPlatformWithdrawn) * 100) / 100
  );

  return {
    clearedGrossVolume,
    clearedBookingCommission,
    pendingGrossVolume,
    pendingCommission,
    totalWithdrawalFees,
    totalPlatformRevenue,
    totalPaidToHosts,
    totalPlatformWithdrawn,
    walletBalance,
    refundedCount,
    refundedVolume,
    pendingBookingsCount,
    clearedEntries,
  };
}
