import { NextRequest, NextResponse } from "next/server";
import { validateSecret } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/gmail";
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

  const { to, subject, body: messageBody, type, secret } = body as Record<
    string,
    unknown
  >;

  const authError = validateSecret(secret);
  if (authError) return authError;

  // Validate inputs
  if (typeof to !== "string" || !to.trim()) {
    return NextResponse.json(
      { success: false, error: "Missing or invalid 'to'" },
      { status: 400 }
    );
  }
  if (type !== "email" && type !== "sms") {
    return NextResponse.json(
      { success: false, error: "'type' must be 'email' or 'sms'" },
      { status: 400 }
    );
  }
  if (type === "email" && (typeof subject !== "string" || !subject.trim())) {
    return NextResponse.json(
      { success: false, error: "Missing or invalid 'subject'" },
      { status: 400 }
    );
  }
  if (typeof messageBody !== "string" || !messageBody.trim()) {
    return NextResponse.json(
      { success: false, error: "Missing or invalid 'body'" },
      { status: 400 }
    );
  }

  const sanitizedBody = messageBody.trim();
  const channel = type as "email" | "sms";
  const sender = process.env.GMAIL_USER ?? "unknown";
  // SMS gateway: send empty subject so carriers don't prepend it to the text
  const effectiveSubject = type === "sms" ? "" : (subject as string).trim();

  const result = await sendEmail(to.trim(), effectiveSubject, sanitizedBody);

  const id = await logMessage({
    direction: "outbound",
    channel,
    sender,
    recipient: to.trim(),
    subject: effectiveSubject,
    body: sanitizedBody,
    status: result.success ? "sent" : "failed",
    error: result.success ? undefined : result.error,
  });

  if (!result.success) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    id,
    ...(id === null && { warning: "Message sent but failed to log" }),
  });
}
