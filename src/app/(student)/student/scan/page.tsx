import { requireAuth } from "@/lib/auth/session";
import { QrScannerClient } from "@/components/student/qr-scanner-client";

export default async function StudentScanPage() {
  const profile = await requireAuth("student");
  return <QrScannerClient profile={profile} />;
}
