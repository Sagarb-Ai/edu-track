import type { ReactNode } from "react";
import { requireAuth } from "@/lib/auth/session";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await requireAuth("student");

  return (
    <DashboardShell
      roleTitle="Student Portal"
      navItems={STUDENT_NAV_ITEMS}
      profile={profile}
    >
      {children}
    </DashboardShell>
  );
}
