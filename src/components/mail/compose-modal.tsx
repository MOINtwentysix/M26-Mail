"use client";

import * as React from "react";
import { X, Send, Loader2, AlertCircle } from "lucide-react";
import type { PublicMailAccount } from "@/db/schema";
import { sendEmailAction } from "@/app/actions/mail";
import { Button } from "@/components/ui/button";

interface ComposeModalProps {
  open: boolean;
  accounts: PublicMailAccount[];
  defaultFrom: string;
  onClose: () => void;
  onSent: () => void;
}

export function ComposeModal({
  open,
  accounts,
  defaultFrom,
  onClose,
  onSent,
}: ComposeModalProps) {
  const [fromAddress, setFromAddress] = React.useState<string>(defaultFrom);
  const [toAddress, setToAddress] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [textBody, setTextBody] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const toInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setFromAddress(defaultFrom || accounts[0]?.email || "");
      setError(null);
      setTimeout(() => toInputRef.current?.focus(), 30);
    }
  }, [open, defaultFrom, accounts]);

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

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (sending) return;
    setError(null);
    setSending(true);

    const res = await sendEmailAction({
      fromAddress,
      toAddress,
      subject,
      textBody,
    });

    setSending(false);
    if (!res.success) {
      setError(res.error || "Versand fehlgeschlagen.");
      return;
    }

    setToAddress("");
    setSubject("");
    setTextBody("");
    onSent();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl border border-[#1F1F23] bg-[#111113] shadow-2xl sm:h-[600px] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1F1F23] px-4 py-3">
          <span className="text-sm font-medium text-[#EDEDEF]">
            Neue Nachricht
          </span>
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

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          {/* From */}
          <div className="flex items-center gap-3 border-b border-[#1F1F23] px-4 py-2.5">
            <label
              htmlFor="compose-from"
              className="w-14 shrink-0 font-mono text-xs text-[#6E6E77]"
            >
              From
            </label>
            {accounts.length === 0 ? (
              <span className="font-mono text-xs text-red-400">
                Kein SMTP-Postfach verbunden
              </span>
            ) : (
              <select
                id="compose-from"
                value={fromAddress}
                onChange={(e) => setFromAddress(e.target.value)}
                className="w-full bg-transparent font-mono text-xs text-[#EDEDEF] focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option
                    key={acc.id}
                    value={acc.email}
                    className="bg-[#111113] text-[#EDEDEF]"
                  >
                    {acc.email}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* To */}
          <div className="flex items-center gap-3 border-b border-[#1F1F23] px-4 py-2.5">
            <label
              htmlFor="compose-to"
              className="w-14 shrink-0 font-mono text-xs text-[#6E6E77]"
            >
              To
            </label>
            <input
              ref={toInputRef}
              id="compose-to"
              type="email"
              required
              placeholder="name@example.com"
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              className="w-full bg-transparent text-sm text-[#EDEDEF] placeholder:text-[#52525B] focus:outline-none"
            />
          </div>

          {/* Subject */}
          <div className="flex items-center gap-3 border-b border-[#1F1F23] px-4 py-2.5">
            <label
              htmlFor="compose-subject"
              className="w-14 shrink-0 font-mono text-xs text-[#6E6E77]"
            >
              Subject
            </label>
            <input
              id="compose-subject"
              type="text"
              placeholder="Betreff"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full bg-transparent text-sm text-[#EDEDEF] placeholder:text-[#52525B] focus:outline-none"
            />
          </div>

          {/* Body */}
          <textarea
            value={textBody}
            onChange={(e) => setTextBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Nachricht schreiben… (⌘ + Enter zum Senden)"
            className="flex-1 resize-none bg-transparent p-4 text-sm leading-relaxed text-[#EDEDEF] placeholder:text-[#52525B] focus:outline-none"
          />

          {error && (
            <div className="mx-4 mb-2 flex items-center gap-2 rounded-md border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[#1F1F23] bg-[#0D0D0F] px-4 py-3">
            <span className="hidden font-mono text-[11px] text-[#5C5C66] sm:inline">
              ⌘/Ctrl + Enter zum Senden
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Abbrechen
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={sending || accounts.length === 0}
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Senden…
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Senden
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
