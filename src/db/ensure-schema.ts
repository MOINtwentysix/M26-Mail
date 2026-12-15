import { neon } from "@neondatabase/serverless";

let initialized = false;

export async function ensureDatabaseSchema(): Promise<void> {
  if (initialized) return;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }

  const sql = neon(url);

  await sql`
    CREATE TABLE IF NOT EXISTS "user" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "email" text NOT NULL UNIQUE,
      "email_verified" boolean DEFAULT false NOT NULL,
      "image" text,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "session" (
      "id" text PRIMARY KEY NOT NULL,
      "expires_at" timestamp NOT NULL,
      "token" text NOT NULL UNIQUE,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL,
      "ip_address" text,
      "user_agent" text,
      "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "account" (
      "id" text PRIMARY KEY NOT NULL,
      "account_id" text NOT NULL,
      "provider_id" text NOT NULL,
      "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
      "access_token" text,
      "refresh_token" text,
      "id_token" text,
      "access_token_expires_at" timestamp,
      "refresh_token_expires_at" timestamp,
      "scope" text,
      "password" text,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "verification" (
      "id" text PRIMARY KEY NOT NULL,
      "identifier" text NOT NULL,
      "value" text NOT NULL,
      "expires_at" timestamp NOT NULL,
      "created_at" timestamp DEFAULT now(),
      "updated_at" timestamp DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "mail_accounts" (
      "id" text PRIMARY KEY NOT NULL,
      "email" text NOT NULL UNIQUE,
      "display_name" text NOT NULL,
      "imap_host" text NOT NULL,
      "imap_port" integer DEFAULT 993 NOT NULL,
      "imap_secure" boolean DEFAULT true NOT NULL,
      "smtp_host" text NOT NULL,
      "smtp_port" integer DEFAULT 465 NOT NULL,
      "smtp_secure" boolean DEFAULT true NOT NULL,
      "username" text NOT NULL,
      "encrypted_password" text NOT NULL,
      "last_synced_at" timestamp with time zone,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "emails" (
      "id" text PRIMARY KEY NOT NULL,
      "message_id" text NOT NULL UNIQUE,
      "thread_id" text NOT NULL,
      "from_address" text NOT NULL,
      "from_name" text,
      "to_address" text NOT NULL,
      "subject" text DEFAULT '(No Subject)' NOT NULL,
      "text_body" text,
      "html_body" text,
      "folder" text DEFAULT 'inbox' NOT NULL,
      "is_read" boolean DEFAULT false NOT NULL,
      "in_reply_to" text,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `;

  await sql`CREATE INDEX IF NOT EXISTS "emails_thread_id_idx" ON "emails" ("thread_id")`;
  await sql`CREATE INDEX IF NOT EXISTS "emails_folder_created_idx" ON "emails" ("folder", "created_at")`;
  await sql`CREATE INDEX IF NOT EXISTS "emails_to_address_idx" ON "emails" ("to_address")`;
  await sql`CREATE INDEX IF NOT EXISTS "emails_from_address_idx" ON "emails" ("from_address")`;

  initialized = true;
}
