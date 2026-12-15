"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { Resend } from "resend";
import { getDb } from "@/db";
import {
  emails,
  type EmailRecord,
  type MailboxAddress,
  type MailFolder,
} from "@/db/schema";
import { MAILBOX_ADDRESSES } from "@/lib/constants";
import { requireSession } from "@/lib/session";

export interface ThreadSummary {
  threadId: string;
  latestEmail: EmailRecord;
  messageCount: number;
  hasUnread: boolean;
}

export interface ListThreadsParams {
  folder: MailFolder;
  mailbox: "all" | MailboxAddress;
  query?: string;
}

export async function listThreads({
  folder,
  mailbox,
  query,
}: ListThreadsParams): Promise<ThreadSummary[]> {
  await requireSession();
  const db = getDb();

  const conditions = [eq(emails.folder, folder)];

  if (mailbox !== "all") {
    if (folder === "sent") {
      conditions.push(eq(emails.fromAddress, mailbox));
    } else {
      conditions.push(
        or(eq(emails.toAddress, mailbox), eq(emails.fromAddress, mailbox))!
      );
    }
  }

  const trimmedQuery = query?.trim();
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    conditions.push(
      or(
        ilike(emails.subject, pattern),
        ilike(emails.fromAddress, pattern),
        ilike(emails.fromName, pattern),
        ilike(emails.toAddress, pattern),
        ilike(emails.textBody, pattern)
      )!
    );
  }

  const rows = await db
    .select()
    .from(emails)
    .where(and(...conditions))
    .orderBy(desc(emails.createdAt))
    .limit(200);

  const threadMap = new Map<string, ThreadSummary>();

  for (const row of rows) {
    const existing = threadMap.get(row.threadId);
    if (!existing) {
      threadMap.set(row.threadId, {
        threadId: row.threadId,
        latestEmail: row,
        messageCount: 1,
        hasUnread: !row.isRead,
      });
    } else {
      existing.messageCount += 1;
      if (!row.isRead) {
        existing.hasUnread = true;
      }
    }
  }

  return Array.from(threadMap.values());
}

export async function getThreadMessages(
  threadId: string
): Promise<EmailRecord[]> {
  await requireSession();
  const db = getDb();

  const messages = await db
    .select()
    .from(emails)
    .where(eq(emails.threadId, threadId))
    .orderBy(asc(emails.createdAt));

  return messages;
}

export async function markThreadRead(
  threadId: string,
  isRead: boolean
): Promise<void> {
  await requireSession();
  const db = getDb();

  await db
    .update(emails)
    .set({ isRead })
    .where(eq(emails.threadId, threadId));

  revalidatePath("/");
}

export async function moveThreadToFolder(
  threadId: string,
  folder: MailFolder
): Promise<void> {
  await requireSession();
  const db = getDb();

  await db
    .update(emails)
    .set({ folder })
    .where(eq(emails.threadId, threadId));

  revalidatePath("/");
}

export async function deleteThreadPermanently(
  threadId: string
): Promise<void> {
  await requireSession();
  const db = getDb();

  await db.delete(emails).where(eq(emails.threadId, threadId));
  revalidatePath("/");
}

export interface SendEmailInput {
  fromAddress: MailboxAddress;
  toAddress: string;
  subject: string;
  textBody: string;
  replyToThreadId?: string;
  inReplyTo?: string;
  references?: string[];
}

export interface SendEmailResult {
  success: boolean;
  error?: string;
  email?: EmailRecord;
}

export async function sendEmailAction(
  input: SendEmailInput
): Promise<SendEmailResult> {
  await requireSession();

  if (!MAILBOX_ADDRESSES.includes(input.fromAddress)) {
    return { success: false, error: "Ungültige Absenderadresse." };
  }

  const toAddress = input.toAddress.trim();
  const subject = input.subject.trim() || "(No Subject)";
  const textBody = input.textBody.trim();

  if (!toAddress || !toAddress.includes("@")) {
    return { success: false, error: "Bitte gib eine gültige Empfängeradresse an." };
  }
  if (!textBody) {
    return { success: false, error: "Die Nachricht darf nicht leer sein." };
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      error: "RESEND_API_KEY ist nicht konfiguriert.",
    };
  }

  const resend = new Resend(apiKey);
  const generatedMessageId = `<${crypto.randomUUID()}@moin26.dev>`;

  const customHeaders: Record<string, string> = {
    "Message-ID": generatedMessageId,
  };
  if (input.inReplyTo) {
    customHeaders["In-Reply-To"] = input.inReplyTo;
  }
  if (input.references && input.references.length > 0) {
    customHeaders["References"] = input.references.join(" ");
  } else if (input.inReplyTo) {
    customHeaders["References"] = input.inReplyTo;
  }

  const fromName =
    input.fromAddress === "sponsors@moin26.dev" ? "MOIN26 Sponsors" : "Eymen";

  const { error: resendError } = await resend.emails.send({
    from: `${fromName} <${input.fromAddress}>`,
    to: [toAddress],
    subject,
    text: textBody,
    headers: customHeaders,
  });

  if (resendError) {
    return {
      success: false,
      error: resendError.message || "Versand über Resend fehlgeschlagen.",
    };
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const threadId = input.replyToThreadId || generatedMessageId;

  const [inserted] = await db
    .insert(emails)
    .values({
      id,
      messageId: generatedMessageId,
      threadId,
      fromAddress: input.fromAddress,
      fromName,
      toAddress,
      subject,
      textBody,
      htmlBody: null,
      folder: "sent",
      isRead: true,
      inReplyTo: input.inReplyTo ?? null,
    })
    .returning();

  revalidatePath("/");

  return { success: true, email: inserted };
}
