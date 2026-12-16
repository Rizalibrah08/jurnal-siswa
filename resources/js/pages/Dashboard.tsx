import { Link, router, usePage } from "@inertiajs/react";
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
import type { ReportProps, Shared } from "../types";

export default function Dashboard({ journals, student }: ReportProps) {
    const { auth, today, today_label } = usePage<Shared>().props;
    const daily = journals.filter((j) => j.date === today);
    const complete = daily.filter((j) => j.complete).length;
    const sent = daily.filter((j) => j.status !== "draft").length;
    const percentage = daily.length
        ? Math.round((complete / daily.length) * 100)
        : 0;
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
                />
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
                    <div className="alert amber">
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
                title="Ringkasan harian"
                description={
                    auth.role === "admin"
                        ? "Pantau kegiatan santri dan kelola pendampingan dari satu tempat."
                        : `Seluruh siswa dalam ${auth.role === "musyrif" ? "halaqoh" : "kelas"} binaan Anda.`
                }
            >
                <span className="date-chip">
                    <CalendarDays size={15} />
                    {today_label}
                </span>
            </PageHeading>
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
                        <span className="muted">{daily.length} siswa</span>
                    </div>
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
                            <strong>{daily.length - complete}</strong>
                        </p>
                    </div>
                </section>
                <div className="dashboard-side">
                    <section className="card">
                        <h2>Laporan terkirim</h2>
                        <div className="big-stat">
                            <strong>{sent}</strong>
                            <span>dari {daily.length} siswa</span>
                        </div>
                        <div className="progress-track">
                            <span
                                style={{
                                    width: `${daily.length ? (sent / daily.length) * 100 : 0}%`,
                                }}
                            />
                        </div>
                        <p className="muted text-sm mt-5">
                            {daily.length - sent} siswa belum mengirim
                        </p>
                    </section>
                    <section className="attention-card">
                        <span>Perlu perhatian</span>
                        <h2>{daily.length - complete} jurnal tidak lengkap</h2>
                        <p>Termasuk siswa yang belum mengisi jurnal.</p>
                    </section>
                    <Link className="button justify-between" href="/laporan">
                        Lihat laporan siswa
                        <ArrowRight size={18} />
                    </Link>
                    <p className="muted text-sm">
                        Ringkasan untuk hari ini. Jurnal terkunci pukul 23.59
                        WIB.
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
                                    <ArrowUpRight size={16} />
                                </Link>
                            ))}
                    </div>
                ) : (
                    <Empty title="Belum ada jurnal">
                        Tambahkan peserta pada periode untuk mulai mencatat
                        kegiatan.
                    </Empty>
                )}
            </section>
        </Layout>
    );
}
