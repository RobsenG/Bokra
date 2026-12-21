import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { confirmBookingPayment } from "@/lib/booking-events";

// Shared logic for processing the payment status update
async function processPayment(tx_ref: string, status: string) {
  if (!tx_ref || !status) {
    throw new Error("Missing required fields");
  }

  // Reference format: booking-${bookingId}
  const bookingId = tx_ref.replace("booking-", "");
  const isSuccess = status.toUpperCase() === "SUCCESS";

  if (isSuccess) {
    await confirmBookingPayment(bookingId, tx_ref);
    return bookingId;
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, totalPrice: true },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  await prisma.$transaction([
    prisma.payment.upsert({
      where: { bookingId },
      update: { status: "FAILED" },
      create: {
        bookingId,
        amount: booking.totalPrice,
        currency: "ETB",
        status: "FAILED",
        chapaReference: tx_ref,
      },
    }),
    prisma.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED" },
    }),
  ]);

  return bookingId;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const tx_ref = searchParams.get("tx_ref") || searchParams.get("trx_ref");
    const status = searchParams.get("status");

    console.log(`[Webhook GET] Received tx_ref: ${tx_ref}, status: ${status}`);

    if (!tx_ref || !status) {
      return NextResponse.redirect(new URL("/payment/failed", req.url));
    }

    const bookingId = await processPayment(tx_ref, status);
    console.log(`[Webhook GET] Processed bookingId: ${bookingId}`);

    if (status.toUpperCase() === "SUCCESS") {
      return NextResponse.redirect(
        new URL(`/renter/bookings?message=Booking confirmed successfully!`, req.url)
      );
    } else {
      return NextResponse.redirect(
        new URL(`/renter/bookings?error=Payment was declined or failed.`, req.url)
      );
    }
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to verify payment.";
    console.error("[Webhook GET Error]:", error);
    return NextResponse.redirect(
      new URL(`/renter/bookings?error=${encodeURIComponent(message)}`, req.url)
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const tx_ref = body.tx_ref || body.trx_ref;
    const status = body.status;

    console.log(`[Webhook POST] Received tx_ref: ${tx_ref}, status: ${status}`);

    await processPayment(tx_ref, status);

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Internal Server Error";
    console.error("[Webhook POST Error]:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
