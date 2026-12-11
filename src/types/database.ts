export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: "teacher" | "student";
          student_id_number: string | null;
          department: string | null;
          employee_id: string | null;
          phone: string | null;
          semester: string | null;
          class_section: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          role: "teacher" | "student";
          student_id_number?: string | null;
          department?: string | null;
          employee_id?: string | null;
          phone?: string | null;
          semester?: string | null;
          class_section?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          role?: "teacher" | "student";
          student_id_number?: string | null;
          department?: string | null;
          employee_id?: string | null;
          phone?: string | null;
          semester?: string | null;
          class_section?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          code: string;
          name: string;
          academic_year: string;
          semester: string;
          description: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          academic_year: string;
          semester: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          academic_year?: string;
          semester?: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          code: string;
          name: string;
          class_id: string | null;
          credits: number;
          description: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          class_id?: string | null;
          credits?: number;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          class_id?: string | null;
          credits?: number;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      class_enrollments: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          assigned_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          assigned_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          student_id?: string;
          assigned_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      subject_teachers: {
        Row: {
          id: string;
          subject_id: string;
          teacher_id: string;
          assigned_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          teacher_id: string;
          assigned_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          subject_id?: string;
          teacher_id?: string;
          assigned_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      attendance_sessions: {
        Row: {
          id: string;
          class_id: string;
          subject_id: string;
          teacher_id: string;
          session_date: string;
          topic: string | null;
          status: "open" | "completed";
          closed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          subject_id: string;
          teacher_id: string;
          session_date?: string;
          topic?: string | null;
          status?: "open" | "completed";
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          subject_id?: string;
          teacher_id?: string;
          session_date?: string;
          topic?: string | null;
          status?: "open" | "completed";
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_records: {
        Row: {
          id: string;
          session_id: string;
          student_id: string;
          status: "present" | "absent";
          source: "manual" | "qr";
          marked_by: string | null;
          checked_in_at: string | null;
          check_in_latitude: number | null;
          check_in_longitude: number | null;
          check_in_accuracy_meters: number | null;
          check_in_distance_meters: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          student_id: string;
          status: "present" | "absent";
          source?: "manual" | "qr";
          marked_by?: string | null;
          checked_in_at?: string | null;
          check_in_latitude?: number | null;
          check_in_longitude?: number | null;
          check_in_accuracy_meters?: number | null;
          check_in_distance_meters?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          student_id?: string;
          status?: "present" | "absent";
          source?: "manual" | "qr";
          marked_by?: string | null;
          checked_in_at?: string | null;
          check_in_latitude?: number | null;
          check_in_longitude?: number | null;
          check_in_accuracy_meters?: number | null;
          check_in_distance_meters?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campus_geofences: {
        Row: {
          id: string;
          name: string;
          latitude: number;
          longitude: number;
          radius_meters: number;
          max_accuracy_meters: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          latitude: number;
          longitude: number;
          radius_meters?: number;
          max_accuracy_meters?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          latitude?: number;
          longitude?: number;
          radius_meters?: number;
          max_accuracy_meters?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_qr_tokens: {
        Row: {
          id: string;
          session_id: string;
          token_hash: string;
          created_by: string;
          expires_at: string;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          token_hash: string;
          created_by: string;
          expires_at: string;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          token_hash?: string;
          created_by?: string;
          expires_at?: string;
          revoked_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          type: "low_attendance_student" | "low_attendance_teacher" | "system";
          title: string;
          message: string;
          related_student_id: string | null;
          related_subject_id: string | null;
          dedupe_key: string | null;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          type: "low_attendance_student" | "low_attendance_teacher" | "system";
          title: string;
          message: string;
          related_student_id?: string | null;
          related_subject_id?: string | null;
          dedupe_key?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          recipient_id?: string;
          type?: "low_attendance_student" | "low_attendance_teacher" | "system";
          title?: string;
          message?: string;
          related_student_id?: string | null;
          related_subject_id?: string | null;
          dedupe_key?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      notification_delivery_logs: {
        Row: {
          id: string;
          recipient_id: string;
          channel: "in_app" | "email";
          alert_scope: string;
          cooldown_bucket: string;
          status: "sent" | "failed";
          provider_message_id: string | null;
          error_message: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          channel: "in_app" | "email";
          alert_scope: string;
          cooldown_bucket: string;
          status: "sent" | "failed";
          provider_message_id?: string | null;
          error_message?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          recipient_id?: string;
          channel?: "in_app" | "email";
          alert_scope?: string;
          cooldown_bucket?: string;
          status?: "sent" | "failed";
          provider_message_id?: string | null;
          error_message?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      teacher_invites: {
        Row: {
          id: string;
          email: string;
          token_hash: string;
          department: string | null;
          created_by: string;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          token_hash: string;
          department?: string | null;
          created_by: string;
          expires_at: string;
          used_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          token_hash?: string;
          department?: string | null;
          created_by?: string;
          expires_at?: string;
          used_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      registration_requests: {
        Row: {
          id: string;
          user_id: string;
          email: string;
          full_name: string;
          requested_role: "teacher" | "student";
          employee_id: string | null;
          student_id_number: string | null;
          department: string | null;
          phone: string | null;
          class_section: string | null;
          semester: string | null;
          status: "pending" | "approved" | "rejected";
          invite_id: string | null;
          rejection_reason: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email: string;
          full_name: string;
          requested_role: "teacher" | "student";
          employee_id?: string | null;
          student_id_number?: string | null;
          department?: string | null;
          phone?: string | null;
          class_section?: string | null;
          semester?: string | null;
          status?: "pending" | "approved" | "rejected";
          invite_id?: string | null;
          rejection_reason?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          email?: string;
          full_name?: string;
          requested_role?: "teacher" | "student";
          employee_id?: string | null;
          student_id_number?: string | null;
          department?: string | null;
          phone?: string | null;
          class_section?: string | null;
          semester?: string | null;
          status?: "pending" | "approved" | "rejected";
          invite_id?: string | null;
          rejection_reason?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      account_approvals: {
        Row: {
          id: string;
          request_id: string;
          reviewer_id: string | null;
          decision: "approved" | "rejected";
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          reviewer_id?: string | null;
          decision: "approved" | "rejected";
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          reviewer_id?: string | null;
          decision?: "approved" | "rejected";
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_user_role: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      get_teachers_for_student: {
        Args: Record<string, never>;
        Returns: Array<{
          subject_id: string;
          teacher_id: string;
          full_name: string;
          department: string | null;
        }>;
      };
      submit_qr_attendance: {
        Args: {
          p_token_hash: string;
          p_latitude: number;
          p_longitude: number;
          p_accuracy_meters: number;
        };
        Returns: Array<{
          record_id: string;
          session_id: string;
          class_name: string;
          subject_name: string;
          session_date: string;
          checked_in_at: string;
          status: string;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
