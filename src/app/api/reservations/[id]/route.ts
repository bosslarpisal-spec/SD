import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectDB from "@/lib/mongodb";
import Reservation from "@/models/Reservation";
import User from "@/models/User";
import { sendPenaltyEmail } from "@/lib/mail";

const FOUR_HOURS = 4 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

export async function PATCH(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const reservation = await Reservation.findById(params.id);

  if (!reservation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (reservation.userEmail !== session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!["upcoming", "confirmed"].includes(reservation.status)) {
    return NextResponse.json(
      { error: "Cannot cancel a reservation that is not upcoming or confirmed" },
      { status: 400 }
    );
  }

  // Cannot cancel after the booking has started (Bangkok UTC+7)
  const bookingStartMs = Date.parse(`${reservation.date}T${reservation.startTime}:00+07:00`);
  const now = Date.now();
  if (now >= bookingStartMs) {
    return NextResponse.json(
      { error: "Cannot cancel a reservation that has already started" },
      { status: 400 }
    );
  }

  reservation.status = "cancelled";
  reservation.cancelledAt = new Date();
  await reservation.save();

  // Apply 24-hour penalty if cancelling within 4 hours of start time
  const withinFourHours = bookingStartMs - now < FOUR_HOURS;
  if (withinFourHours) {
    try {
      const user = await User.findOne({ email: session.user.email });
      if (user) {
        const now = new Date();
        const currentPenaltyUntil = user.penaltyUntil ? new Date(user.penaltyUntil) : null;
        
        // If already has active penalty, extend it by 24 hours. Otherwise, set to 24 hours from now.
        if (currentPenaltyUntil && currentPenaltyUntil > now) {
          user.penaltyUntil = new Date(currentPenaltyUntil.getTime() + TWENTY_FOUR_HOURS);
        } else {
          user.penaltyUntil = new Date(now.getTime() + TWENTY_FOUR_HOURS);
        }
        
        await user.save();
        await sendPenaltyEmail(user.email, user.name, user.penaltyUntil);
      }
    } catch (penaltyErr) {
      console.error("Penalty application failed:", penaltyErr);
    }
  }

  return NextResponse.json(reservation);
}
