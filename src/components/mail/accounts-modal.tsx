"use client";

import * as React from "react";
import {
  X,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Server,
} from "lucide-react";
import type { PublicMailAccount } from "@/db/schema";
import {
  addMailAccountAction,
  deleteMailAccountAction,
} from "@/app/actions/accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AccountsModalProps {
  open: boolean;
  accounts: PublicMailAccount[];
  onClose: () => void;
  onChanged: () => void;
}

export function AccountsModal({
  open,
  accounts,
  onClose,
  onChanged,
}: AccountsModalProps) {
  const [email, setEmail] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [imapHost, setImapHost] = React.useState("");
  const [imapPort, setImapPort] = React.useState("993");
  const [imapSecure, setImapSecure] = React.useState(true);
  const [smtpHost, setSmtpHost] = React.useState("");
  const [smtpPort, setSmtpPort] = React.useState("465");
  const [smtpSecure, setSmtpSecure] = React.useState(true);
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccessMsg(null);
    setSaving(true);

    const res = await addMailAccountAction({
      email,
      displayName,
      imapHost,
      imapPort: Number(imapPort) || 993,
      imapSecure,
      smtpHost,
      smtpPort: Number(smtpPort) || 465,
      smtpSecure,
      username: username || email,
      password,
    });

    setSaving(false);
    if (!res.success) {
      setError(res.error || "Konto konnte nicht verbunden werden.");
      return;
    }

    setEmail("");
    setDisplayName("");
    setImapHost("");
    setSmtpHost("");
    setUsername("");
    setPassword("");
    setSuccessMsg("Postfach verbunden & synchronisiert.");
    onChanged();
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    await deleteMailAccountAction(id);
    setDeletingId(null);
    onChanged();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-xl border border-[#1F1F23] bg-[#111113] shadow-2xl sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1F1F23] px-4 py-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[#8A8A93]" />
            <span className="text-sm font-medium text-[#EDEDEF]">
              IMAP & SMTP Postfächer
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            onClick={onClose}
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Existing accounts */}
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E77]">
              Verbundene Postfächer ({accounts.length})
            </div>
            {accounts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#27272C] bg-[#0D0D0F] p-4 text-center text-xs text-[#6E6E77]">
                Noch kein Postfach verbunden. Füge unten deine IMAP- &amp; SMTP-Daten hinzu.
              </div>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#1F1F23] bg-[#0D0D0F] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#EDEDEF]">
                        {acc.displayName}{" "}
                        <span className="font-mono text-xs text-[#8A8A93]">
                          ({acc.email})
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-[#5C5C66]">
                        IMAP: {acc.imapHost}:{acc.imapPort} · SMTP:{" "}
                        {acc.smtpHost}:{acc.smtpPort}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconSm"
                      disabled={deletingId === acc.id}
                      onClick={() => handleDelete(acc.id)}
                      title="Postfach entfernen"
                    >
                      {deletingId === acc.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4 text-red-400" />
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add new account form */}
          <form
            onSubmit={handleAdd}
            className="space-y-3 rounded-lg border border-[#1F1F23] bg-[#0D0D0F] p-4"
          >
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
              Neues Postfach verbinden
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  E-Mail-Adresse
                </label>
                <Input
                  type="email"
                  required
                  placeholder="mail@moin26.dev"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  Anzeigename
                </label>
                <Input
                  type="text"
                  placeholder="Anzeigename"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  IMAP Host
                </label>
                <Input
                  type="text"
                  required
                  placeholder="imap.example.com"
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  IMAP Port
                </label>
                <Input
                  type="number"
                  required
                  value={imapPort}
                  onChange={(e) => setImapPort(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  SMTP Host
                </label>
                <Input
                  type="text"
                  required
                  placeholder="smtp.example.com"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  SMTP Port
                </label>
                <Input
                  type="number"
                  required
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#8A8A93]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={imapSecure}
                  onChange={(e) => setImapSecure(e.target.checked)}
                  className="accent-white"
                />
                IMAP SSL/TLS (Port 993)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.checked)}
                  className="accent-white"
                />
                SMTP SSL/TLS (Port 465; aus für STARTTLS 587)
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  Benutzername (optional)
                </label>
                <Input
                  type="text"
                  placeholder="Standard: E-Mail-Adresse"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-[#6E6E77]">
                  Passwort / App-Passwort
                </label>
                <Input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Prüfe &amp; verbinde…
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    Postfach verbinden
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
