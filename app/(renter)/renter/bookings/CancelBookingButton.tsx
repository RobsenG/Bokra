"use client";

import { useState } from "react";
import { cancelBooking } from "./actions";

interface CancelBookingButtonProps {
  bookingId: string;
  disabled?: boolean;
  remainingHours?: number;
  isPaid?: boolean;
}

export default function CancelBookingButton({
  bookingId,
  disabled = false,
  remainingHours,
  isPaid = false,
}: CancelBookingButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleCancel = async () => {
    const confirmMessage = isPaid
      ? "Are you sure you want to cancel this booking? You will receive a full refund."
      : "Are you sure you want to cancel this pending booking?";
    const confirm = window.confirm(confirmMessage);
    if (!confirm) return;

    setLoading(true);
    try {
      const result = await cancelBooking(bookingId);
      if (result?.refundAmount && result.refundAmount > 0) {
        alert(
          `Booking cancelled. Full refund of ${result.refundAmount.toLocaleString()} ETB issued (Ref: ${result.refundReference}).`
        );
      } else {
        alert("Booking cancelled successfully.");
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to cancel booking. Please try again.";
      alert(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={handleCancel}
        disabled={loading || disabled}
        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 dark:bg-[#ef4444]/10 dark:hover:bg-[#ef4444]/20 dark:text-[#fca5a5] border border-red-200 dark:border-[#ef4444]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {loading ? "Cancelling..." : "Cancel Booking"}
      </button>
      {isPaid && typeof remainingHours === "number" && remainingHours > 0 && (
        <span className="text-[10px] text-[#6b5e4e] dark:text-[#8a8278] font-medium">
          Free cancellation for {remainingHours} more{" "}
          {remainingHours === 1 ? "hour" : "hours"}
        </span>
      )}
    </div>
  );
}
