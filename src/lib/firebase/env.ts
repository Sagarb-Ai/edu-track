import "server-only";

export interface FirebaseAdminEnv {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const PLACEHOLDER_PROJECT_ID = "your-firebase-project-id";
const PLACEHOLDER_CLIENT_EMAIL =
  "firebase-adminsdk-xxxxx@your-firebase-project-id.iam.gserviceaccount.com";
const PLACEHOLDER_PRIVATE_KEY = "your-private-key";

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

/**
 * Returns true when all server-only Firebase Admin environment variables are
 * present and do not contain placeholder values.
 */
export function isFirebaseAdminConfigured(): boolean {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (!projectId || !clientEmail || !privateKey) {
    return false;
  }

  if (
    projectId === PLACEHOLDER_PROJECT_ID ||
    clientEmail === PLACEHOLDER_CLIENT_EMAIL ||
    privateKey.includes(PLACEHOLDER_PRIVATE_KEY)
  ) {
    return false;
  }

  return normalizePrivateKey(privateKey).includes("-----BEGIN PRIVATE KEY-----");
}

/**
 * Reads and validates server-only Firebase Admin credentials from process.env.
 */
export function getFirebaseAdminEnv(): FirebaseAdminEnv {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (
    !projectId ||
    !clientEmail ||
    !rawPrivateKey ||
    !isFirebaseAdminConfigured()
  ) {
    throw new Error(
      "Missing or placeholder FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY server environment variables.",
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(rawPrivateKey),
  };
}
