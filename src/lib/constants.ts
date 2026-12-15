import type { MailFolder } from "@/db/schema";

export const MAIL_FOLDERS: readonly {
  id: MailFolder;
  label: string;
}[] = [
  { id: "inbox", label: "Inbox" },
  { id: "sent", label: "Sent" },
  { id: "archive", label: "Archive" },
  { id: "trash", label: "Trash" },
] as const;
