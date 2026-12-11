import type { UserRole } from "./attendance";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentIdNumber: string | null;
  department: string | null;
  employeeId: string | null;
  phone: string | null;
  semester: string | null;
  classSection: string | null;
  createdAt: string;
}

export type RegistrationStatus = "pending" | "approved" | "rejected";

export interface RegistrationRequestSummary {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  requestedRole: UserRole;
  employeeId: string | null;
  studentIdNumber: string | null;
  department: string | null;
  phone: string | null;
  classSection: string | null;
  semester: string | null;
  status: RegistrationStatus;
  rejectionReason: string | null;
  createdAt: string;
}

export interface TeacherInviteSummary {
  id: string;
  email: string;
  department: string | null;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface ClassSummary {
  id: string;
  code: string;
  name: string;
  academicYear: string;
  semester: string;
  description: string | null;
  studentCount: number;
  subjectCount: number;
  createdAt: string;
}

export interface SubjectSummary {
  id: string;
  code: string;
  name: string;
  classId: string | null;
  className: string | null;
  classCode: string | null;
  credits: number;
  description: string | null;
  teachers: Array<{
    id: string;
    fullName: string;
    department: string | null;
  }>;
  createdAt: string;
}

export interface StudentWithClasses {
  id: string;
  email: string;
  fullName: string;
  studentIdNumber: string | null;
  department: string | null;
  createdAt: string;
  classes: Array<{
    id: string;
    code: string;
    name: string;
  }>;
}

export interface TeacherDirectoryEntry {
  id: string;
  fullName: string;
  email: string;
  department: string | null;
}

export interface StudentAcademicOverview {
  profile: UserProfile;
  classes: Array<{
    id: string;
    code: string;
    name: string;
    academicYear: string;
    semester: string;
    description: string | null;
  }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    classId: string | null;
    className: string | null;
    credits: number;
    description: string | null;
    teachers: Array<{
      id: string;
      fullName: string;
      department: string | null;
    }>;
  }>;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  type: "low_attendance_student" | "low_attendance_teacher" | "system";
  title: string;
  message: string;
  relatedStudentId: string | null;
  relatedSubjectId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}
