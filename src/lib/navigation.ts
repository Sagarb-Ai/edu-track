export type NavIconKey =
  | "dashboard"
  | "students"
  | "classes"
  | "subjects"
  | "attendance"
  | "reports"
  | "scan"
  | "profile"
  | "approvals";

export interface NavItemConfig {
  label: string;
  href: string;
  icon: NavIconKey;
}

export const TEACHER_NAV_ITEMS: NavItemConfig[] = [
  { label: "Dashboard", href: "/teacher", icon: "dashboard" },
  { label: "Students", href: "/teacher/students", icon: "students" },
  { label: "Classes", href: "/teacher/classes", icon: "classes" },
  { label: "Subjects", href: "/teacher/subjects", icon: "subjects" },
  { label: "Attendance", href: "/teacher/attendance", icon: "attendance" },
  { label: "Reports", href: "/teacher/reports", icon: "reports" },
  { label: "Approvals", href: "/teacher/approvals", icon: "approvals" },
];

export const STUDENT_NAV_ITEMS: NavItemConfig[] = [
  { label: "Dashboard", href: "/student", icon: "dashboard" },
  { label: "My Attendance", href: "/student/attendance", icon: "attendance" },
  { label: "QR Check-In", href: "/student/scan", icon: "scan" },
  { label: "My Courses", href: "/student/courses", icon: "subjects" },
  { label: "My Profile", href: "/student/profile", icon: "profile" },
];
