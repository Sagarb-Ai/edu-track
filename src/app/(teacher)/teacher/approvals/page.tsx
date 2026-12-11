import {
  listRegistrationRequestsAction,
  listTeacherInvitesAction,
} from "@/lib/actions/approvals";
import { listClassesAction } from "@/lib/actions/teacher-classes";
import { ApprovalsManager } from "@/components/teacher/approvals/approvals-manager";
import { ErrorState } from "@/components/shared/state-views";

export default async function TeacherApprovalsPage() {
  const [requestsRes, invitesRes, classesRes] = await Promise.all([
    listRegistrationRequestsAction(),
    listTeacherInvitesAction(),
    listClassesAction(),
  ]);

  if (!requestsRes.ok) {
    return (
      <ErrorState
        title="Unable to load registrations"
        message={requestsRes.error}
      />
    );
  }

  return (
    <ApprovalsManager
      initialRequests={requestsRes.data}
      initialInvites={invitesRes.ok ? invitesRes.data : []}
      classes={classesRes.ok ? classesRes.data : []}
    />
  );
}
