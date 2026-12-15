# MOIN26 Mail

Minimalistische, schnelle Webmail-App im dunklen, keyboard-first Design (0.email / Linear), optimiert für iPadOS Safari & Desktop, deploybar auf Cloudflare Workers.

## Features
- **3-Spalten-Layout** (Desktop & iPad Landscape) + **Responsive Drawer** (iPad Portrait & Mobile) mit `100dvh` ohne Safari-Scroll-Glitches.
- **Keyboard-Shortcuts:** `C` (Neue Mail), `J`/`K` (Nächste/Vorherige Mail), `R` (Antworten), `E` (Archivieren), `/` (Suche).
- **Multi-Mailbox:** Empfang & Versand für `eymen@moin26.dev` und `sponsors@moin26.dev` mit sauberem Threading (`In-Reply-To` / `References`).
- **Private Admin Auth:** Better Auth mit E-Mail/Passwort in Neon Postgres; öffentliche Registrierung ist über `ADMIN_EMAIL` gesperrt.
- **Sicheres HTML-Rendering:** Sanitized HTML via `isomorphic-dompurify`.

---

## Lokale Entwicklung

1. Dependencies installieren:
   ```bash
   npm install
   ```
2. `.env.example` nach `.env.local` kopieren und ausfüllen:
   ```bash
   cp .env.example .env.local
   ```
3. Datenbank-Schema in Neon pushen:
   ```bash
   npm run db:push
   ```
4. Einmalig den Admin-Account anlegen:
   ```bash
   npm run seed:admin
   ```
5. Dev-Server starten:
   ```bash
   npm run dev
   ```

---

## Schritt-für-Schritt Deploy-Anleitung

### 1. Neon Postgres einrichten
1. Erstelle ein Projekt auf [neon.tech](https://neon.tech) (z. B. Region Frankfurt `eu-central-1`).
2. Kopiere die Pooled Connection String URL als `DATABASE_URL`.
3. Pushe das Drizzle-Schema und erstelle deinen Admin-Account:
   ```bash
   npm run db:push
   npm run seed:admin
   ```

### 2. Resend für ausgehende Mails konfigurieren
1. Erstelle einen Account auf [resend.com](https://resend.com) und füge die Domain `moin26.dev` hinzu.
2. Hinterlege die angezeigten DNS-Einträge (SPF, DKIM, DMARC) in Cloudflare DNS.
3. Erstelle einen API-Key mit Send-Berechtigung und speichere ihn als `RESEND_API_KEY`.

### 3. Next.js Webmail auf Cloudflare Workers deployen
1. Bei Cloudflare anmelden:
   ```bash
   npx wrangler login
   ```
2. Secrets für den Worker setzen:
   ```bash
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put BETTER_AUTH_SECRET
   npx wrangler secret put BETTER_AUTH_URL
   npx wrangler secret put NEXT_PUBLIC_APP_URL
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put INGEST_SECRET
   ```
3. Build & Deploy via OpenNext:
   ```bash
   npm run cf:deploy
   ```
4. Verbinde im Cloudflare Dashboard unter **Workers & Pages → moin26-mail → Settings → Domains & Routes** deine Custom Domain (z. B. `mail.moin26.dev`).

### 4. Cloudflare Email Worker (`workers/email-ingest`) deployen
1. In das Worker-Verzeichnis wechseln und Dependencies installieren:
   ```bash
   cd workers/email-ingest
   npm install
   ```
2. In `workers/email-ingest/wrangler.toml` die `INGEST_WEBHOOK_URL` auf deine Domain setzen (z. B. `https://mail.moin26.dev/api/ingest`).
3. Dasselbe `INGEST_SECRET` wie in der Web-App setzen und deployen:
   ```bash
   npx wrangler secret put INGEST_SECRET
   npm run deploy
   ```
4. Im Cloudflare Dashboard unter **moin26.dev → Email → Email Routing → Routing rules**:
   - Für `eymen@moin26.dev` → Action: **Send to a Worker** → `moin26-email-ingest`
   - Für `sponsors@moin26.dev` → Action: **Send to a Worker** → `moin26-email-ingest`
