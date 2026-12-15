import { redirect } from "next/navigation";
import { hasAnyUser } from "@/app/actions/setup";
import { SetupForm } from "@/components/auth/setup-form";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const alreadyInitialized = await hasAnyUser();
  if (alreadyInitialized) {
    redirect("/login");
  }

  const defaultEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "";
  return <SetupForm defaultEmail={defaultEmail} />;
}
