import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { RegisterForm } from "@/components/auth/register-form";
import {
  getAuthenticatedProfile,
  getRegistrationRequestStatus,
  getRoleHomePath,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await getAuthenticatedProfile();
  if (profile) {
    redirect(getRoleHomePath(profile.role));
  }

  const request = await getRegistrationRequestStatus();
  if (request && (request.status === "pending" || request.status === "rejected")) {
    redirect("/pending");
  }

  const params = await searchParams;
  const inviteToken =
    typeof params.invite === "string" ? params.invite : null;
  const email = typeof params.email === "string" ? params.email : null;
  const department =
    typeof params.department === "string" ? params.department : null;

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to sign in
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <RegisterForm
          inviteToken={inviteToken}
          prefilledEmail={email}
          invitedDepartment={department}
        />
      </main>
    </div>
  );
}
