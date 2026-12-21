import prisma from "@/lib/prisma";
import { refundChapaPayment } from "@/lib/chapa";
import {
  sendBookingConfirmationEmail,
  sendHostBookingNotificationEmail,
  sendBookingCancellationEmail,
  sendHostBookingCancellationEmail,
} from "@/lib/email";

function formatBookingDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export async function confirmBookingPayment(
  bookingId: string,
  chapaReference?: string | null
): Promise<{ alreadyConfirmed: boolean }> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      payment: true,
      property: {
        include: { host: true },
      },
      renter: true,
    },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  const wasAlreadyConfirmed = booking.status === "CONFIRMED";
  const resolvedRef =
    chapaReference || booking.payment?.chapaReference || `booking-${bookingId}`;
  const paidAt = booking.payment?.paidAt || new Date();

  await prisma.$transaction([
    prisma.payment.upsert({
      where: { bookingId },
      update: {
        status: "SUCCESS",
        chapaReference: resolvedRef,
        paidAt,
      },
      create: {
        bookingId,
        amount: booking.totalPrice,
        currency: "ETB",
        status: "SUCCESS",
        chapaReference: resolvedRef,
        paidAt,
      },
    }),
    prisma.booking.update({
      where: { id: bookingId },
      data: { status: "CONFIRMED" },
    }),
  ]);

  if (!wasAlreadyConfirmed) {
    const formattedCheckIn = formatBookingDate(booking.checkIn);
    const formattedCheckOut = formatBookingDate(booking.checkOut);

    if (booking.renter?.email) {
      try {
        const sent = await sendBookingConfirmationEmail({
          email: booking.renter.email,
          name: booking.renter.name || "Guest",
          propertyTitle: booking.property.title,
          propertyAddress: booking.property.address,
          propertyCity: booking.property.city,
          hostName: booking.property.host.name || "Your Host",
          hostEmail: booking.property.host.email,
          hostPhone: booking.property.host.phone ?? null,
          checkIn: formattedCheckIn,
          checkOut: formattedCheckOut,
          totalPrice: Number(booking.totalPrice),
          bookingId: booking.id,
          chapaReference: resolvedRef,
        });
        if (!sent) {
          console.error(
            `[Email Error] Booking confirmation email returned false for renter ${booking.renter.email} (booking ${booking.id})`
          );
        }
      } catch (err) {
        console.error(
          `[Email Error] Failed to send renter confirmation email for booking ${booking.id}:`,
          err
        );
      }
    }

    if (booking.property.host?.email) {
      try {
        const sent = await sendHostBookingNotificationEmail({
          hostEmail: booking.property.host.email,
          hostName: booking.property.host.name || "Host",
          renterName: booking.renter?.name || "Guest",
          propertyTitle: booking.property.title,
          checkIn: formattedCheckIn,
          checkOut: formattedCheckOut,
          totalPrice: Number(booking.totalPrice),
          bookingId: booking.id,
        });
        if (!sent) {
          console.error(
            `[Email Error] Host booking notification email returned false for host ${booking.property.host.email} (booking ${booking.id})`
          );
        }
      } catch (err) {
        console.error(
          `[Email Error] Failed to send host notification email for booking ${booking.id}:`,
          err
        );
      }
    }
  }

  return { alreadyConfirmed: wasAlreadyConfirmed };
}

export async function cancelBookingWithRefund({
  bookingId,
  cancelledBy,
}: {
  bookingId: string;
  cancelledBy: "renter" | "host" | "admin";
}): Promise<{
  refundAmount: number;
  refundReference: string | null;
  refundStatus: string;
}> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      payment: true,
      property: {
        include: { host: true },
      },
      renter: true,
    },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  let refundAmount = 0;
  let refundReference: string | null = null;
  let refundStatus = "No payment charged";

  const hasSuccessfulPayment = booking.payment?.status === "SUCCESS";

  if (hasSuccessfulPayment && booking.payment) {
    const amountToRefund = Number(booking.payment.amount || booking.totalPrice);
    const refundResult = await refundChapaPayment({
      txRef: booking.payment.chapaReference || `booking-${booking.id}`,
      amount: amountToRefund,
    });

    refundAmount = refundResult.amount;
    refundReference = refundResult.refundReference;
    refundStatus = "Refunded (Full Refund)";

    await prisma.$transaction([
      prisma.booking.update({
        where: { id: bookingId },
        data: { status: "CANCELLED" },
      }),
      prisma.payment.update({
        where: { id: booking.payment.id },
        data: {
          status: "REFUNDED",
          refundReference,
          refundAmount,
          refundedAt: new Date(),
        },
      }),
    ]);
  } else {
    await prisma.$transaction([
      prisma.booking.update({
        where: { id: bookingId },
        data: { status: "CANCELLED" },
      }),
      ...(booking.payment
        ? [
            prisma.payment.update({
              where: { id: booking.payment.id },
              data: { status: "FAILED" },
            }),
          ]
        : []),
    ]);
  }

  const formattedCheckIn = formatBookingDate(booking.checkIn);
  const formattedCheckOut = formatBookingDate(booking.checkOut);

  if (booking.renter?.email) {
    try {
      const sent = await sendBookingCancellationEmail({
        email: booking.renter.email,
        name: booking.renter.name || "Guest",
        propertyTitle: booking.property.title,
        bookingId: booking.id,
        checkIn: formattedCheckIn,
        checkOut: formattedCheckOut,
        refundAmount,
        refundStatus,
        refundReference,
        cancelledBy,
      });
      if (!sent) {
        console.error(
          `[Email Error] Cancellation email returned false for renter ${booking.renter.email} (booking ${booking.id})`
        );
      }
    } catch (err) {
      console.error(
        `[Email Error] Failed to send renter cancellation email for booking ${booking.id}:`,
        err
      );
    }
  }

  if (booking.property.host?.email) {
    try {
      const sent = await sendHostBookingCancellationEmail({
        hostEmail: booking.property.host.email,
        hostName: booking.property.host.name || "Host",
        renterName: booking.renter?.name || "Guest",
        propertyTitle: booking.property.title,
        bookingId: booking.id,
        checkIn: formattedCheckIn,
        checkOut: formattedCheckOut,
        cancelledBy,
        refundAmount,
      });
      if (!sent) {
        console.error(
          `[Email Error] Host cancellation email returned false for host ${booking.property.host.email} (booking ${booking.id})`
        );
      }
    } catch (err) {
      console.error(
        `[Email Error] Failed to send host cancellation email for booking ${booking.id}:`,
        err
      );
    }
  }

  return { refundAmount, refundReference, refundStatus };
}
