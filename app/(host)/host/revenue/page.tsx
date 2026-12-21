import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getRevenueStats } from "./actions";
import RevenueClient from "./RevenueClient";
import { redirect } from "next/navigation";
import { getFundsUnlockTime, isPastCancellationWindow } from "@/lib/config";

export default async function HostRevenuePage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const hostId = session.user.id;
  const now = new Date();

  const stats = await getRevenueStats(hostId);

  const rawDeposits = await prisma.payment.findMany({
    where: {
      status: { in: ["SUCCESS", "REFUNDED"] },
      booking: {
        property: { hostId },
      },
    },
    include: {
      booking: {
        include: {
          renter: { select: { name: true, email: true } },
          property: { select: { title: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const deposits = rawDeposits.map((d) => {
    const checkIn = new Date(d.booking.checkIn);
    const checkOut = new Date(d.booking.checkOut);
    const nights = Math.max(
      1,
      Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24))
    );
    const confirmedAt = d.paidAt || d.createdAt;
    const unlocksAt = getFundsUnlockTime(confirmedAt);
    const isRefunded =
      d.status === "REFUNDED" || d.booking.status === "CANCELLED";
    const isAvailable = !isRefunded && isPastCancellationWindow(confirmedAt, now);

    return {
      id: d.id,
      createdAt: d.createdAt.toISOString(),
      amount: Number(d.amount),
      chapaReference: d.chapaReference,
      status: d.status,
      bookingStatus: d.booking.status,
      isRefunded,
      isAvailable,
      unlocksAt: unlocksAt.toISOString(),
      renterName: d.booking.renter.name || "Guest",
      renterEmail: d.booking.renter.email,
      propertyTitle: d.booking.property.title,
      nights,
    };
  });

  const rawWithdrawals = await prisma.withdrawalRequest.findMany({
    where: { hostId },
    orderBy: { createdAt: "desc" },
  });

  const withdrawals = rawWithdrawals.map((w) => ({
    id: w.id,
    createdAt: w.createdAt.toISOString(),
    amount: Number(w.amount),
    platformFee: Number(w.platformFee || 0),
    netAmount: Number(w.netAmount || w.amount),
    accountType: w.accountType,
    accountNumber: w.accountNumber,
    accountName: w.accountName,
    status: w.status,
    note: w.note,
    chapaReference: w.chapaReference,
  }));

  return (
    <RevenueClient
      stats={stats}
      deposits={deposits}
      withdrawals={withdrawals}
    />
  );
}
