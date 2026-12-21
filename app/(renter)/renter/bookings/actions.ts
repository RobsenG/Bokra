"use server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { initializeChapaPayment } from "@/lib/chapa";
import { evaluateCancellationEligibility } from "@/lib/config";
import { cancelBookingWithRefund } from "@/lib/booking-events";

export async function cancelBooking(bookingId: string) {
  const session = await auth();

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      payment: true,
    },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  if (booking.renterId !== session.user.id) {
    throw new Error("You do not have permission to cancel this booking");
  }

  const confirmedAt = booking.payment?.paidAt || booking.payment?.createdAt || null;
  const eligibility = evaluateCancellationEligibility({
    status: booking.status,
    confirmedAt,
    checkIn: booking.checkIn,
  });

  if (!eligibility.allowed) {
    throw new Error(eligibility.reason || "This booking can no longer be cancelled.");
  }

  const result = await cancelBookingWithRefund({
    bookingId,
    cancelledBy: "renter",
  });

  revalidatePath("/renter/bookings");
  revalidatePath("/host/bookings");
  revalidatePath("/host/revenue");
  revalidatePath("/host/dashboard");
  revalidatePath(`/properties/${booking.propertyId}`);

  return result;
}

export async function retryPayment(bookingId: string) {
  const session = await auth();

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId, renterId: session.user.id },
    include: { renter: true },
  });

  if (!booking || booking.status !== "PENDING") {
    throw new Error("Invalid booking");
  }

  const [firstName = "Guest", lastName = "User"] = (booking.renter.name || "").split(" ");
  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";

  const checkoutUrl = await initializeChapaPayment({
    amount: Number(booking.totalPrice),
    email: booking.renter.email,
    firstName,
    lastName,
    txRef: `booking-${booking.id}`,
    returnUrl: `${baseUrl}/payment/success?bookingId=${booking.id}`,
  });

  return { checkoutUrl };
}
