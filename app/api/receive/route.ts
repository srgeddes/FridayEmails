import { NextRequest, NextResponse } from "next/server";
import { validateSecret } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { logMessage } from "@/lib/db";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { success: false, error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON" },
      { status: 400 }
    );
  }

  const {
    from,
    to,
    subject,
    body: messageBody,
    channel,
    secret,
  } = body as Record<string, unknown>;

  const authError = validateSecret(secret);
  if (authError) return authError;

  const id = await logMessage({
    direction: "inbound",
    channel: channel === "sms" ? "sms" : "email",
    sender: typeof from === "string" ? from.trim() : "unknown",
    recipient: typeof to === "string" ? to.trim() : (process.env.GMAIL_USER ?? "unknown"),
    subject: typeof subject === "string" ? subject.trim() : undefined,
    body: typeof messageBody === "string" ? messageBody.trim() : undefined,
    status: "sent",
  });

  return NextResponse.json({ success: true, id });
}
