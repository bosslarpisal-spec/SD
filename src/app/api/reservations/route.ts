// src/app/api/reservations/route.ts
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectDB from "@/lib/mongodb";
import Reservation from "@/models/Reservation";
import Invitation from "@/models/Invitation";
import User from "@/models/User";
import { sendBookingSubmittedEmail, sendInvitationEmail } from "@/lib/mail";

const FIFTEEN_MIN = 15 * 60 * 1000;

// Helper: parse end time from a reservation into a JS timestamp (Bangkok UTC+7)
function getEndTimestamp(r: any): number | null {
  // New-style: has endTime field e.g. "17:00"
  let endTimeStr: string | undefined = r.endTime;

  // Legacy-style: timeSlot e.g. "15:00 - 17:00"
  if (!endTimeStr && r.timeSlot) {
    endTimeStr = r.timeSlot.split(" - ")[1]?.trim();
  }

  if (!endTimeStr || !r.date) return null;

  const ms = Date.parse(`${r.date}T${endTimeStr}:00+07:00`);
  return isNaN(ms) ? null : ms;
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const now = new Date();
    const userEmail = session.user.email;

    // ── 1. Delete cancelled reservations older than 15 minutes ──────────────
    await Reservation.deleteMany({
      userEmail,
      status: "cancelled",
      cancelledAt: { $lte: new Date(now.getTime() - FIFTEEN_MIN) },
    });

    // ── 2. Auto-complete: upcoming/confirmed reservations whose end time has passed ──
    //    Mark them "completed" so the frontend can show them briefly if needed,
    //    OR delete immediately — per spec: delete when end time passes.
    //    We delete all reservations (any status) whose end time is in the past.
    const allReservations = await Reservation.find({ userEmail });

    const expiredIds: any[] = [];
    for (const r of allReservations) {
      const endMs = getEndTimestamp(r);
      if (endMs !== null && now.getTime() >= endMs) {
        expiredIds.push(r._id);
      }
    }

    if (expiredIds.length > 0) {
      await Reservation.deleteMany({ _id: { $in: expiredIds } });
      await Invitation.deleteMany({ reservation: { $in: expiredIds } });
    }

    // ── 3. Auto-cancel sports with unmet threshold after countdown expires ──
    const pendingSports = await Reservation.find({
      userEmail,
      status: "upcoming",
      facilityType: "sports",
      countdownDeadline: { $lt: now },
    });

    for (const r of pendingSports) {
      const accepted =
        r.invitees?.filter((i: { status: string }) => i.status === "accepted")
          .length || 0;
      const threshold = Math.ceil((r.minPlayers ?? 2) / 2);
      if (accepted < threshold) {
        r.status = "cancelled";
        r.cancelledAt = now;
        await r.save();
      }
    }

    // ── 4. Fetch owned reservations ─────────────────────────────────────────
    const ownedReservations = await Reservation.find({ userEmail }).lean();

    const reservationIds = ownedReservations.map((r: any) => r._id);
    const allOwnedInvites = await Invitation.find({
      reservation: { $in: reservationIds },
    })
      .populate("receiver", "email name")
      .lean();

    const inviteMap = new Map<string, any[]>();
    for (const inv of allOwnedInvites) {
      const key = (inv as any).reservation.toString();
      if (!inviteMap.has(key)) inviteMap.set(key, []);
      inviteMap.get(key)!.push(inv);
    }

    const ownedWithInvites = ownedReservations.map((res: any) => {
      const invites = inviteMap.get(res._id.toString()) ?? [];
      return {
        ...res,
        id: res._id.toString(),
        role: "host" as const,
        invitationDetails: invites.map((i: any) => ({
          email: i.receiver?.email || i.receiverEmail || "Unknown",
          name: i.receiver?.name || "Unknown",
          status: i.status,
          expiresAt: i.expiresAt?.toISOString(),
        })),
      };
    });

    // ── 5. Fetch received invitations ───────────────────────────────────────
    const user = await User.findOne({ email: userEmail });
    const receivedInvites = user
      ? await Invitation.find({ receiver: user._id })
          .populate("sender", "name email")
          .populate("reservation")
          .lean()
      : [];

    // Filter out invitations whose reservation end time has already passed
    const invitations = receivedInvites
      .filter((inv: any) => {
        if (!inv.reservation || !inv.sender) return false;
        const endMs = getEndTimestamp(inv.reservation);
        if (endMs !== null && now.getTime() >= endMs) return false; // hide expired
        return true;
      })
      .map((inv: any) => ({
        ...inv.reservation,
        id: inv.reservation._id.toString(),
        invitationId: inv._id.toString(),
        senderName: inv.sender.name,
        senderEmail: inv.sender.email,
        expiresAt: inv.expiresAt?.toISOString(),
        inviteStatus: inv.status,
        role: "invitee" as const,
      }));

    return NextResponse.json({
      owned: ownedWithInvites,
      received: invitations,
    });
  } catch (error: any) {
    console.error("GET /api/reservations error:", error);
    return NextResponse.json(
      { owned: [], received: [], error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();

    // Block users under a cancellation penalty
    const penaltyUser = await User.findOne({ email: session.user.email });
    if (penaltyUser?.penaltyUntil && new Date(penaltyUser.penaltyUntil) > new Date()) {
      return NextResponse.json(
        { error: "penalty", penaltyUntil: penaltyUser.penaltyUntil },
        { status: 403 }
      );
    }

    const body = await req.json();

    const startH = parseInt(body.startTime?.split(":")[0] ?? "0", 10);
    const endH = parseInt(body.endTime?.split(":")[0] ?? "0", 10);
    const duration = Math.max(1, endH - startH);

    const isSports = body.facilityType === "sports";
    const visibility = session.user.email.endsWith("@kmitl.ac.th") ? "private" : "public";
    const countdownDeadline = isSports
      ? new Date(Date.now() + 60 * 60 * 1000)
      : undefined;

    const { invitees: rawInvitees, ...restBody } = body;

    // ✅ DEBUG: Log what we received
    console.log("📤 RECEIVED invitees:", rawInvitees);
    console.log("📤 RECEIVED isSports:", isSports);
    console.log("📤 RECEIVED facilityName:", body.facilityName);

    // ✅ Check daily booking limit (5 reservations per day)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayReservationCount = await Reservation.countDocuments({
      userEmail: session.user.email,
      createdAt: { $gte: today, $lt: tomorrow },
    });

    if (todayReservationCount >= 5) {
      return NextResponse.json(
        { error: "You have reached the daily booking limit of 5 reservations" },
        { status: 400 }
      );
    }

    // ✅ Create reservation with correct fields
    const reservation = await Reservation.create({
      ...restBody,
      userId: (session.user as { id?: string }).id ?? session.user.email,
      userEmail: session.user.email,
      duration,
      // Sports start as "upcoming" (needs invitee confirmation)
      // Non-sports start as "confirmed" (immediately confirmed)
      status: isSports ? "upcoming" : "confirmed",
      visibility,
      countdownDeadline,
      minPlayers: body.minPlayers || 2,
      invitees: (rawInvitees ?? []).map(
        (item: string | { email: string }) => ({
          email: typeof item === "string" ? item : item.email,
          status: "pending",
        })
      ),
    });

    // Send confirmation email to host
    try {
      const hostEmail = session.user.email;
      const hostName = session.user.name || hostEmail;
      const sport = body.facilityName || body.facilityType || "Sports";
      const date = body.date || "TBD";
      const timeSlot =
        body.startTime && body.endTime
          ? `${body.startTime} - ${body.endTime}`
          : "TBD";
      await sendBookingSubmittedEmail(hostEmail, hostName, sport, date, timeSlot);
    } catch (emailErr) {
      console.error("❌ Booking submitted email failed:", emailErr);
    }

    // Create invitations and send emails (sports only)
    if (isSports && rawInvitees && rawInvitees.length > 0) {
      const sender = await User.findOne({
        email: session.user.email.toLowerCase(),
      });
      const sportName = body.facilityName || body.facilityType || "Sports";
      const date = body.date || "TBD";
      const timeSlot =
        body.startTime && body.endTime
          ? `${body.startTime} - ${body.endTime}`
          : "TBD";

      const inviteeEmails = rawInvitees.map((item: string | { email: string }) =>
        (typeof item === "string" ? item : item.email).toLowerCase()
      );
      const receiverUsers = await User.find({
        email: { $in: inviteeEmails },
      }).lean();
      const receiverMap = new Map(
        (receiverUsers as any[]).map((u) => [u.email, u])
      );

      for (const inviteeItem of rawInvitees) {
        const inviteeEmail = (
          typeof inviteeItem === "string" ? inviteeItem : inviteeItem.email
        ).toLowerCase();
        const receiver = receiverMap.get(inviteeEmail) ?? null;

        try {
          const invitation = await Invitation.create({
            sender: sender?._id,
            ...(receiver ? { receiver: (receiver as any)._id } : {}),
            receiverEmail: inviteeEmail,
            reservation: reservation._id,
            status: "pending",
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          });

          try {
            await sendInvitationEmail(
              inviteeEmail,
              session.user.name || session.user.email,
              sportName,
              invitation._id.toString(),
              date,
              timeSlot
            );
          } catch (emailErr) {
            console.error(
              `Failed to send invitation email to ${inviteeEmail}:`,
              emailErr
            );
          }
        } catch (inviteErr) {
          console.error(
            `Failed to create invitation for ${inviteeEmail}:`,
            inviteErr
          );
        }
      }
    }

    return NextResponse.json(
      {
        ...reservation.toObject(),
        id: reservation._id.toString(),
        role: "host",
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("POST_RESERVATION_ERROR:", error);
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ message: "ID required" }, { status: 400 });
    }

    const reservation = await Reservation.findById(id);
    if (reservation?.userEmail !== session.user.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    await Reservation.findByIdAndDelete(id);
    await Invitation.deleteMany({ reservation: id });

    return NextResponse.json({ message: "Deleted" }, { status: 200 });
  } catch (error: any) {
    console.error("DELETE_RESERVATION_ERROR:", error);
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ message: "ID required" }, { status: 400 });
    }

    const reservation = await Reservation.findById(id);
    if (reservation?.userEmail !== session.user.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (reservation.status !== "upcoming") {
      return NextResponse.json(
        { message: "Only upcoming reservations can be cancelled" },
        { status: 400 }
      );
    }

    reservation.status = "cancelled";
    reservation.cancelledAt = new Date();
    await reservation.save();

    return NextResponse.json({
      message: "Cancelled",
      reservation: reservation.toObject(),
    });
  } catch (error: any) {
    console.error("PATCH_RESERVATION_ERROR:", error);
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}