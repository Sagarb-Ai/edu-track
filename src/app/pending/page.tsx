import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { PendingStatus } from "@/components/auth/pending-status";
import {
  getAuthenticatedProfile,
  getRegistrationRequestStatus,
  getRoleHomePath,
} from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Approved users should never see the pending screen.
  const profile = await getAuthenticatedProfile();
  if (profile) {
    redirect(getRoleHomePath(profile.role));
  }

  const request = await getRegistrationRequestStatus();
  if (!request) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/login" className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="size-5" />
            </div>
            <span className="text-sm font-semibold">EduTrack</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <PendingStatus request={request} />
      </main>
    </div>
  );
}
