import type { ReactNode } from "react";
import { requireAuth } from "@/lib/auth/session";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { TEACHER_NAV_ITEMS } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await requireAuth("teacher");

  return (
    <DashboardShell
      roleTitle="Faculty Portal"
      navItems={TEACHER_NAV_ITEMS}
      profile={profile}
    >
      {children}
    </DashboardShell>
  );
}
