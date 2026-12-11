export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

const PLACEHOLDER_SUPABASE_HOST = "your-project-ref.supabase.co";
const PLACEHOLDER_ANON_KEY = "your-supabase-anon-key";
const PLACEHOLDER_SERVICE_ROLE_KEY = "your-supabase-service-role-key";

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSupabaseServiceRoleConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(key && key !== PLACEHOLDER_SERVICE_ROLE_KEY);
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return false;
  }

  if (
    url.includes(PLACEHOLDER_SUPABASE_HOST) ||
    anonKey === PLACEHOLDER_ANON_KEY
  ) {
    return false;
  }

  return isValidHttpUrl(url);
}

export function getSupabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey || !isSupabaseConfigured()) {
    throw new Error(
      "Missing or placeholder NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables.",
    );
  }

  return { url, anonKey };
}
