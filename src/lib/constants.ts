import type { MailFolder, MailboxAddress } from "@/db/schema";

export const MAILBOX_ADDRESSES: readonly MailboxAddress[] = [
  "eymen@moin26.dev",
  "sponsors@moin26.dev",
] as const;

export const MAIL_FOLDERS: readonly {
  id: MailFolder;
  label: string;
}[] = [
  { id: "inbox", label: "Inbox" },
  { id: "sent", label: "Sent" },
  { id: "archive", label: "Archive" },
  { id: "trash", label: "Trash" },
] as const;
