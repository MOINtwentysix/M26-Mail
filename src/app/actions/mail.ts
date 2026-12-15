"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import {
  emails,
  mailAccounts,
  type EmailRecord,
  type MailFolder,
} from "@/db/schema";
import { sendSmtpEmail } from "@/lib/mail-transport";
import { requireSession } from "@/lib/session";

export interface ThreadSummary {
  threadId: string;
  latestEmail: EmailRecord;
  messageCount: number;
  hasUnread: boolean;
}

export interface ListThreadsParams {
  folder: MailFolder;
  mailbox: string; // "all" or specific email address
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
    const normalized = mailbox.toLowerCase();
    if (folder === "sent") {
      conditions.push(eq(emails.fromAddress, normalized));
    } else {
      conditions.push(
        or(eq(emails.toAddress, normalized), eq(emails.fromAddress, normalized))!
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

  return db
    .select()
    .from(emails)
    .where(eq(emails.threadId, threadId))
    .orderBy(asc(emails.createdAt));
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
  fromAddress: string;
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

  const fromEmail = input.fromAddress.trim().toLowerCase();
  const toAddress = input.toAddress.trim();
  const subject = input.subject.trim() || "(No Subject)";
  const textBody = input.textBody.trim();

  if (!fromEmail) {
    return {
      success: false,
      error: "Bitte verbinde zuerst ein IMAP/SMTP-Postfach in den Einstellungen.",
    };
  }
  if (!toAddress || !toAddress.includes("@")) {
    return {
      success: false,
      error: "Bitte gib eine gültige Empfängeradresse an.",
    };
  }
  if (!textBody) {
    return { success: false, error: "Die Nachricht darf nicht leer sein." };
  }

  const db = getDb();
  const [account] = await db
    .select()
    .from(mailAccounts)
    .where(eq(mailAccounts.email, fromEmail))
    .limit(1);

  if (!account) {
    return {
      success: false,
      error: `Kein SMTP-Postfach für ${fromEmail} konfiguriert.`,
    };
  }

  const domain = fromEmail.split("@")[1] || "moin26.dev";
  const generatedMessageId = `<${crypto.randomUUID()}@${domain}>`;

  try {
    await sendSmtpEmail(account, {
      toAddress,
      subject,
      textBody,
      messageId: generatedMessageId,
      inReplyTo: input.inReplyTo,
      references: input.references,
    });
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? `SMTP Versand fehlgeschlagen: ${err.message}`
          : "SMTP Versand fehlgeschlagen.",
    };
  }

  const id = crypto.randomUUID();
  const threadId = input.replyToThreadId || generatedMessageId;

  const [inserted] = await db
    .insert(emails)
    .values({
      id,
      messageId: generatedMessageId,
      threadId,
      fromAddress: account.email,
      fromName: account.displayName,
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
