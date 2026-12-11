"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  School,
  UserCircle,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { NavIconKey, NavItemConfig } from "@/lib/navigation";
import type { UserProfile } from "@/types/academic";
import { cn } from "cn";

function NavIcon({ icon }: { icon: NavIconKey }) {
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard className="size-4" />;
    case "students":
      return <Users className="size-4" />;
    case "classes":
      return <School className="size-4" />;
    case "subjects":
      return <BookOpen className="size-4" />;
    case "attendance":
      return <CalendarCheck className="size-4" />;
    case "reports":
      return <BarChart3 className="size-4" />;
    case "scan":
      return <QrCode className="size-4" />;
    case "profile":
      return <UserCircle className="size-4" />;
    case "approvals":
      return <UserPlus className="size-4" />;
  }
}

function SidebarLinks({
  items,
  pathname,
  onNavigate,
}: {
  items: NavItemConfig[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Sidebar Navigation">
      {items.map((item) => {
        const isRoot = item.href === "/teacher" || item.href === "/student";
        const isActive = isRoot
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <NavIcon icon={item.icon} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarFooter({ profile }: { profile: UserProfile }) {
  return (
    <div className="border-t p-3">
      <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-muted/60 px-2.5 py-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
          {profile.fullName
            .split(" ")
            .map((part) => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-foreground">
            {profile.fullName}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {profile.email}
          </p>
        </div>
      </div>
      <form action="/auth/logout" method="POST">
        <Button type="submit" variant="outline" size="sm" className="w-full">
          <LogOut className="mr-2 size-3.5" />
          Sign Out
        </Button>
      </form>
    </div>
  );
}

export function DashboardShell({
  roleTitle,
  navItems,
  profile,
  children,
}: {
  roleTitle: string;
  navItems: NavItemConfig[];
  profile: UserProfile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b px-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <GraduationCap className="size-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-foreground">
              EduTrack
            </p>
            <p className="text-[11px] font-medium text-muted-foreground">
              {roleTitle}
            </p>
          </div>
        </div>
        <SidebarLinks items={navItems} pathname={pathname} />
        <SidebarFooter profile={profile} />
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Open navigation menu"
                  />
                }
              >
                <Menu className="size-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetHeader className="border-b px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-2 text-base">
                    <GraduationCap className="size-5 text-primary" />
                    EduTrack — {roleTitle}
                  </SheetTitle>
                </SheetHeader>
                <div className="flex h-[calc(100%-65px)] flex-col">
                  <SidebarLinks
                    items={navItems}
                    pathname={pathname}
                    onNavigate={() => setMobileOpen(false)}
                  />
                  <SidebarFooter profile={profile} />
                </div>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="capitalize">
                {profile.role}
              </Badge>
              <Separator orientation="vertical" className="hidden h-4 sm:block" />
              <span className="hidden text-sm font-medium text-muted-foreground sm:inline">
                {profile.department ?? "Academic Portal"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell />
            <form action="/auth/logout" method="POST" className="hidden sm:block">
              <Button type="submit" variant="ghost" size="sm">
                <LogOut className="mr-1.5 size-4" />
                Logout
              </Button>
            </form>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
