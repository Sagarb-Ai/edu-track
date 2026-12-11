import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getAppBaseUrl, resolveRequestOrigin } from "@/lib/app-url";

function makeHeaders(map: Record<string, string>) {
  return {
    get(name: string) {
      return map[name.toLowerCase()] ?? null;
    },
  };
}

describe("app-url origin resolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("uses request host and forwarded protocol when NEXT_PUBLIC_APP_URL is localhost", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

    const url = getAppBaseUrl(
      makeHeaders({
        host: "192.168.1.8:3000",
        "x-forwarded-proto": "https",
      }),
    );

    expect(url).toBe("https://192.168.1.8:3000");
  });

  it("resolves HTTPS tunnel origin from x-forwarded-host", () => {
    const origin = resolveRequestOrigin(
      makeHeaders({
        host: "localhost:3000",
        "x-forwarded-host": "edutrack.ngrok-free.app",
        "x-forwarded-proto": "https",
      }),
    );

    expect(origin).toBe("https://edutrack.ngrok-free.app");
  });

  it("defaults non-localhost hosts to https when x-forwarded-proto is absent", () => {
    const origin = resolveRequestOrigin(
      makeHeaders({
        host: "192.168.1.8:3000",
      }),
    );

    expect(origin).toBe("https://192.168.1.8:3000");
  });

  it("prefers non-localhost NEXT_PUBLIC_APP_URL over request headers", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://attendance.college.edu/";

    const url = getAppBaseUrl(
      makeHeaders({
        host: "192.168.1.8:3000",
      }),
    );

    expect(url).toBe("https://attendance.college.edu");
  });

  it("uses Vercel production/deployment URLs when no headers are present", () => {
    process.env.VERCEL_URL = "edutrack-preview.vercel.app";

    expect(getAppBaseUrl()).toBe("https://edutrack-preview.vercel.app");
  });

  it("falls back to localhost when no non-local URL is configured", () => {
    expect(getAppBaseUrl()).toBe("http://localhost:3000");
  });
});
