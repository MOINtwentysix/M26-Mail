"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Inbox,
  Loader2,
  LogOut,
  Mail,
  MailOpen,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import type { EmailRecord, MailFolder, PublicMailAccount } from "@/db/schema";
import {
  deleteThreadPermanently,
  getThreadMessages,
  listThreads,
  markThreadRead,
  moveThreadToFolder,
  sendEmailAction,
  type ThreadSummary,
} from "@/app/actions/mail";
import {
  listMailAccounts,
  syncAllMailAccountsAction,
} from "@/app/actions/accounts";
import { signOut } from "@/lib/auth-client";
import { MAIL_FOLDERS } from "@/lib/constants";
import {
  cn,
  extractSnippet,
  formatFullDate,
  formatRelativeDate,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AccountsModal } from "./accounts-modal";
import { ComposeModal } from "./compose-modal";
import { SafeHtmlViewer } from "./safe-html-viewer";

interface MailClientProps {
  userEmail: string;
  userName: string;
  initialThreads: ThreadSummary[];
  initialAccounts: PublicMailAccount[];
}

const FOLDER_ICONS: Record<
  MailFolder,
  React.ComponentType<{ className?: string }>
> = {
  inbox: Inbox,
  sent: Send,
  archive: Archive,
  trash: Trash2,
};

