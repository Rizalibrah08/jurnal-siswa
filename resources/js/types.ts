export type Role = "admin" | "wali" | "musyrif" | "wali_kelas";
export interface User {
    id: number;
    name: string;
    username: string;
    roles: Role[];
    must_change_password: boolean;
    active: boolean;
}
export interface Group {
    id: number;
    name: string;
    teacher_id?: number;
    musyrif_id?: number;
    second_musyrif_id?: number | null;
    teacher?: User;
    musyrif?: User;
    second_musyrif?: User | null;
}
export interface Student {
    gender?: "male" | "female" | null;
    id: number;
    nis: string;
    name: string;
    birth_date?: string;
    class_id: number;
    halaqah_id: number;
    active: boolean;
    school_class: Group;
    halaqah: Group;
}
export interface Activity {
    id: number;
    name: string;
    category: string;
    weekdays: number[];
    opens_at: string | null;
    follows_prayer?: string | null;
    available?: boolean;
}
export interface Enrollment {
    id: number;
    student_id: number;
    student: Student;
    joined_on: string;
    left_on: string | null;
}
export interface Period {
    id: number;
    name: string;
    start_date: string;
    end_date: string;
    retention_days: number;
    started: boolean;
    activities: Activity[];
    enrollments: Enrollment[];
}
export interface Journal {
    is_haid: boolean;
    missing_fields: Record<string, string>;
    id: number;
    date: string;
    date_label: string;
    deadline: string;
    student_id: number;
    period_id: number;
    student: Student;
    period: Period;
    placement: { school_class: Group; halaqah: Group };
    answers: Record<string, boolean>;
    activities: Activity[];
    testimony: string | null;
    suggestion: string | null;
    status: "draft" | "pending" | "reviewed" | "correction";
    submitted_at: string | null;
    auto_reviewed_at: string | null;
    label: string;
    version: number;
    editable: boolean;
    complete: boolean;
    needs_photo: boolean;
    has_photo: boolean;
    photo_evidence: boolean;
    photo_purged_at: string | null;
    correction_note: string | null;
    reopened_until: string | null;
}
export interface Notice {
    id: number;
    message: string;
    url: string;
}
export interface Shared {
    school: { logo_url: string | null };
    [key: string]: unknown;
    auth: { user: User | null; role: Role };
    flash: { success?: string; error?: string; temporary_password?: string };
    notices: Notice[];
    today: string;
    today_label: string;
}
export interface ReportProps {
    review_queue_count?: number | null;
    dashboard_summary?: {
        haid: number;
        range: "daily" | "weekly" | "monthly";
        anchor_date: string;
        start_date: string;
        end_date: string;
        date_label: string;
        total: number;
        complete: number;
        sent: number;
        students: number;
    } | null;
    teacher_summary?: {
        students: StudentReportSummary[];
        date_start: string | null;
        date_end: string | null;
    } | null;
    summary?: {
        total: number;
        complete: number;
        sent: number;
        reviewed: number;
        activities: {
            name: string;
            category: string;
            total: number;
            done: number;
            not_done: number;
            unanswered: number;
        }[];
    } | null;
    journals: Journal[];
    periods: Period[];
    student: Student | null;
    classes: Group[];
    halaqahs: Group[];
    filters: Record<string, string>;
    pagination: {
        total: number;
        from: number;
        to: number;
        links: { url: string | null; label: string; active: boolean }[];
    };
}
export interface StudentReportSummary {
    id: number;
    name: string;
    nis: string;
    class_names: string[];
    halaqah_names: string[];
    total: number;
    complete: number;
    sent: number;
    corrections: number;
    done: number;
    answered: number;
    required: number;
    attention: {
        total: number;
        unsent: number;
        corrections: number;
        first_date: string | null;
        journal_id: number | null;
    };
}
export const roleLabels: Record<Role, string> = {
    admin: "Admin sekolah",
    wali: "Wali santri",
    musyrif: "Musyrif",
    wali_kelas: "Wali kelas",
};
