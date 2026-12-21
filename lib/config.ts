const rawWindowHours = Number(process.env.CANCELLATION_WINDOW_HOURS ?? 24);

export const CANCELLATION_WINDOW_HOURS =
  Number.isFinite(rawWindowHours) && rawWindowHours > 0 ? rawWindowHours : 24;

export const PLATFORM_FEE_PERCENT = 3;

export function getCancellationDeadline(confirmedAt: Date | string): Date {
  const start = new Date(confirmedAt);
  return new Date(start.getTime() + CANCELLATION_WINDOW_HOURS * 60 * 60 * 1000);
}

export function getFundsUnlockTime(confirmedAt: Date | string): Date {
  return getCancellationDeadline(confirmedAt);
}

export function isPastCancellationWindow(
  confirmedAt: Date | string,
  now: Date = new Date()
): boolean {
  return now.getTime() >= getCancellationDeadline(confirmedAt).getTime();
}

export function evaluateCancellationEligibility({
  status,
  confirmedAt,
  checkIn,
  now = new Date(),
}: {
  status: string;
  confirmedAt: Date | string | null | undefined;
  checkIn: Date | string;
  now?: Date;
}): {
  allowed: boolean;
  remainingHours: number;
  reason?: string;
} {
  if (status === "COMPLETED") {
    return {
      allowed: false,
      remainingHours: 0,
      reason: "Completed bookings cannot be cancelled.",
    };
  }

  if (status === "CANCELLED") {
    return {
      allowed: false,
      remainingHours: 0,
      reason: "This booking is already cancelled.",
    };
  }

  const checkInDate = new Date(checkIn);
  if (now.getTime() >= checkInDate.getTime()) {
    return {
      allowed: false,
      remainingHours: 0,
      reason: "Bookings that have already started cannot be cancelled.",
    };
  }

  // Unpaid PENDING bookings can still be cancelled before check-in
  if (status === "PENDING") {
    return {
      allowed: true,
      remainingHours: CANCELLATION_WINDOW_HOURS,
    };
  }

  if (!confirmedAt) {
    return {
      allowed: false,
      remainingHours: 0,
      reason: `Free cancellation is only available within ${CANCELLATION_WINDOW_HOURS} hours of payment confirmation.`,
    };
  }

  const deadline = getCancellationDeadline(confirmedAt);
  const remainingMs = deadline.getTime() - now.getTime();

  if (remainingMs <= 0) {
    return {
      allowed: false,
      remainingHours: 0,
      reason: `The ${CANCELLATION_WINDOW_HOURS}-hour free cancellation window has closed.`,
    };
  }

  const remainingHours = Math.max(1, Math.ceil(remainingMs / (1000 * 60 * 60)));
  return {
    allowed: true,
    remainingHours,
  };
}