export function MailClient({
  userEmail,
  userName,
  initialThreads,
  initialAccounts,
}: MailClientProps) {
  const router = useRouter();
  const [accounts, setAccounts] =
    React.useState<PublicMailAccount[]>(initialAccounts);
  const [folder, setFolder] = React.useState<MailFolder>("inbox");
  const [mailbox, setMailbox] = React.useState<string>("all");
  const [query, setQuery] = React.useState("");
  const [threads, setThreads] = React.useState<ThreadSummary[]>(initialThreads);
  const [selectedThreadId, setSelectedThreadId] = React.useState<string | null>(
    initialThreads[0]?.threadId ?? null
  );
  const [threadMessages, setThreadMessages] = React.useState<EmailRecord[]>([]);
  const [loadingList, setLoadingList] = React.useState(false);
  const [syncingImap, setSyncingImap] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState<string | null>(null);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [loadingThread, setLoadingThread] = React.useState(false);

  // Layout states
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [mobileShowReader, setMobileShowReader] = React.useState(false);
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [accountsOpen, setAccountsOpen] = React.useState(false);

  // Quick reply state
  const [replyBody, setReplyBody] = React.useState("");
  const [replyFrom, setReplyFrom] = React.useState<string>(
    initialAccounts[0]?.email ?? ""
  );
  const [sendingReply, setSendingReply] = React.useState(false);
  const [replyError, setReplyError] = React.useState<string | null>(null);

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const replyTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const threadEndRef = React.useRef<HTMLDivElement>(null);

  const accountEmails = React.useMemo(
    () => accounts.map((a) => a.email.toLowerCase()),
    [accounts]
  );

  const selectedThread = React.useMemo(
    () => threads.find((t) => t.threadId === selectedThreadId) ?? null,
    [threads, selectedThreadId]
  );

  const refreshAccounts = React.useCallback(async () => {
    const updated = await listMailAccounts();
    setAccounts(updated);
    if (updated.length > 0 && !updated.some((a) => a.email === replyFrom)) {
      setReplyFrom(updated[0].email);
    }
  }, [replyFrom]);

  // Fetch threads when folder, mailbox, or debounced query changes
  const refreshThreads = React.useCallback(
    async (
      targetFolder = folder,
      targetMailbox = mailbox,
      targetQuery = query
    ) => {
      setLoadingList(true);
      try {
        const result = await listThreads({
          folder: targetFolder,
          mailbox: targetMailbox,
          query: targetQuery,
        });
        setThreads(result);
        setSelectedThreadId((prev) => {
          if (prev && result.some((t) => t.threadId === prev)) return prev;
          return result[0]?.threadId ?? null;
        });
      } finally {
        setLoadingList(false);
      }
    },
    [folder, mailbox, query]
  );

  const handleSyncImap = React.useCallback(async () => {
    if (syncingImap || accounts.length === 0) return;
    setSyncingImap(true);
    setSyncError(null);
    try {
      const res = await syncAllMailAccountsAction();
      if (res.errors.length > 0) {
        setSyncError(res.errors.join(" · "));
      } else if (res.details.length > 0) {
        setSyncStatus(res.details.join(" · "));
      }
      await refreshThreads();
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "IMAP-Synchronisierung fehlgeschlagen."
      );
    } finally {
      setSyncingImap(false);
    }
  }, [syncingImap, accounts.length, refreshThreads]);

  // Auto-sync IMAP on load and every 60 seconds
  React.useEffect(() => {
    if (accounts.length === 0) return;
    void handleSyncImap();
    const interval = setInterval(() => {
      void handleSyncImap();
    }, 60_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.length]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void refreshThreads(folder, mailbox, query);
    }, 180);
    return () => clearTimeout(timer);
  }, [folder, mailbox, query, refreshThreads]);

  // Load selected thread messages
  React.useEffect(() => {
    if (!selectedThreadId) {
      setThreadMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingThread(true);
    setReplyError(null);

    getThreadMessages(selectedThreadId)
      .then(async (msgs) => {
        if (cancelled) return;
        setThreadMessages(msgs);

        const latest = msgs[msgs.length - 1];
        if (latest) {
          if (accountEmails.includes(latest.toAddress.toLowerCase())) {
            setReplyFrom(latest.toAddress.toLowerCase());
          } else if (accountEmails.includes(latest.fromAddress.toLowerCase())) {
            setReplyFrom(latest.fromAddress.toLowerCase());
          }
        }

        const hasUnread = msgs.some((m) => !m.isRead);
        if (hasUnread) {
          setThreads((prev) =>
            prev.map((t) =>
              t.threadId === selectedThreadId ? { ...t, hasUnread: false } : t
            )
          );
          await markThreadRead(selectedThreadId, true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedThreadId, accountEmails]);

  const handleArchive = React.useCallback(async () => {
    if (!selectedThreadId) return;
    const id = selectedThreadId;
    const nextFolder: MailFolder = folder === "archive" ? "inbox" : "archive";
    setThreads((prev) => prev.filter((t) => t.threadId !== id));
    setMobileShowReader(false);
    await moveThreadToFolder(id, nextFolder);
    await refreshThreads();
  }, [selectedThreadId, folder, refreshThreads]);

  const handleTrash = React.useCallback(async () => {
    if (!selectedThreadId) return;
    const id = selectedThreadId;
    setThreads((prev) => prev.filter((t) => t.threadId !== id));
    setMobileShowReader(false);
    if (folder === "trash") {
      await deleteThreadPermanently(id);
    } else {
      await moveThreadToFolder(id, "trash");
    }
    await refreshThreads();
  }, [selectedThreadId, folder, refreshThreads]);

  const handleToggleUnread = React.useCallback(async () => {
    if (!selectedThread) return;
    const nextIsRead = selectedThread.hasUnread;
    setThreads((prev) =>
      prev.map((t) =>
        t.threadId === selectedThread.threadId
          ? { ...t, hasUnread: !nextIsRead }
          : t
      )
    );
    await markThreadRead(selectedThread.threadId, nextIsRead);
  }, [selectedThread]);

  // Global keyboard shortcuts (0.email / Linear style)
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;

      if (composeOpen || accountsOpen) return;

      if (e.key === "Escape" && isEditable) {
        target?.blur();
        return;
      }

      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case "c": {
          e.preventDefault();
          setComposeOpen(true);
          break;
        }
        case "/": {
          e.preventDefault();
          searchInputRef.current?.focus();
          break;
        }
        case "j": {
          e.preventDefault();
          if (threads.length === 0) return;
          const idx = threads.findIndex((t) => t.threadId === selectedThreadId);
          const nextIdx = idx < threads.length - 1 ? idx + 1 : 0;
          setSelectedThreadId(threads[nextIdx].threadId);
          break;
        }
        case "k": {
          e.preventDefault();
          if (threads.length === 0) return;
          const idx = threads.findIndex((t) => t.threadId === selectedThreadId);
          const prevIdx = idx > 0 ? idx - 1 : threads.length - 1;
          setSelectedThreadId(threads[prevIdx].threadId);
          break;
        }
        case "r": {
          e.preventDefault();
          replyTextareaRef.current?.focus();
          break;
        }
        case "e": {
          e.preventDefault();
          void handleArchive();
          break;
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composeOpen, accountsOpen, threads, selectedThreadId, handleArchive]);

  async function handleQuickReply(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedThreadId || threadMessages.length === 0 || sendingReply) return;

    const latest = threadMessages[threadMessages.length - 1];
    const replyToAddress = accountEmails.includes(
      latest.fromAddress.toLowerCase()
    )
      ? latest.toAddress
      : latest.fromAddress;

    const subject = latest.subject.toLowerCase().startsWith("re:")
      ? latest.subject
      : `Re: ${latest.subject}`;

    const references = threadMessages.map((m) => m.messageId);

    setSendingReply(true);
    setReplyError(null);

    const res = await sendEmailAction({
      fromAddress: replyFrom || accounts[0]?.email || "",
      toAddress: replyToAddress,
      subject,
      textBody: replyBody,
      replyToThreadId: selectedThreadId,
      inReplyTo: latest.messageId,
      references,
    });

    setSendingReply(false);
    if (!res.success) {
      setReplyError(res.error || "Antwort konnte nicht gesendet werden.");
      return;
    }

    setReplyBody("");
    if (res.email) {
      setThreadMessages((prev) => [...prev, res.email!]);
      setTimeout(
        () => threadEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        50
      );
    }
    await refreshThreads();
  }

  async function handleLogout() {
    await signOut();
    router.replace("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D0D0F] text-[#EDEDEF]">
      {/* Top Brand */}
      <div className="flex h-12 items-center justify-between border-b border-[#1F1F23] px-3">
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#27272C] bg-[#161619]">
              <Mail className="h-3.5 w-3.5 text-[#EDEDEF]" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight">
              MOIN26
            </span>
          </div>
        )}
        <Button
          variant="ghost"
          size="iconSm"
          className="hidden lg:inline-flex"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label="Sidebar umschalten"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="iconSm"
          className="lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Menü schließen"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Compose Button */}
      <div className="p-2.5">
        <Button
          onClick={() => {
            setComposeOpen(true);
            setDrawerOpen(false);
          }}
          className={cn(
            "w-full justify-center gap-2",
            sidebarCollapsed ? "px-0" : "justify-between px-3"
          )}
          size="sm"
        >
          <span className="flex items-center gap-2">
            <PenSquare className="h-3.5 w-3.5" />
            {!sidebarCollapsed && <span>Compose</span>}
          </span>
          {!sidebarCollapsed && (
            <kbd className="rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px]">
              C
            </kbd>
          )}
        </Button>
      </div>

      {/* Folders & Mailboxes */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-1">
        <div className="space-y-0.5">
          {!sidebarCollapsed && (
            <div className="px-2 pb-1 font-mono text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Folders
            </div>
          )}
          {MAIL_FOLDERS.map((item) => {
            const Icon = FOLDER_ICONS[item.id];
            const active = folder === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFolder(item.id);
                  setDrawerOpen(false);
                  setMobileShowReader(false);
                }}
                title={item.label}
                className={cn(
                  "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors cursor-pointer touch-manipulation",
                  active
                    ? "bg-[#1A1A1E] font-medium text-[#EDEDEF]"
                    : "text-[#8A8A93] hover:bg-[#151518] hover:text-[#EDEDEF]",
                  sidebarCollapsed && "justify-center px-0"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Dynamic IMAP/SMTP Mailboxes */}
        {!sidebarCollapsed && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#5C5C66]">
                Mailboxes
              </span>
              <button
                type="button"
                onClick={() => {
                  setAccountsOpen(true);
                  setDrawerOpen(false);
                }}
                className="font-mono text-[10px] text-[#8A8A93] hover:text-[#EDEDEF] cursor-pointer"
              >
                + Setup
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setMailbox("all");
                setDrawerOpen(false);
              }}
              className={cn(
                "flex h-9 w-full items-center gap-2 rounded-md px-2.5 font-mono text-xs transition-colors cursor-pointer touch-manipulation",
                mailbox === "all"
                  ? "bg-[#1A1A1E] text-[#EDEDEF]"
                  : "text-[#8A8A93] hover:bg-[#151518] hover:text-[#EDEDEF]"
              )}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A8A93]" />
              <span className="truncate">Alle Postfächer</span>
            </button>
            {accounts.map((acc, idx) => {
              const active = mailbox === acc.email;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setMailbox(acc.email);
                    setDrawerOpen(false);
                  }}
                  className={cn(
                    "flex h-9 w-full items-center gap-2 rounded-md px-2.5 font-mono text-xs transition-colors cursor-pointer touch-manipulation",
                    active
                      ? "bg-[#1A1A1E] text-[#EDEDEF]"
                      : "text-[#8A8A93] hover:bg-[#151518] hover:text-[#EDEDEF]"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      idx % 2 === 0 ? "bg-blue-400" : "bg-emerald-400"
                    )}
                  />
                  <span className="truncate">{acc.email}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Bottom Settings & User Menu */}
      <div className="border-t border-[#1F1F23] p-2.5 space-y-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setAccountsOpen(true);
            setDrawerOpen(false);
          }}
          className={cn(
            "w-full",
            sidebarCollapsed ? "justify-center px-0" : "justify-start px-2.5"
          )}
          title="IMAP & SMTP Einstellungen"
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>IMAP / SMTP</span>}
        </Button>

        <div
          className={cn(
            "flex items-center gap-2 pt-1",
            sidebarCollapsed ? "justify-center" : "justify-between px-1"
          )}
        >
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[#EDEDEF]">
                {userName}
              </div>
              <div className="truncate font-mono text-[10px] text-[#6E6E77]">
                {userEmail}
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            size="iconSm"
            onClick={handleLogout}
            title="Abmelden"
            aria-label="Abmelden"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#0A0A0B] text-[#EDEDEF]">
      {/* Desktop / iPad Landscape Left Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-[#1F1F23] transition-[width] duration-150 lg:block",
          sidebarCollapsed ? "w-14" : "w-56"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile / iPad Portrait Slide-over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-black/60 backdrop-blur-[1px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="h-full w-64 border-r border-[#1F1F23] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Middle Column: Mail List */}
      <section
        className={cn(
          "flex h-full w-full flex-col border-r border-[#1F1F23] bg-[#0A0A0B] md:w-[340px] md:shrink-0 lg:w-[360px]",
          mobileShowReader ? "hidden md:flex" : "flex"
        )}
      >
        {/* Top Search & IMAP Sync Bar */}
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[#1F1F23] px-2.5">
          <Button
            variant="ghost"
            size="iconSm"
            className="lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Menü öffnen"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5C66]" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen… (/)"
              className="h-8 w-full rounded-md border border-[#1F1F23] bg-[#111113] pl-8 pr-3 text-xs text-[#EDEDEF] placeholder:text-[#5C5C66] focus:border-[#32323A] focus:outline-none"
            />
          </div>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={handleSyncImap}
            disabled={syncingImap}
            aria-label="IMAP synchronisieren"
            title="IMAP synchronisieren"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                (loadingList || syncingImap) && "animate-spin"
              )}
            />
          </Button>
        </div>

        {/* Sync Status / Error Banner */}
        {syncError && (
          <div className="border-b border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            Sync-Fehler: {syncError}
          </div>
        )}
        {!syncError && syncStatus && (
          <div className="border-b border-[#1F1F23] bg-[#0D0D0F] px-3 py-1.5 font-mono text-[11px] text-[#6E6E77]">
            {syncStatus}
          </div>
        )}

        {/* Thread List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#16161A]">
          {accounts.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Settings className="mb-2.5 h-7 w-7 text-[#2E2E36]" />
              <p className="text-sm font-medium text-[#EDEDEF]">
                Kein Postfach verbunden
              </p>
              <p className="mt-1 text-xs text-[#6E6E77]">
                Verbinde dein erstes IMAP/SMTP-Postfach, um Mails abzurufen und zu senden.
              </p>
              <Button
                size="sm"
                className="mt-4"
                onClick={() => setAccountsOpen(true)}
              >
                IMAP / SMTP verbinden
              </Button>
            </div>
          ) : threads.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Inbox className="mb-2.5 h-7 w-7 text-[#2E2E36]" />
              <p className="text-sm font-medium text-[#8A8A93]">
                Keine Nachrichten
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                {folder} · {mailbox === "all" ? "alle Postfächer" : mailbox}
              </p>
            </div>
          ) : (
            threads.map((thread) => {
              const mail = thread.latestEmail;
              const isSelected = thread.threadId === selectedThreadId;
              const displaySender =
                folder === "sent"
                  ? `To: ${mail.toAddress}`
                  : mail.fromName || mail.fromAddress;

              return (
                <button
                  key={thread.threadId}
                  type="button"
                  onClick={() => {
                    setSelectedThreadId(thread.threadId);
                    setMobileShowReader(true);
                  }}
                  className={cn(
                    "flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors cursor-pointer touch-manipulation",
                    isSelected
                      ? "bg-[#151519]"
                      : "hover:bg-[#111113] active:bg-[#151519]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {thread.hasUnread && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-[#3B82F6]"
                          aria-label="Ungelesen"
                        />
                      )}
                      <span
                        className={cn(
                          "truncate text-[13px]",
                          thread.hasUnread
                            ? "font-semibold text-[#FFFFFF]"
                            : "font-medium text-[#D4D4D8]"
                        )}
                      >
                        {displaySender}
                      </span>
                      {thread.messageCount > 1 && (
                        <span className="shrink-0 rounded bg-[#1F1F23] px-1.5 py-0.5 font-mono text-[10px] text-[#8A8A93]">
                          {thread.messageCount}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#6E6E77]">
                      {formatRelativeDate(mail.createdAt)}
                    </span>
                  </div>

                  <div
                    className={cn(
                      "truncate text-[13px]",
                      thread.hasUnread
                        ? "font-medium text-[#EDEDEF]"
                        : "text-[#A1A1AA]"
                    )}
                  >
                    {mail.subject}
                  </div>

                  <div className="truncate text-xs text-[#6E6E77]">
                    {extractSnippet(mail.textBody, mail.htmlBody)}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Column: Thread Reader & Quick Reply */}
      <main
        className={cn(
          "flex h-full flex-1 flex-col overflow-hidden bg-[#111113]",
          mobileShowReader ? "flex" : "hidden md:flex"
        )}
      >
        {!selectedThread ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <Mail className="mb-3 h-8 w-8 text-[#27272C]" />
            <p className="text-sm text-[#8A8A93]">
              Wähle eine Konversation aus
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 font-mono text-[11px] text-[#52525B]">
              <span>[C] Compose</span>
              <span>[J/K] Navigate</span>
              <span>[R] Reply</span>
              <span>[E] Archive</span>
              <span>[/] Search</span>
            </div>
          </div>
        ) : (
          <>
            {/* Thread Toolbar */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#1F1F23] bg-[#0D0D0F] px-3">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="iconSm"
                  className="md:hidden"
                  onClick={() => setMobileShowReader(false)}
                  aria-label="Zurück zur Liste"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleArchive}
                  title="Archivieren (E)"
                >
                  <Archive className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {folder === "archive" ? "Inbox" : "Archive"}
                  </span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleTrash}
                  title={
                    folder === "trash" ? "Endgültig löschen" : "In Papierkorb"
                  }
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {folder === "trash" ? "Delete" : "Trash"}
                  </span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleToggleUnread}
                  title="Gelesen / Ungelesen umschalten"
                >
                  {selectedThread.hasUnread ? (
                    <MailOpen className="h-4 w-4" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">
                    {selectedThread.hasUnread ? "Mark read" : "Mark unread"}
                  </span>
                </Button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => replyTextareaRef.current?.focus()}
              >
                <Reply className="h-3.5 w-3.5" />
                <span>Reply</span>
              </Button>
            </header>

            {/* Thread Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <div className="mx-auto max-w-3xl">
                <h1 className="mb-5 text-lg font-semibold tracking-tight text-[#EDEDEF]">
                  {selectedThread.latestEmail.subject}
                </h1>

                {loadingThread ? (
                  <div className="flex items-center gap-2 py-8 font-mono text-xs text-[#6E6E77]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Lade Konversation…
                  </div>
                ) : (
                  <div className="space-y-4">
                    {threadMessages.map((msg) => (
                      <article
                        key={msg.id}
                        className="rounded-lg border border-[#1F1F23] bg-[#0D0D0F] p-4 sm:p-5"
                      >
                        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#19191D] pb-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium text-[#EDEDEF]">
                                {msg.fromName || msg.fromAddress}
                              </span>
                              <span className="truncate font-mono text-xs text-[#6E6E77]">
                                &lt;{msg.fromAddress}&gt;
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#5C5C66]">
                              To: {msg.toAddress}
                            </div>
                          </div>
                          <time className="shrink-0 font-mono text-[11px] text-[#6E6E77]">
                            {formatFullDate(msg.createdAt)}
                          </time>
                        </div>

                        <SafeHtmlViewer
                          htmlBody={msg.htmlBody}
                          textBody={msg.textBody}
                        />
                      </article>
                    ))}
                    <div ref={threadEndRef} />
                  </div>
                )}
              </div>
            </div>

            {/* Fixed Quick-Reply Box */}
            <form
              onSubmit={handleQuickReply}
              className="shrink-0 border-t border-[#1F1F23] bg-[#0D0D0F] p-3 sm:px-6 sm:py-3.5"
            >
              <div className="mx-auto max-w-3xl rounded-lg border border-[#1F1F23] bg-[#111113] focus-within:border-[#32323A]">
                <div className="flex items-center justify-between border-b border-[#1A1A1F] px-3 py-1.5">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#6E6E77]">
                    <span>Reply as</span>
                    <select
                      value={replyFrom}
                      onChange={(e) => setReplyFrom(e.target.value)}
                      className="bg-transparent font-mono text-[11px] text-[#EDEDEF] focus:outline-none"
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
                  </div>
                  <span className="hidden font-mono text-[10px] text-[#52525B] sm:inline">
                    ⌘/Ctrl + Enter
                  </span>
                </div>

                <textarea
                  ref={replyTextareaRef}
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickReply();
                    }
                  }}
                  placeholder="Schnelle Antwort schreiben… (R)"
                  className="w-full resize-none bg-transparent px-3 py-2.5 text-sm text-[#EDEDEF] placeholder:text-[#52525B] focus:outline-none"
                />

                {replyError && (
                  <div className="px-3 pb-2 text-xs text-red-400">
                    {replyError}
                  </div>
                )}

                <div className="flex items-center justify-end border-t border-[#1A1A1F] px-3 py-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      sendingReply ||
                      !replyBody.trim() ||
                      accounts.length === 0
                    }
                  >
                    {sendingReply ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Senden…
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        Antworten
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </form>
          </>
        )}
      </main>

      <ComposeModal
        open={composeOpen}
        accounts={accounts}
        defaultFrom={mailbox === "all" ? accounts[0]?.email ?? "" : mailbox}
        onClose={() => setComposeOpen(false)}
        onSent={() => {
          void refreshThreads();
        }}
      />

      <AccountsModal
        open={accountsOpen}
        accounts={accounts}
        onClose={() => setAccountsOpen(false)}
        onChanged={() => {
          void refreshAccounts();
          void refreshThreads();
        }}
      />
    </div>
  );
}
