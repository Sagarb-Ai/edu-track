import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getAuthenticatedProfile, getRoleHomePath } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const profile = await getAuthenticatedProfile();
  if (profile) {
    redirect(getRoleHomePath(profile.role));
  }

  return <LoginForm supabaseReady={isSupabaseConfigured()} />;
}
