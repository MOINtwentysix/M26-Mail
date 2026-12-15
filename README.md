# MOIN26 Mail

Minimalistische, schnelle Webmail-App im dunklen, keyboard-first Design (0.email / Linear), optimiert für iPadOS Safari & Desktop. Läuft auf Node.js (Vercel, Railway, Fly.io, VPS) mit **IMAP & SMTP** sowie **Better Auth + Neon Postgres**.

## Features
- **Nur 2 Env-Verbindungen nötig:** Neon Postgres (`DATABASE_URL`) + Better Auth (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ADMIN_EMAIL`).
- **IMAP & SMTP direkt in der App:** Beliebige Postfächer (z. B. `eymen@moin26.dev`, `sponsors@moin26.dev`) direkt über das **IMAP / SMTP**-Menü verbinden – Passwörter werden AES-256-GCM-verschlüsselt in Neon Postgres gespeichert.
- **3-Spalten-Layout** (Desktop & iPad Landscape) + **Responsive Drawer** (iPad Portrait & Mobile) mit `100dvh` ohne Safari-Scroll-Glitches.
- **Keyboard-Shortcuts:** `C` (Neue Mail), `J`/`K` (Nächste/Vorherige Mail), `R` (Antworten), `E` (Archivieren), `/` (Suche).
- **Private Admin Auth:** Better Auth mit E-Mail/Passwort; öffentliche Registrierung ist über `ADMIN_EMAIL` gesperrt.
- **Sicheres HTML-Rendering:** Sanitized HTML via `isomorphic-dompurify`.

---

## Lokale Einrichtung

1. Dependencies installieren:
   ```bash
   npm install
   ```
2. `.env.example` nach `.env.local` kopieren und Neon + Better Auth eintragen:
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
6. Einloggen und unten links auf **IMAP / SMTP** klicken, um deine Postfächer zu verbinden.

---

## Deploy (Vercel / Railway / Node.js)

1. Repository auf Vercel, Railway oder einem Node.js-Server verbinden.
2. Folgende Environment-Variablen setzen:
   - `DATABASE_URL`
   - `BETTER_AUTH_SECRET`
   - `BETTER_AUTH_URL` (z. B. `https://mail.moin26.dev`)
   - `NEXT_PUBLIC_APP_URL` (z. B. `https://mail.moin26.dev`)
   - `ADMIN_EMAIL`
3. Build Command: `npm run build` · Start Command: `npm run start`
4. Nach dem ersten Deploy einloggen und deine IMAP/SMTP-Konten in der UI hinterlegen.
