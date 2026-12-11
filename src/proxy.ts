import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isValidUserRole, getRoleHomePath } from "@/lib/auth/session-helpers";

const TEACHER_PREFIX = "/teacher";
const STUDENT_PREFIX = "/student";

function isProtectedPath(pathname: string): boolean {
  return (
    pathname === TEACHER_PREFIX ||
    pathname.startsWith(`${TEACHER_PREFIX}/`) ||
    pathname === STUDENT_PREFIX ||
    pathname.startsWith(`${STUDENT_PREFIX}/`)
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    if (isProtectedPath(pathname)) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  if (!user) {
    if (isProtectedPath(pathname)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile && isValidUserRole(profile.role) ? profile.role : null;

  if (!role) {
    // No profile yet: a pending/rejected applicant should be routed to /pending
    // rather than being treated as unauthenticated.
    const { data: registrationRequest } = await supabase
      .from("registration_requests")
      .select("status")
      .eq("user_id", user.id)
      .maybeSingle();

    const isApplicant =
      registrationRequest &&
      (registrationRequest.status === "pending" ||
        registrationRequest.status === "rejected");

    if (isApplicant) {
      if (pathname === "/pending") {
        return response;
      }
      if (
        pathname === "/" ||
        pathname === "/login" ||
        isProtectedPath(pathname)
      ) {
        return NextResponse.redirect(new URL("/pending", request.url));
      }
      return response;
    }

    if (isProtectedPath(pathname)) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  const roleHome = getRoleHomePath(role);

  if (pathname === "/" || pathname === "/login" || pathname === "/pending") {
    return NextResponse.redirect(new URL(roleHome, request.url));
  }

  if (
    (pathname === TEACHER_PREFIX || pathname.startsWith(`${TEACHER_PREFIX}/`)) &&
    role !== "teacher"
  ) {
    return NextResponse.redirect(new URL("/student", request.url));
  }

  if (
    (pathname === STUDENT_PREFIX || pathname.startsWith(`${STUDENT_PREFIX}/`)) &&
    role !== "student"
  ) {
    return NextResponse.redirect(new URL("/teacher", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
