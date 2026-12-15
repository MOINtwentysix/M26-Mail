import { requireSession } from "@/lib/session";
import { listThreads } from "@/app/actions/mail";
import { MailClient } from "@/components/mail/mail-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await requireSession();
  const initialThreads = await listThreads({
    folder: "inbox",
    mailbox: "all",
  });

  return (
    <MailClient
      userEmail={session.user.email}
      userName={session.user.name}
      initialThreads={initialThreads}
    />
  );
}
