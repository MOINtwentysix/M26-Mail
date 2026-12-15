"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailAccounts, type PublicMailAccount } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";
import { syncImapAccount, verifyMailConnection } from "@/lib/mail-transport";
import { requireSession } from "@/lib/session";

export async function listMailAccounts(): Promise<PublicMailAccount[]> {
  await requireSession();
  const db = getDb();

  const rows = await db
    .select({
      id: mailAccounts.id,
      email: mailAccounts.email,
      displayName: mailAccounts.displayName,
      imapHost: mailAccounts.imapHost,
      imapPort: mailAccounts.imapPort,
      imapSecure: mailAccounts.imapSecure,
      smtpHost: mailAccounts.smtpHost,
      smtpPort: mailAccounts.smtpPort,
      smtpSecure: mailAccounts.smtpSecure,
      username: mailAccounts.username,
      lastSyncedAt: mailAccounts.lastSyncedAt,
      createdAt: mailAccounts.createdAt,
    })
    .from(mailAccounts)
    .orderBy(asc(mailAccounts.createdAt));

  return rows;
}

export interface AddMailAccountInput {
  email: string;
  displayName: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  username: string;
  password: string;
}

export async function addMailAccountAction(
  input: AddMailAccountInput
): Promise<{ success: boolean; error?: string }> {
  await requireSession();

  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim() || email;
  const username = input.username.trim() || email;

  if (!email || !email.includes("@")) {
    return { success: false, error: "Ungültige E-Mail-Adresse." };
  }
  if (!input.imapHost.trim() || !input.smtpHost.trim()) {
    return { success: false, error: "IMAP- und SMTP-Host sind erforderlich." };
  }
  if (!input.password) {
    return { success: false, error: "Passwort ist erforderlich." };
  }

  const check = await verifyMailConnection({
    imapHost: input.imapHost.trim(),
    imapPort: Number(input.imapPort) || 993,
    imapSecure: input.imapSecure,
    smtpHost: input.smtpHost.trim(),
    smtpPort: Number(input.smtpPort) || 465,
    smtpSecure: input.smtpSecure,
    username,
    password: input.password,
  });

  if (!check.ok) {
    return { success: false, error: check.error };
  }

  const db = getDb();
  const encryptedPassword = encryptSecret(input.password);
  const id = crypto.randomUUID();

  const [created] = await db
    .insert(mailAccounts)
    .values({
      id,
      email,
      displayName,
      imapHost: input.imapHost.trim(),
      imapPort: Number(input.imapPort) || 993,
      imapSecure: input.imapSecure,
      smtpHost: input.smtpHost.trim(),
      smtpPort: Number(input.smtpPort) || 465,
      smtpSecure: input.smtpSecure,
      username,
      encryptedPassword,
    })
    .onConflictDoUpdate({
      target: mailAccounts.email,
      set: {
        displayName,
        imapHost: input.imapHost.trim(),
        imapPort: Number(input.imapPort) || 993,
        imapSecure: input.imapSecure,
        smtpHost: input.smtpHost.trim(),
        smtpPort: Number(input.smtpPort) || 465,
        smtpSecure: input.smtpSecure,
        username,
        encryptedPassword,
      },
    })
    .returning();

  // Initial sync in background-safe manner
  try {
    await syncImapAccount(created);
  } catch {
    // Account is saved; user can retry sync anytime
  }

  revalidatePath("/");
  return { success: true };
}

export async function deleteMailAccountAction(id: string): Promise<void> {
  await requireSession();
  const db = getDb();
  await db.delete(mailAccounts).where(eq(mailAccounts.id, id));
  revalidatePath("/");
}

export async function syncAllMailAccountsAction(): Promise<{
  synced: number;
  details: string[];
  errors: string[];
}> {
  await requireSession();
  const db = getDb();
  const accounts = await db.select().from(mailAccounts);

  let synced = 0;
  const details: string[] = [];
  const errors: string[] = [];

  for (const acc of accounts) {
    try {
      const res = await syncImapAccount(acc);
      synced += res.synced;
      details.push(`${acc.email}: ${res.totalInInbox} in INBOX, ${res.synced} neu`);
    } catch (err) {
      errors.push(
        `${acc.email}: ${err instanceof Error ? err.message : "Sync fehlgeschlagen"}`
      );
    }
  }

  revalidatePath("/");
  return { synced, details, errors };
}
