import { requireSession } from "@/lib/session";
import { listThreads } from "@/app/actions/mail";
import { listMailAccounts } from "@/app/actions/accounts";
import { MailClient } from "@/components/mail/mail-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await requireSession();
  const [initialThreads, initialAccounts] = await Promise.all([
    listThreads({ folder: "inbox", mailbox: "all" }),
    listMailAccounts(),
  ]);

  return (
    <MailClient
      userEmail={session.user.email}
      userName={session.user.name}
      initialThreads={initialThreads}
      initialAccounts={initialAccounts}
    />
  );
}
