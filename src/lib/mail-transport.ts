import crypto from "crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { emails, mailAccounts, type MailAccountRecord } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";

export interface MailConnectionConfig {
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  username: string;
  password: string;
}

export async function verifyMailConnection(
  config: MailConnectionConfig
): Promise<{ ok: true } | { ok: false; error: string }> {
  // 1. Verify IMAP
  const imap = new ImapFlow({
    host: config.imapHost,
    port: config.imapPort,
    secure: config.imapSecure,
    auth: {
      user: config.username,
      pass: config.password,
    },
    logger: false,
  });

  try {
    await imap.connect();
    await imap.logout();
  } catch (err) {
    const message = err instanceof Error ? err.message : "IMAP-Verbindung fehlgeschlagen.";
    return { ok: false, error: `IMAP Fehler: ${message}` };
  }

  // 2. Verify SMTP
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: {
      user: config.username,
      pass: config.password,
    },
  });

  try {
    await transporter.verify();
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP-Verbindung fehlgeschlagen.";
    return { ok: false, error: `SMTP Fehler: ${message}` };
  }

  return { ok: true };
}

export async function syncImapAccount(
  account: MailAccountRecord,
  maxMessages = 50
): Promise<{ synced: number }> {
  const password = decryptSecret(account.encryptedPassword);
  const db = getDb();

  const client = new ImapFlow({
    host: account.imapHost,
    port: account.imapPort,
    secure: account.imapSecure,
    auth: {
      user: account.username,
      pass: password,
    },
    logger: false,
  });

  let synced = 0;

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const total = client.mailbox ? client.mailbox.exists : 0;
      if (total > 0) {
        const startSeq = Math.max(1, total - maxMessages + 1);
        const range = `${startSeq}:*`;

        for await (const msg of client.fetch(range, {
          source: true,
          flags: true,
          internalDate: true,
        })) {
          if (!msg.source) continue;

          const parsed = await simpleParser(msg.source);
          const messageId =
            parsed.messageId?.trim() ||
            `<imap-${account.id}-${msg.uid}@moin26.local>`;

          const fromValue = parsed.from?.value?.[0];
          const fromAddress =
            fromValue?.address?.trim().toLowerCase() || "unknown@unknown";
          const fromName = fromValue?.name?.trim() || null;

          const toField = Array.isArray(parsed.to) ? parsed.to[0] : parsed.to;
          const toAddress =
            toField?.value?.[0]?.address?.trim().toLowerCase() ||
            account.email.toLowerCase();

          const inReplyTo = parsed.inReplyTo?.trim() || null;
          const refsRaw = parsed.references;
          const references = Array.isArray(refsRaw)
            ? refsRaw
            : typeof refsRaw === "string"
              ? refsRaw.split(/\s+/).filter(Boolean)
              : [];

          const candidateIds = [
            ...(inReplyTo ? [inReplyTo] : []),
            ...references,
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

          const isRead = msg.flags?.has("\\Seen") ?? false;
          const createdAt =
            parsed.date ??
            (msg.internalDate instanceof Date ? msg.internalDate : new Date());

          const inserted = await db
            .insert(emails)
            .values({
              id: crypto.randomUUID(),
              messageId,
              threadId,
              fromAddress,
              fromName,
              toAddress,
              subject: parsed.subject?.trim() || "(No Subject)",
              textBody: parsed.text || null,
              htmlBody: typeof parsed.html === "string" ? parsed.html : null,
              folder: "inbox",
              isRead,
              inReplyTo,
              createdAt,
            })
            .onConflictDoNothing({ target: emails.messageId })
            .returning({ id: emails.id });

          if (inserted.length > 0) {
            synced += 1;
          }
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }

  await db
    .update(mailAccounts)
    .set({ lastSyncedAt: new Date() })
    .where(eq(mailAccounts.id, account.id));

  return { synced };
}

export interface SendSmtpOptions {
  toAddress: string;
  subject: string;
  textBody: string;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
}

export async function sendSmtpEmail(
  account: MailAccountRecord,
  options: SendSmtpOptions
): Promise<void> {
  const password = decryptSecret(account.encryptedPassword);

  const transporter = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpSecure,
    auth: {
      user: account.username,
      pass: password,
    },
  });

  await transporter.sendMail({
    from: `"${account.displayName}" <${account.email}>`,
    to: options.toAddress,
    subject: options.subject,
    text: options.textBody,
    messageId: options.messageId,
    inReplyTo: options.inReplyTo,
    references: options.references?.length
      ? options.references
      : options.inReplyTo
        ? [options.inReplyTo]
        : undefined,
  });
}
