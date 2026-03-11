import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export interface MessageInput {
  direction: "inbound" | "outbound";
  channel: "email" | "sms";
  sender: string;
  recipient: string;
  subject?: string;
  body?: string;
  status: "sent" | "failed";
  error?: string;
}

export async function logMessage(msg: MessageInput): Promise<string | null> {
  try {
    const record = await prisma.message.create({ data: msg });
    return record.id;
  } catch (err) {
    console.error("Failed to log message:", err instanceof Error ? err.message : err);
    return null;
  }
}
