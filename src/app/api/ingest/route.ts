import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { emails } from "@/db/schema";

export const dynamic = "force-dynamic";

interface IngestPayload {
  messageId?: string;
  fromAddress: string;
  fromName?: string | null;
  toAddress: string;
  subject?: string;
  textBody?: string | null;
  htmlBody?: string | null;
  inReplyTo?: string | null;
  references?: string[];
  createdAt?: string;
}

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.INGEST_SECRET;
  const providedSecret = request.headers.get("x-ingest-secret");

  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: IngestPayload;
  try {
    payload = (await request.json()) as IngestPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!payload.fromAddress || !payload.toAddress) {
    return NextResponse.json(
      { error: "fromAddress and toAddress are required" },
      { status: 400 }
    );
  }

  const db = getDb();
  const messageId =
    payload.messageId?.trim() || `<${crypto.randomUUID()}@inbound.moin26.dev>`;

  // Resolve threadId via In-Reply-To or References headers
  const candidateIds = [
    ...(payload.inReplyTo ? [payload.inReplyTo.trim()] : []),
    ...(payload.references ?? []).map((r) => r.trim()).filter(Boolean),
  ];

  let threadId = messageId;
  if (candidateIds.length > 0) {
    const matched = await db
      .select({ threadId: emails.threadId })
      .from(emails)
      .where(inArray(emails.messageId, candidateIds))
      .limit(1);

    if (matched.length > 0) {
      threadId = matched[0].threadId;
    }
  }

  const createdAt = payload.createdAt ? new Date(payload.createdAt) : new Date();

  await db
    .insert(emails)
    .values({
      id: crypto.randomUUID(),
      messageId,
      threadId,
      fromAddress: payload.fromAddress.trim().toLowerCase(),
      fromName: payload.fromName?.trim() || null,
      toAddress: payload.toAddress.trim().toLowerCase(),
      subject: payload.subject?.trim() || "(No Subject)",
      textBody: payload.textBody ?? null,
      htmlBody: payload.htmlBody ?? null,
      folder: "inbox",
      isRead: false,
      inReplyTo: payload.inReplyTo?.trim() || null,
      createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
    })
    .onConflictDoNothing({ target: emails.messageId });

  return NextResponse.json({ ok: true, messageId, threadId }, { status: 201 });
}
