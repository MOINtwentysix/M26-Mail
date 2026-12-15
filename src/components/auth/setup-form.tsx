"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowRight, AlertCircle, Loader2 } from "lucide-react";
import { createInitialAdminAction } from "@/app/actions/setup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SetupFormProps {
  defaultEmail: string;
}

export function SetupForm({ defaultEmail }: SetupFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState("Eymen");
  const [email, setEmail] = React.useState(defaultEmail);
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 10) {
      setError("Das Passwort muss mindestens 10 Zeichen lang sein.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Die Passwörter stimmen nicht überein.");
      return;
    }

    setLoading(true);
    const res = await createInitialAdminAction({
      name,
      email,
      password,
    });
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Setup fehlgeschlagen.");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="flex h-[100dvh] w-full items-center justify-center bg-[#0A0A0B] px-4">
      <div className="w-full max-w-[380px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[#1F1F23] bg-[#111113]">
            <ShieldCheck className="h-5 w-5 text-[#EDEDEF]" strokeWidth={1.75} />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-[#EDEDEF]">
            MOIN26 Mail · Ersteinrichtung
          </h1>
          <p className="mt-1 font-mono text-xs text-[#6E6E77]">
            einmaliger Admin-Setup · sperrt sich danach automatisch
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#1F1F23] bg-[#111113] p-5 shadow-2xl"
        >
          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="setup-name"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
              >
                Name
              </label>
              <Input
                id="setup-name"
                type="text"
                required
                placeholder="Eymen"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 bg-[#0A0A0B]"
              />
            </div>

            <div>
              <label
                htmlFor="setup-email"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
              >
                Admin E-Mail
              </label>
              <Input
                id="setup-email"
                type="email"
                required
                placeholder="eymen@moin26.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 bg-[#0A0A0B]"
              />
            </div>

            <div>
              <label
                htmlFor="setup-password"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
              >
                Passwort (mind. 10 Zeichen)
              </label>
              <Input
                id="setup-password"
                type="password"
                required
                minLength={10}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 bg-[#0A0A0B]"
              />
            </div>

            <div>
              <label
                htmlFor="setup-confirm"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
              >
                Passwort bestätigen
              </label>
              <Input
                id="setup-confirm"
                type="password"
                required
                minLength={10}
                placeholder="••••••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10 bg-[#0A0A0B]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="mt-1 h-10 w-full font-medium"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Erstelle Admin-Account…
                </>
              ) : (
                <>
                  Admin-Account erstellen
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
