import {
    Children,
    cloneElement,
    isValidElement,
    useState,
    type ReactNode,
    type FormEvent,
} from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import {
    House,
    NotebookText,
    ChartNoAxesColumnIncreasing,
    UserRound,
    LogOut,
    UsersRound,
    CalendarDays,
    ShieldCheck,
    Bell,
    X,
    Menu,
    ArrowUpRight,
    Check,
    ChevronRight,
    BookOpen,
} from "lucide-react";
import { roleLabels, type Shared } from "../types";
import SchoolLogo from "./SchoolLogo";

export function Badge({
    children,
    tone = "green",
}: {
    children: ReactNode;
    tone?: "green" | "amber" | "gray" | "red";
}) {
    return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Empty({
    title = "Belum ada data",
    children,
}: {
    title?: string;
    children?: ReactNode;
}) {
    return (
        <div className="empty">
            <BookOpen size={32} strokeWidth={1.4} />
            <h3>{title}</h3>
            <p>{children ?? "Data akan tampil di sini setelah tersedia."}</p>
        </div>
    );
}
function labelControls(children: ReactNode, label: string): ReactNode {
    return Children.map(children, (child) => {
        if (
            !isValidElement<{ children?: ReactNode; "aria-label"?: string }>(
                child,
            )
        )
            return child;
        if (["input", "select", "textarea"].includes(String(child.type)))
            return cloneElement(child, { "aria-label": label });
        return child.props.children
            ? cloneElement(
                  child,
                  {},
                  labelControls(child.props.children, label),
              )
            : child;
    });
}
export function Field({
    label,
    error,
    children,
    hint,
}: {
    label: string;
    error?: string;
    children: ReactNode;
    hint?: string;
}) {
    return (
        <label className="field">
            <span>{label}</span>
            {labelControls(children, label)}
            {hint && <small>{hint}</small>}
            {error && <small className="error-text">{error}</small>}
        </label>
    );
}
export function FormErrors({ errors }: { errors: Record<string, string> }) {
    return (
        Object.keys(errors).length > 0 && (
            <div role="alert" className="alert amber">
                {Object.values(errors).map((e, i) => (
                    <div key={i}>{e}</div>
                ))}
            </div>
        )
    );
}
export function PageHeading({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children?: ReactNode;
}) {
    return (
        <header className="page-heading">
            <div>
                <h1>{title}</h1>
                {description && <p>{description}</p>}
            </div>
            <div className="heading-actions">{children}</div>
        </header>
    );
}
export function Modal({
    title,
    onClose,
    children,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) {
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <section
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-6">
                    <h2>{title}</h2>
                    <button
                        aria-label="Tutup"
                        className="icon-button"
                        onClick={onClose}
                    >
                        <X size={20} />
                    </button>
                </div>
                {children}
            </section>
        </div>
    );
}
export function Submit({
    processing,
    children = "Simpan",
}: {
    processing: boolean;
    children?: ReactNode;
}) {
    return (
        <button disabled={processing} className="button" type="submit">
            {processing ? "Menyimpan…" : children}
            <Check size={17} />
        </button>
    );
}
export function prevent(e: FormEvent, action: () => void) {
    e.preventDefault();
    action();
}

export function Layout({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    const { auth, flash, notices } = usePage<Shared>().props;
    const [showNotices, setShowNotices] = useState(false);
    const [mobileMenu, setMobileMenu] = useState(false);
    const path = usePage().url.split("?")[0];
    const isActive = (href: string) =>
        path === href || path.startsWith(href + "/");
    const wali = auth.role === "wali";
    const links = wali
        ? [
              { href: "/beranda", label: "Beranda", icon: House },
              { href: "/jurnal", label: "Jurnal", icon: NotebookText },
              {
                  href: "/laporan",
                  label: "Laporan",
                  icon: ChartNoAxesColumnIncreasing,
              },
              { href: "/akun", label: "Akun", icon: UserRound },
          ]
        : [
              { href: "/beranda", label: "Dashboard", icon: House },
              ...(auth.role === "admin"
                  ? [
                        {
                            href: "/admin/murid",
                            label: "Data murid",
                            icon: UsersRound,
                        },
                        {
                            href: "/admin/petugas",
                            label: "Petugas",
                            icon: ShieldCheck,
                        },
                        {
                            href: "/admin/kelompok",
                            label: "Kelas & halaqoh",
                            icon: BookOpen,
                        },
                        {
                            href: "/admin/periode",
                            label: "Periode & kegiatan",
                            icon: CalendarDays,
                        },
                        {
                            href: "/admin/pengaturan",
                            label: "Pengaturan sekolah",
                            icon: ShieldCheck,
                        },
                    ]
                  : []),
              {
                  href: "/laporan",
                  label:
                      auth.role === "admin"
                          ? "Laporan & ekspor"
                          : "Laporan siswa",
                  icon: ChartNoAxesColumnIncreasing,
              },
              ...(auth.role === "admin"
                  ? [
                        {
                            href: "/admin/riwayat",
                            label: "Riwayat perubahan",
                            icon: NotebookText,
                        },
                    ]
                  : []),
          ];
    return (
        <div className={`app-shell ${wali ? "wali-shell" : ""}`}>
            <Head title={title} />
            <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
                <Link href="/beranda" className="brand">
                    <SchoolLogo />
                    <span>
                        <strong>Jurnal Santri</strong>
                        <small>MBS Kampung Sawah</small>
                    </span>
                </Link>
                <p className="nav-caption">
                    {wali
                        ? "PENDAMPING KEGIATAN ANANDA"
                        : `RUANG ${roleLabels[auth.role].toUpperCase()}`}
                </p>
                <nav>
                    {links.map(({ href, label, icon: Icon }) => (
                        <Link
                            key={href}
                            href={href}
                            onClick={() => setMobileMenu(false)}
                            className={`nav-link ${isActive(href) ? "active" : ""}`}
                        >
                            <Icon size={19} strokeWidth={1.7} />
                            {label}
                            <ChevronRight size={14} className="nav-arrow" />
                        </Link>
                    ))}
                </nav>
                <div className="sidebar-bottom">
                    <Link href="/akun" className="profile">
                        <span className="avatar small">
                            {auth.user?.name
                                .split(" ")
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((s) => s[0])
                                .join("")}
                        </span>
                        <span>
                            <strong>{auth.user?.name}</strong>
                            <small>{roleLabels[auth.role]}</small>
                        </span>
                    </Link>
                    <button
                        className="logout"
                        onClick={() => router.post("/keluar")}
                    >
                        <LogOut size={17} />
                        Keluar dari akun
                    </button>
                </div>
            </aside>
            {mobileMenu && (
                <button
                    className="sidebar-shade"
                    aria-label="Tutup menu"
                    onClick={() => setMobileMenu(false)}
                />
            )}
            <div className="main-shell">
                <div className="topbar">
                    <div className="flex items-center gap-3">
                        <button
                            aria-label="Buka menu"
                            className="icon-button mobile-menu"
                            onClick={() => setMobileMenu(true)}
                        >
                            <Menu size={22} />
                        </button>
                        <span className="topbar-label">MBS KAMPUNG SAWAH</span>
                    </div>
                    <div className="flex items-center gap-3">
                        {auth.user && auth.user.roles.length > 1 && (
                            <select
                                className="role-select"
                                aria-label="Pilih peran"
                                value={auth.role}
                                onChange={(e) =>
                                    router.post("/peran", {
                                        role: e.target.value,
                                    })
                                }
                            >
                                {auth.user.roles.map((r) => (
                                    <option key={r} value={r}>
                                        {roleLabels[r]}
                                    </option>
                                ))}
                            </select>
                        )}
                        <button
                            className="icon-button notification-button"
                            aria-label={`Pemberitahuan (${notices.length})`}
                            onClick={() => setShowNotices(!showNotices)}
                        >
                            <Bell size={20} />
                            {notices.length > 0 && (
                                <span className="notification-dot" />
                            )}
                        </button>
                        <span className="school-pill">
                            <span />
                            Tahun ajaran 2026/2027
                        </span>
                    </div>
                </div>
                {showNotices && (
                    <section className="notification-panel">
                        <div className="flex justify-between items-center">
                            <h3>Pemberitahuan</h3>
                            <button
                                className="icon-button"
                                aria-label="Tutup pemberitahuan"
                                onClick={() => setShowNotices(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>
                        {notices.length === 0 ? (
                            <p className="muted py-5">
                                Belum ada pemberitahuan baru.
                            </p>
                        ) : (
                            notices.map((n) => (
                                <div className="notice-item" key={n.id}>
                                    <Link
                                        href={n.url}
                                        onClick={() => setShowNotices(false)}
                                    >
                                        {n.message}
                                        <ArrowUpRight size={14} />
                                    </Link>
                                    <button
                                        className="text-link text-xs"
                                        onClick={() =>
                                            router.post(
                                                `/notifikasi/${n.id}/baca`,
                                                {},
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        Tandai dibaca
                                    </button>
                                </div>
                            ))
                        )}
                    </section>
                )}
                <main className="content">
                    {flash.success && (
                        <div role="status" className="alert green">
                            <Check size={18} />
                            {flash.success}
                        </div>
                    )}
                    {flash.error && (
                        <div role="alert" className="alert amber">
                            {flash.error}
                        </div>
                    )}
                    {flash.temporary_password && (
                        <div className="alert amber">
                            <strong>
                                Password sementara:{" "}
                                <code>{flash.temporary_password}</code>
                            </strong>
                            <p>
                                Catat dan serahkan kepada petugas. Password
                                hanya ditampilkan pada pemberitahuan ini.
                            </p>
                        </div>
                    )}
                    {children}
                </main>
                <footer className="page-footer">
                    Jurnal Santri <span>·</span> Mendampingi tumbuhnya kebiasaan
                    baik.
                </footer>
            </div>
            {wali && (
                <nav className="bottom-nav">
                    {links.map(({ href, label, icon: Icon }) => (
                        <Link
                            key={href}
                            href={href}
                            className={isActive(href) ? "active" : ""}
                        >
                            <Icon size={24} strokeWidth={1.7} />
                            <span>{label}</span>
                        </Link>
                    ))}
                </nav>
            )}
        </div>
    );
}
