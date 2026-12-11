import { redirect } from "next/navigation";
import { getAuthenticatedProfile, getRoleHomePath } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    redirect("/login");
  }
  redirect(getRoleHomePath(profile.role));
}
