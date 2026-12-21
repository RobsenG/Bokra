"use server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { cancelBookingWithRefund } from "@/lib/booking-events";

export async function cancelBookingAdmin(bookingId: string, reason: string) {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    return { error: "Unauthorized. Admin access required." };
  }

  if (!reason || reason.trim().length < 5) {
    return { error: "Please provide a reason for cancelling this booking." };
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { property: { select: { title: true, id: true } } },
  });

  if (!booking) {
    return { error: "Booking not found." };
  }

  if (booking.status === "CANCELLED") {
    return { error: "Booking is already cancelled." };
  }

  await cancelBookingWithRefund({
    bookingId,
    cancelledBy: "admin",
  });

  await prisma.adminNotification.create({
    data: {
      type: "BOOKING_CANCELLED_BY_ADMIN",
      message: `Admin cancelled booking ${bookingId.slice(0, 8)} for "${booking.property.title}". Reason: ${reason.trim()}`,
      propertyId: booking.propertyId,
    },
  });

  revalidatePath("/admin/bookings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/revenue");
  revalidatePath("/host/bookings");
  revalidatePath("/host/revenue");
  revalidatePath("/renter/bookings");

  return { success: true };
}
