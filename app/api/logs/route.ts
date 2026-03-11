import { NextRequest, NextResponse } from "next/server";
import { validateSecret, getSecretFromRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { success: false, error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const params = req.nextUrl.searchParams;
  const secret = getSecretFromRequest(req);
  const limit = Math.min(parseInt(params.get("limit") ?? "50", 10) || 50, 200);
  const direction = params.get("direction");
  const search = params.get("search");

  const authError = validateSecret(secret);
  if (authError) return authError;

  const where: Prisma.MessageWhereInput = {};

  if (direction === "inbound" || direction === "outbound") {
    where.direction = direction;
  }

  if (search && search.trim()) {
    const term = search.trim();
    where.OR = [
      { subject: { contains: term, mode: "insensitive" } },
      { body: { contains: term, mode: "insensitive" } },
      { recipient: { contains: term, mode: "insensitive" } },
      { sender: { contains: term, mode: "insensitive" } },
    ];
  }

  try {
    const messages = await prisma.message.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return NextResponse.json({ success: true, messages });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database error";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
