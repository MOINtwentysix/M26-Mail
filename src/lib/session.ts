import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

export async function getServerSession() {
  const auth = getAuth();
  const reqHeaders = await headers();
  return auth.api.getSession({
    headers: reqHeaders,
  });
}

export async function requireSession() {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/login");
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail && session.user.email.toLowerCase() !== adminEmail) {
    redirect("/login");
  }

  return session;
}
