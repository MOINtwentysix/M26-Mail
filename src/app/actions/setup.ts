"use server";

import { getDb } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { user } from "@/db/schema";
import { getAuth } from "@/lib/auth";

export async function hasAnyUser(): Promise<boolean> {
  await ensureDatabaseSchema();
  const db = getDb();
  const rows = await db.select({ id: user.id }).from(user).limit(1);
  return rows.length > 0;
}

export async function createInitialAdminAction(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  const alreadyInitialized = await hasAnyUser();
  if (alreadyInitialized) {
    return {
      success: false,
      error: "Setup ist bereits abgeschlossen. Bitte melde dich unter /login an.",
    };
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const candidateEmail = input.email.trim().toLowerCase();
  const name = input.name.trim() || "Admin";
  const password = input.password;

  if (!adminEmail) {
    return {
      success: false,
      error: "ADMIN_EMAIL ist in den Environment-Variablen nicht gesetzt.",
    };
  }

  if (candidateEmail !== adminEmail) {
    return {
      success: false,
      error: `Nur die konfigurierte ADMIN_EMAIL (${adminEmail}) darf als Admin angelegt werden.`,
    };
  }

  if (password.length < 10) {
    return {
      success: false,
      error: "Das Passwort muss mindestens 10 Zeichen lang sein.",
    };
  }

  try {
    const auth = getAuth();
    await auth.api.signUpEmail({
      body: {
        email: candidateEmail,
        password,
        name,
      },
    });
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Admin-Account konnte nicht erstellt werden.",
    };
  }
}
