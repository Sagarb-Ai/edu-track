import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockCert, mockInitializeApp, mockGetApp, mockGetApps } = vi.hoisted(
  () => ({
    mockCert: vi.fn((credentials: unknown) => ({ credentials })),
    mockInitializeApp: vi.fn((options: unknown) => ({
      name: "[DEFAULT]",
      options,
    })),
    mockGetApp: vi.fn(() => ({ name: "[DEFAULT]" })),
    mockGetApps: vi.fn(() => [] as Array<{ name: string }>),
  }),
);

vi.mock("firebase-admin/app", () => ({
  cert: mockCert,
  initializeApp: mockInitializeApp,
  getApp: mockGetApp,
  getApps: mockGetApps,
}));

vi.mock("firebase-admin/auth", () => ({
  getAuth: vi.fn(() => ({ kind: "auth" })),
}));

vi.mock("firebase-admin/firestore", () => ({
  getFirestore: vi.fn(() => ({ kind: "firestore" })),
}));

vi.mock("firebase-admin/messaging", () => ({
  getMessaging: vi.fn(() => ({ kind: "messaging" })),
}));

import {
  getFirebaseAdminApp,
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
  getFirebaseAdminMessaging,
} from "@/lib/firebase/admin";
import {
  getFirebaseAdminEnv,
  isFirebaseAdminConfigured,
} from "@/lib/firebase/env";

describe("Firebase Admin server-only setup", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetApps.mockReturnValue([]);
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("marks both Firebase server modules with server-only", () => {
    const envSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/firebase/env.ts"),
      "utf8",
    );
    const adminSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/firebase/admin.ts"),
      "utf8",
    );

    expect(envSource.startsWith('import "server-only";')).toBe(true);
    expect(adminSource.startsWith('import "server-only";')).toBe(true);
  });

  it("rejects missing or placeholder environment variables", () => {
    expect(isFirebaseAdminConfigured()).toBe(false);
    expect(() => getFirebaseAdminEnv()).toThrow(/FIREBASE_PROJECT_ID/);

    process.env.FIREBASE_PROJECT_ID = "your-firebase-project-id";
    process.env.FIREBASE_CLIENT_EMAIL =
      "firebase-adminsdk-xxxxx@your-firebase-project-id.iam.gserviceaccount.com";
    process.env.FIREBASE_PRIVATE_KEY =
      "-----BEGIN PRIVATE KEY-----\\nyour-private-key\\n-----END PRIVATE KEY-----\\n";

    expect(isFirebaseAdminConfigured()).toBe(false);
    expect(() => getFirebaseAdminEnv()).toThrow(/FIREBASE_PROJECT_ID/);
  });

  it("normalizes escaped newlines in FIREBASE_PRIVATE_KEY", () => {
    process.env.FIREBASE_PROJECT_ID = "edutrack-attendance-74a16";
    process.env.FIREBASE_CLIENT_EMAIL =
      "firebase-adminsdk-fbsvc@edutrack-attendance-74a16.iam.gserviceaccount.com";
    process.env.FIREBASE_PRIVATE_KEY =
      "-----BEGIN PRIVATE KEY-----\\nLINE1\\nLINE2\\n-----END PRIVATE KEY-----\\n";

    expect(isFirebaseAdminConfigured()).toBe(true);
    const env = getFirebaseAdminEnv();
    expect(env.projectId).toBe("edutrack-attendance-74a16");
    expect(env.clientEmail).toBe(
      "firebase-adminsdk-fbsvc@edutrack-attendance-74a16.iam.gserviceaccount.com",
    );
    expect(env.privateKey).toBe(
      "-----BEGIN PRIVATE KEY-----\nLINE1\nLINE2\n-----END PRIVATE KEY-----",
    );
  });

  it("initializes the singleton Admin app once and exposes Admin SDK services", () => {
    process.env.FIREBASE_PROJECT_ID = "edutrack-attendance-74a16";
    process.env.FIREBASE_CLIENT_EMAIL =
      "firebase-adminsdk-fbsvc@edutrack-attendance-74a16.iam.gserviceaccount.com";
    process.env.FIREBASE_PRIVATE_KEY =
      "-----BEGIN PRIVATE KEY-----\\nKEYDATA\\n-----END PRIVATE KEY-----\\n";

    getFirebaseAdminApp();
    expect(mockCert).toHaveBeenCalledWith({
      projectId: "edutrack-attendance-74a16",
      clientEmail:
        "firebase-adminsdk-fbsvc@edutrack-attendance-74a16.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nKEYDATA\n-----END PRIVATE KEY-----",
    });
    expect(mockInitializeApp).toHaveBeenCalledTimes(1);

    mockGetApps.mockReturnValue([{ name: "[DEFAULT]" }]);
    getFirebaseAdminAuth();
    getFirebaseAdminFirestore();
    getFirebaseAdminMessaging();

    expect(mockGetApp).toHaveBeenCalledTimes(3);
    expect(mockInitializeApp).toHaveBeenCalledTimes(1);
  });
});
