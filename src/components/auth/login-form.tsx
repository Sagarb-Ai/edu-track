"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpenCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { UserRole } from "@/types/attendance";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid institutional email."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export function LoginForm({ supabaseReady }: { supabaseReady: boolean }) {
  const router = useRouter();
  const [roleTab, setRoleTab] = useState<UserRole>("teacher");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your credentials.");
      return;
    }

    if (!supabaseReady) {
      setError(
        "Supabase credentials in .env.local are missing or still set to placeholder values. Add your real Supabase URL and anon key (see docs/supabase-setup.md), then restart the dev server.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword(
        {
          email: parsed.data.email,
          password: parsed.data.password,
        },
      );

      if (signInError || !data.user) {
        setError(signInError?.message ?? "Invalid email or password.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        await supabase.auth.signOut();
        setError("Unable to verify your account profile. Please try again.");
        return;
      }

      if (!profile) {
        // No profile yet: this may be a pending or rejected registration.
        const { data: request } = await supabase
          .from("registration_requests")
          .select("status")
          .eq("user_id", data.user.id)
          .maybeSingle();

        if (request) {
          router.replace("/pending");
          router.refresh();
          return;
        }

        await supabase.auth.signOut();
        setError(
          "Your account has not been provisioned with an academic profile. Contact your instructor.",
        );
        return;
      }

      if (profile.role !== roleTab) {
        await supabase.auth.signOut();
        setError(
          `This account is registered as a ${profile.role}. Switch to the ${profile.role === "teacher" ? "Teacher" : "Student"} tab to sign in.`,
        );
        return;
      }

      router.replace(profile.role === "teacher" ? "/teacher" : "/student");
      router.refresh();
    } catch {
      setError("Unable to reach authentication service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-2">
      {/* Left Academic Brand Panel */}
      <div className="flex flex-col justify-between bg-slate-900 p-8 text-slate-50 lg:p-12">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="size-6" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight">EduTrack</span>
            <p className="text-xs text-slate-400">
              Student Attendance Management System
            </p>
          </div>
        </div>

        <div className="my-10 space-y-6 lg:my-0">
          <h1 className="max-w-md text-3xl font-bold tracking-tight sm:text-4xl">
            Reliable attendance tracking for modern classrooms.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Manage classes, track live and manual attendance, verify timed QR
            check-ins, and surface early 75% threshold alerts for students and
            faculty.
          </p>

          <div className="grid max-w-md gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-3.5">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-indigo-400" />
              <div>
                <p className="text-sm font-medium">Role-Isolated Portals</p>
                <p className="text-xs text-slate-400">
                  Server-verified sessions and PostgreSQL Row Level Security.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-3.5">
              <BookOpenCheck className="mt-0.5 size-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-sm font-medium">Real-Time & QR Check-In</p>
                <p className="text-xs text-slate-400">
                  90-second rotating QR tokens with automatic threshold alerts.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          New accounts can self-register, but access requires faculty approval.
        </p>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex items-center justify-center bg-background p-6 sm:p-10">
        <Card className="w-full max-w-md shadow-sm">
          <CardHeader className="space-y-2">
            <CardTitle>
              <h2 className="text-2xl font-bold">Sign in</h2>
            </CardTitle>
            <CardDescription>
              Select your institutional role and enter your credentials.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!supabaseReady && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertTitle>Configuration Required</AlertTitle>
                <AlertDescription>
                  Supabase credentials in <code>.env.local</code> are missing or
                  still set to placeholder values. Replace{" "}
                  <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> with your Supabase
                  project values (see <code>docs/supabase-setup.md</code>), then
                  restart the server.
                </AlertDescription>
              </Alert>
            )}

            <Tabs
              value={roleTab}
              onValueChange={(value) => {
                if (value === "teacher" || value === "student") {
                  setRoleTab(value);
                  setError(null);
                }
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="teacher">Teacher Portal</TabsTrigger>
                <TabsTrigger value="student">Student Portal</TabsTrigger>
              </TabsList>
            </Tabs>

            {error && (
              <Alert variant="destructive" role="alert">
                <AlertCircle className="size-4" />
                <AlertTitle>Sign-in failed</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="email">Institutional Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={
                    roleTab === "teacher"
                      ? "teacher@edutrack.local"
                      : "student1@edutrack.local"
                  }
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
                    className="pr-10"
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-0.5 right-1"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Verifying credentials...
                  </>
                ) : (
                  <>
                    <UserCheck className="mr-2 size-4" />
                    Sign in as {roleTab === "teacher" ? "Teacher" : "Student"}
                  </>
                )}
              </Button>
            </form>

            <div className="text-center text-sm text-muted-foreground">
              New here?{" "}
              <Link
                href="/register"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Create an account
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
