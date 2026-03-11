import { NextRequest, NextResponse } from "next/server";
import { ImapFlow } from "imapflow";
import { getSecretFromRequest, validateSecret } from "@/lib/auth";
import { logMessage } from "@/lib/db";

interface InboundMessage {
  id: string | null;
  from: string;
  to: string;
  subject: string;
  body: string;
  date: string;
}

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const secret = getSecretFromRequest(req);
  const authError = validateSecret(secret);
  if (authError) return authError;

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    return NextResponse.json(
      { success: false, error: "GMAIL credentials not configured" },
      { status: 500 }
    );
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });

  const messages: InboundMessage[] = [];

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");

    try {
      // Search for unseen (unread) messages
      const searchResult = await client.search({ seen: false }, { uid: true });
      const uids = Array.isArray(searchResult) ? searchResult : [];

      if (uids.length === 0) {
        lock.release();
        await client.logout();
        return NextResponse.json({ success: true, count: 0, messages: [] });
      }

      // Fetch each unread message
      for await (const msg of client.fetch(uids, {
        uid: true,
        envelope: true,
        source: false,
        bodyStructure: true,
      })) {
        const envelope = msg.envelope!;
        const from =
          envelope.from?.[0]?.address ?? envelope.from?.[0]?.name ?? "unknown";
        const to =
          envelope.to?.[0]?.address ?? envelope.to?.[0]?.name ?? user;
        const subject = envelope.subject ?? "(no subject)";
        const date = envelope.date?.toISOString() ?? new Date().toISOString();

        // Download the text body
        let body = "";
        try {
          const downloaded = await client.download(msg.uid.toString(), undefined, {
            uid: true,
          });
          const chunks: Buffer[] = [];
          for await (const chunk of downloaded.content) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          body = Buffer.concat(chunks).toString("utf-8");

          // Strip HTML if the body looks like HTML, keep just text
          if (body.includes("<html") || body.includes("<body")) {
            body = body
              .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
              .replace(/<[^>]+>/g, " ")
              .replace(/&nbsp;/gi, " ")
              .replace(/\s+/g, " ")
              .trim();
          }
        } catch {
          body = "(could not download body)";
        }

        // Log to Supabase
        const id = await logMessage({
          direction: "inbound",
          channel: "email",
          sender: from,
          recipient: to,
          subject,
          body: body.slice(0, 5000),
          status: "sent",
        });

        messages.push({ id, from, to, subject, body: body.slice(0, 5000), date });
      }

      // Mark all fetched messages as read so they aren't pulled again
      await client.messageFlagsAdd(uids, ["\\Seen"], { uid: true });
    } finally {
      lock.release();
    }

    await client.logout();
  } catch (err) {
    const message = err instanceof Error ? err.message : "IMAP error";
    console.error("IMAP fetch failed:", message);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    count: messages.length,
    messages,
  });
}
