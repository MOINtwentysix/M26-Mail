import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb } from "./index";
import { user } from "./schema";
import { getAuth } from "../lib/auth";

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Eymen";

  if (!email || !password) {
    console.error(
      "Missing ADMIN_EMAIL or ADMIN_PASSWORD in environment variables."
    );
    process.exit(1);
  }

  if (password.length < 10) {
    console.error("ADMIN_PASSWORD must be at least 10 characters long.");
    process.exit(1);
  }

  const db = getDb();
  const existing = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existing.length > 0) {
    console.log(`Admin account already exists for ${email}. Skipping seed.`);
    process.exit(0);
  }

  const auth = getAuth();
  await auth.api.signUpEmail({
    body: {
      email,
      password,
      name,
    },
  });

  console.log(`Admin account created successfully for ${email}.`);
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error("Failed to seed admin account:", err);
  process.exit(1);
});
