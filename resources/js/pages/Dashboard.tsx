import { Link, router, usePage, usePoll } from "@inertiajs/react";
import { useEffect, useState } from "react";
import {
    ArrowRight,
    CalendarDays,
    Check,
    NotebookText,
    UsersRound,
    ShieldCheck,
    ArrowUpRight,
} from "lucide-react";
import { Badge, Layout, PageHeading, Empty } from "../components/UI";
import JournalGuide from "../components/JournalGuide";
import type { ReportProps, Shared } from "../types";

const summaryRanges = {
    daily: "Harian",
    weekly: "Mingguan",
    monthly: "Bulanan",
};
const summaryRefreshProps = [
    "dashboard_summary",
    "journals",
    "today",
    "today_label",
];

export default function Dashboard({
    journals,
    student,
    dashboard_summary,
}: ReportProps) {
    const { auth, today, today_label } = usePage<Shared>().props;
    const daily = journals.filter((j) => j.date === today);
    const range = dashboard_summary?.range ?? "daily";
    const [selectedRange, setSelectedRange] = useState(range);
    useEffect(() => setSelectedRange(range), [range]);
    const anchorDate = dashboard_summary?.anchor_date ?? today;
    const [selectedDate, setSelectedDate] = useState(anchorDate);
    useEffect(() => setSelectedDate(anchorDate), [anchorDate]);
    const canRefreshSummary =
        auth.role !== "wali" &&
        selectedRange === range &&
        selectedDate === anchorDate;
    usePoll(
        5000,
        () => ({
            only: summaryRefreshProps,
            onBefore: () => canRefreshSummary,
        }),
        { autoStart: auth.role !== "wali" },
    );
    useEffect(() => {
        if (auth.role === "wali") return;
        function refreshOnFocus() {
            if (document.visibilityState === "visible" && canRefreshSummary) {
                router.reload({ only: summaryRefreshProps });
            }
        }
        window.addEventListener("focus", refreshOnFocus);
        document.addEventListener("visibilitychange", refreshOnFocus);
        return () => {
            window.removeEventListener("focus", refreshOnFocus);
            document.removeEventListener("visibilitychange", refreshOnFocus);
        };
    }, [auth.role, canRefreshSummary]);
    function showSummary(nextRange = selectedRange, date = selectedDate) {
        if (!date || date > today) return;
        setSelectedRange(nextRange);
        router.get(
            "/beranda",
            { range: nextRange, date },
            { preserveState: true, preserveScroll: true },
        );
    }
    const total = dashboard_summary?.total ?? daily.length;
    const complete =
        dashboard_summary?.complete ?? daily.filter((j) => j.complete).length;
    const sent =
        dashboard_summary?.sent ??
        daily.filter((j) => j.status !== "draft").length;
    const students = dashboard_summary?.students ?? daily.length;
    const unit = range === "daily" ? "siswa" : "jurnal";
    const percentage = total ? Math.round((complete / total) * 100) : 0;
    const current = daily.find((j) => j.student_id === student?.id);
    const recent = journals.filter(
        (j) => j.date < today && !j.complete && j.student_id === student?.id,
    )[0];
    if (auth.role === "wali")
        return (
            <Layout title="Beranda">
                <PageHeading
                    title="Assalamu’alaikum, Ayah/Bunda"
                    description="Pantau dan isi kegiatan Ananda setiap hari."
                >
                    {student && current?.editable && (
                        <JournalGuide
                            key={student.id}
                            studentId={student.id}
                            autoShow={true}
                            page="dashboard"
                            journalId={current.id}
                        />
                    )}
                </PageHeading>
                {student && (
                    <section className="student-card">
                        <div className="avatar">
                            {student.name
                                .split(" ")
                                .slice(0, 2)
                                .map((s) => s[0])
                                .join("")}
                        </div>
                        <div>
                            <h2>{student.name}</h2>
                            <p>
                                {student.school_class.name} <span>·</span>{" "}
                                Halaqoh {student.halaqah.name}
                            </p>
                        </div>
                        <Badge>Santri aktif</Badge>
                    </section>
                )}
                <section className="daily-hero">
                    <div>
                        <div className="flex items-center gap-2">
                            <CalendarDays size={17} />
                            <span>JURNAL DI RUMAH</span>
                        </div>
                        <h2>{today_label}</h2>
                        <p>
                            Jurnal hari ini:{" "}
                            {current?.complete ? "Lengkap" : "Tidak lengkap"}
                        </p>
                        {current?.is_haid && <Badge tone="amber">Haid</Badge>}
                        <small>
                            {current
                                ? `Batas pengisian: ${current.deadline}`
                                : "Belum ada periode aktif untuk Ananda."}
                        </small>
                    </div>
                    <div className="hero-book" aria-hidden="true">
                        <NotebookText size={108} strokeWidth={0.85} />
                    </div>
                </section>
                <div className="action-grid">
                    <Link
                        data-guide="today"
                        className="button justify-between"
                        href={current ? `/jurnal/${current.id}` : "/jurnal"}
                    >
                        Isi hari ini
                        <ArrowRight size={20} />
                    </Link>
                    <Link
                        className="button secondary justify-between"
                        href="/jurnal"
                    >
                        Lihat daftar jurnal harian
                        <NotebookText size={20} />
                    </Link>
                </div>
                {recent && (
                    <div className="alert amber journal-reminder">
                        <div>
                            <strong>Jurnal sebelumnya belum lengkap</strong>
                            <p>
                                {recent.date_label} ·{" "}
                                {recent.editable
                                    ? "Admin telah membuka kembali jurnal ini."
                                    : "Batas sudah lewat. Hubungi admin jika perlu melengkapi."}
                            </p>
                        </div>
                        <Link
                            href={`/jurnal/${recent.id}`}
                            className="text-link"
                        >
                            Lihat jurnal
                            <ArrowUpRight size={17} />
                        </Link>
                    </div>
                )}
                <section className="card">
                    <div className="section-heading">
                        <h2>Langkah kecil hari ini</h2>
                        <span className="muted text-sm">
                            Diisi bersama Ayah/Bunda
                        </span>
                    </div>
                    <div className="habit-grid">
                        {[
                            [
                                "01",
                                "Jaga ibadah",
                                "Catat shalat dan ibadah sunnah Ananda.",
                            ],
                            [
                                "02",
                                "Ulangi hafalan",
                                "Dampingi murojaah dan unggah satu foto.",
                            ],
                            [
                                "03",
                                "Berbagi cerita",
                                "Lengkapi testimoni dan saran hari ini.",
                            ],
                        ].map(([n, t, d]) => (
                            <div key={n}>
                                <span className="step-number">{n}</span>
                                <h3>{t}</h3>
                                <p>{d}</p>
                            </div>
                        ))}
                    </div>
                </section>
                <Link className="text-link mt-6" href="/laporan">
                    Lihat laporan harian
                    <ArrowRight size={18} />
                </Link>
            </Layout>
        );
    return (
        <Layout title="Dashboard">
            <PageHeading
                title={`Ringkasan ${summaryRanges[range].toLowerCase()}`}
                description={
                    auth.role === "admin"
                        ? "Pantau kegiatan santri dan kelola pendampingan dari satu tempat."
                        : `Seluruh siswa dalam ${auth.role === "musyrif" ? "halaqoh" : "kelas"} binaan Anda.`
                }
            >
                <span className="date-chip">
                    <CalendarDays size={15} />
                    {dashboard_summary?.date_label ?? today_label}
                </span>
            </PageHeading>
            <div
                className="period-tabs"
                role="group"
                aria-label="Rentang ringkasan"
            >
                {Object.entries(summaryRanges).map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={selectedRange === value}
                        className={selectedRange === value ? "active" : ""}
                        disabled={!selectedDate || selectedDate > today}
                        onClick={() => showSummary(value as typeof range)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <section className="card filter-card">
                <form
                    className="flex flex-wrap items-end gap-3"
                    aria-label="Filter tanggal ringkasan"
                    onSubmit={(event) => {
                        event.preventDefault();
                        showSummary();
                    }}
                >
                    <label className="grow min-w-0 sm:max-w-xs">
                        <span className="block text-sm mb-2">
                            Tanggal acuan
                        </span>
                        <input
                            type="date"
                            required
                            max={today}
                            value={selectedDate}
                            onChange={(event) =>
                                setSelectedDate(event.target.value)
                            }
                        />
                    </label>
                    <button type="submit" className="button">
                        Tampilkan
                    </button>
                    <button
                        type="button"
                        className="button secondary"
                        onClick={() => {
                            setSelectedDate(today);
                            showSummary(selectedRange, today);
                        }}
                    >
                        Hari ini
                    </button>
                </form>
                <p className="muted text-sm mt-3">
                    Pilih tanggal dalam minggu atau bulan yang ingin dilihat.
                    Rentang berjalan dihitung sampai hari ini. Ringkasan
                    diperbarui otomatis setelah filter diterapkan.
                </p>
            </section>
            {auth.role === "admin" && (
                <div className="admin-shortcuts">
                    {[
                        [
                            "Data murid",
                            "Kelola identitas dan penempatan",
                            "/admin/murid",
                            UsersRound,
                        ],
                        [
                            "Petugas",
                            "Kelola musyrif dan wali kelas",
                            "/admin/petugas",
                            ShieldCheck,
                        ],
                        [
                            "Periode kegiatan",
                            "Atur peserta dan agenda jurnal",
                            "/admin/periode",
                            CalendarDays,
                        ],
                    ].map(([t, d, h, Icon]) => {
                        const I = Icon as typeof UsersRound;
                        return (
                            <Link
                                key={String(h)}
                                className="card shortcut-card"
                                href={String(h)}
                            >
                                <span className="shortcut-icon">
                                    <I size={23} />
                                </span>
                                <h3>{String(t)}</h3>
                                <p>{String(d)}</p>
                                <ArrowUpRight
                                    className="shortcut-arrow"
                                    size={19}
                                />
                            </Link>
                        );
                    })}
                </div>
            )}
            <div className="dashboard-grid">
                <section className="card chart-card">
                    <div className="section-heading">
                        <h2>Kelengkapan jurnal</h2>
                        <span className="muted text-right">
                            {range === "daily"
                                ? `${students} siswa`
                                : `${total} jurnal · ${students} siswa`}
                        </span>
                    </div>
                    {total === 0 && (
                        <p className="muted text-sm">
                            Belum ada jurnal pada rentang tanggal ini.
                        </p>
                    )}
                    <div
                        className="donut"
                        style={{
                            background: `conic-gradient(var(--green) 0% ${percentage}%, var(--amber) ${percentage}% 100%)`,
                        }}
                        role="img"
                        aria-label={`${percentage}% jurnal lengkap`}
                    >
                        <div>
                            <strong>{percentage}%</strong>
                            <span>jurnal lengkap</span>
                        </div>
                    </div>
                    <div className="chart-legend">
                        <p>
                            <span>
                                <i className="dot green-dot" />
                                Lengkap
                            </span>
                            <strong>{complete}</strong>
                        </p>
                        <p>
                            <span>
                                <i className="dot amber-dot" />
                                Tidak lengkap
                            </span>
                            <strong>{total - complete}</strong>
                        </p>
                    </div>
                </section>
                <div className="dashboard-side">
                    <section className="card">
                        <h2>Status Haid</h2>
                        <div className="big-stat">
                            <strong>{dashboard_summary?.haid ?? 0}</strong>
                            <span>
                                {range === "daily" ? "santri" : "jurnal harian"}
                            </span>
                        </div>
                        <p className="muted text-sm">
                            Sesuai rentang tanggal terpilih.
                        </p>
                    </section>
                    <section className="card">
                        <h2>Laporan terkirim</h2>
                        <div className="big-stat">
                            <strong>{sent}</strong>
                            <span>
                                dari {total} {unit}
                            </span>
                        </div>
                        <div className="progress-track">
                            <span
                                style={{
                                    width: `${total ? (sent / total) * 100 : 0}%`,
                                }}
                            />
                        </div>
                        <p className="muted text-sm mt-5">
                            {total - sent}{" "}
                            {range === "daily"
                                ? "siswa belum mengirim"
                                : "jurnal belum dikirim"}
                        </p>
                    </section>
                    <section className="attention-card">
                        <span>Perlu perhatian</span>
                        <h2>{total - complete} jurnal tidak lengkap</h2>
                        <p>Termasuk siswa yang belum mengisi jurnal.</p>
                    </section>
                    <Link className="button justify-between" href="/laporan">
                        Lihat laporan siswa
                        <ArrowRight size={18} />
                    </Link>
                    <p className="muted text-sm">
                        Ringkasan sesuai rentang tanggal terpilih.{" "}
                        {range !== "daily" &&
                            "Setiap jurnal harian dihitung satu kali. "}
                        Jurnal terkunci setiap hari pukul 23.59 WIB.
                    </p>
                </div>
            </div>
            <section className="card mt-7">
                <div className="section-heading">
                    <h2>Aktivitas terbaru</h2>
                    <Link href="/laporan" className="text-link text-sm">
                        Lihat semua
                        <ArrowRight size={15} />
                    </Link>
                </div>
                {journals.length ? (
                    <div className="recent-list">
                        {[...journals]
                            .sort((a, b) => b.id - a.id)
                            .slice(0, 5)
                            .map((j) => (
                                <Link href={`/laporan/${j.id}`} key={j.id}>
                                    <div className="avatar small">
                                        {j.student.name
                                            .split(" ")
                                            .slice(0, 2)
                                            .map((s) => s[0])
                                            .join("")}
                                    </div>
                                    <div className="grow">
                                        <strong>{j.student.name}</strong>
                                        <small>
                                            {j.date_label} ·{" "}
                                            {j.placement.halaqah.name}
                                        </small>
                                    </div>
                                    <Badge
                                        tone={j.complete ? "green" : "amber"}
                                    >
                                        {j.label}
                                    </Badge>
                                    {j.is_haid && (
                                        <Badge tone="amber">Haid</Badge>
                                    )}
                                    <ArrowUpRight size={16} />
                                </Link>
                            ))}
                    </div>
                ) : (
                    <Empty title="Belum ada jurnal">
                        Tidak ada jurnal pada rentang tanggal yang dipilih.
                    </Empty>
                )}
            </section>
        </Layout>
    );
}
