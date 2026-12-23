import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { getManagersCollection } from "@/lib/mongodb";
import { sendManagerAccessEmail } from "@/lib/mailer";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ success: false, message: "email is required" }, { status: 422 });
  }

  try {
    const managers = await getManagersCollection();
    const manager = await managers.findOne({ email });
    if (!manager) {
      return NextResponse.json({ success: false, message: "Manager not found" }, { status: 404 });
    }

    await sendManagerAccessEmail({ to: manager.email, managerName: manager.name, team: manager.team });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[api/managers/resend-email][POST]", String(err));
    return NextResponse.json(
      { success: false, message: "Failed to resend email", detail: String(err) },
      { status: 500 },
    );
  }
}
