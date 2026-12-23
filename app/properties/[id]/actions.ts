"use server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { initializeChapaPayment } from "@/lib/chapa";
import { revalidatePath } from "next/cache";

// 15-minute payment timeout mechanism
export async function expireOldPendingBookings() {
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
  
  const oldPendingBookings = await prisma.booking.findMany({
    where: {
      status: "PENDING",
      createdAt: {
        lt: fifteenMinutesAgo,
      },
    },
    include: { payment: true },
  });

  if (oldPendingBookings.length === 0) return;

  const bookingIds = oldPendingBookings.map((b: any) => b.id);

  await prisma.$transaction([
    prisma.booking.updateMany({
      where: { id: { in: bookingIds } },
      data: { status: "CANCELLED" },
    }),
    prisma.payment.updateMany({
      where: { bookingId: { in: bookingIds } },
      data: { status: "FAILED" },
    }),
  ]);
  
  console.log(`[Job] Expired ${bookingIds.length} pending bookings.`);
}

export async function bookProperty(propertyId: string, checkInStr: string, checkOutStr: string) {
  // Clean up stale pending bookings before checking availability
  await expireOldPendingBookings();

  const session = await auth();

  if (!session?.user) {
    throw new Error("You must be logged in to book a property.");
  }

  if (session.user.role !== "RENTER") {
    if (session.user.role === "HOST") {
      throw new Error("Host accounts cannot book properties. Please use a renter account to book a stay.");
    }
    throw new Error("Only renter accounts are allowed to make bookings.");
  }

  // Get full user details for payment gateway
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    throw new Error("User session invalid.");
  }

  const checkIn = new Date(checkInStr);
  const checkOut = new Date(checkOutStr);

  if (checkIn >= checkOut) {
    throw new Error("Check-out date must be after check-in date.");
  }

  // Find the property to calculate price
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
  });

  if (!property) {
    throw new Error("Property not found.");
  }

  if (property.hostId === session.user.id) {
    throw new Error("You cannot book your own property.");
  }

  // Calculate total price
  const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
  const totalPrice = Number(property.pricePerNight) * nights;

  // Availability Logic: Check for overlapping bookings
  const overlapping = await prisma.booking.findFirst({
    where: {
      propertyId,
      status: { in: ["PENDING", "CONFIRMED"] },
      AND: [
        { checkIn: { lt: checkOut } },
        { checkOut: { gt: checkIn } }
      ]
    }
  });

  if (overlapping) {
    const formatBookedDate = (date: Date) =>
      date.toLocaleDateString("en-ET", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });

    return {
      message:
        `This property is already booked from ${formatBookedDate(overlapping.checkIn)} to ${formatBookedDate(overlapping.checkOut)}. Please choose different dates.`,
    };
  }

  // Create booking
  const booking = await prisma.booking.create({
    data: {
      checkIn,
      checkOut,
      totalPrice,
      renterId: session.user.id,
      propertyId,
      status: "PENDING",
    },
  });

  // Split name for Chapa parameters
  const [firstName = "Guest", lastName = "User"] = (user.name || "").split(" ");

  // Initialize Chapa payment flow
  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const checkoutUrl = await initializeChapaPayment({
    amount: totalPrice,
    email: user.email,
    firstName,
    lastName,
    txRef: `booking-${booking.id}`,
    returnUrl: `${baseUrl}/payment/success?bookingId=${booking.id}`,
  });

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/renter/bookings");

  return { checkoutUrl };
}

export async function postReview(propertyId: string, rating: number, comment: string) {
  const session = await auth();

  if (!session?.user) {
    throw new Error("You must be logged in to review a property.");
  }

  if (session.user.role !== "RENTER") {
    if (session.user.role === "HOST") {
      throw new Error("Host accounts cannot leave reviews on properties.");
    }
    throw new Error("Only renter accounts are allowed to leave reviews.");
  }

  // Check if the user has completed a booking for this property
  const hasStayed = await prisma.booking.findFirst({
    where: {
      propertyId,
      renterId: session.user.id,
      status: { in: ["CONFIRMED", "COMPLETED"] },
    },
  });

  if (!hasStayed) {
    throw new Error("You can only review properties you have booked and stayed at.");
  }

  // Check if they already reviewed
  const existingReview = await prisma.review.findFirst({
    where: {
      propertyId,
      renterId: session.user.id,
    },
  });

  if (existingReview) {
    throw new Error("You have already reviewed this property.");
  }

  if (rating < 1 || rating > 5) {
    throw new Error("Rating must be between 1 and 5.");
  }

  await prisma.review.create({
    data: {
      propertyId,
      renterId: session.user.id,
      rating,
      comment,
    },
  });

  revalidatePath(`/properties/${propertyId}`);
}
