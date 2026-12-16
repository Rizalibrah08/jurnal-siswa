import { Link, router } from "@inertiajs/react";
import {
    ArrowRight,
    CalendarDays,
    LockKeyhole,
    PencilLine,
} from "lucide-react";
import { Badge, Empty, Layout, PageHeading } from "../components/UI";
import type { ReportProps } from "../types";

export default function JournalList({
    journals,
    periods,
    filters,
    pagination,
}: ReportProps) {
    return (
        <Layout title="Jurnal harian">
            <PageHeading
                title="Jurnal harian"
                description="Pilih tanggal untuk mengisi kegiatan, foto murojaah, testimoni, dan saran."
            />
            <div className="alert green">
                <CalendarDays size={21} />
                <div>
                    <strong>Isi kegiatan Ananda setiap hari</strong>
                    <p>
                        Jawaban tersimpan otomatis. Lengkapi seluruh isian, lalu
                        kirim laporan sebelum pukul 23.59 WIB.
                    </p>
                </div>
            </div>
            <section className="card filter-card">
                <div className="filters">
                    <label>
                        <span>Periode pengisian</span>
                        <select
                            aria-label="Filter periode"
                            value={filters.period_id ?? ""}
                            onChange={(event) =>
                                router.get(
                                    "/jurnal",
                                    event.target.value
                                        ? { period_id: event.target.value }
                                        : {},
                                    { preserveState: true },
                                )
                            }
                        >
                            <option value="">Semua periode</option>
                            {periods.map((period) => (
                                <option key={period.id} value={period.id}>
                                    {period.name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
            </section>
            {journals.length ? (
                <div className="journal-register">
                    <div
                        className="journal-register-heading"
                        aria-hidden="true"
                    >
                        <span>Tanggal jurnal</span>
                        <span>Status laporan</span>
                        <span>Akses pengisian</span>
                        <span>Aksi</span>
                    </div>
                    <ul
                        className="journal-register-list"
                        aria-label="Daftar jurnal harian"
                    >
                        {journals.map((journal) => (
                            <li key={journal.id}>
                                <Link
                                    className={`journal-day ${journal.editable ? "" : "locked"}`}
                                    href={
                                        journal.editable
                                            ? `/jurnal/${journal.id}`
                                            : `/laporan/${journal.id}`
                                    }
                                >
                                    <div className="journal-register-date">
                                        <h2>{journal.date_label}</h2>
                                    </div>
                                    <div className="journal-register-status">
                                        <Badge
                                            tone={
                                                journal.complete
                                                    ? "green"
                                                    : "amber"
                                            }
                                        >
                                            {journal.complete
                                                ? "Isian lengkap"
                                                : "Belum lengkap"}
                                        </Badge>
                                        <span className="muted">
                                            {journal.label}
                                        </span>
                                    </div>
                                    <div className="journal-register-access">
                                        <span className="journal-register-access-label">
                                            {journal.editable ? (
                                                <PencilLine
                                                    size={16}
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <LockKeyhole
                                                    size={16}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {journal.editable
                                                ? "Bisa diisi"
                                                : "Terkunci"}
                                        </span>
                                        <span className="muted">
                                            {journal.editable
                                                ? "Batas: "
                                                : "Sejak: "}
                                            {journal.deadline}
                                        </span>
                                    </div>
                                    <span
                                        className={`button compact journal-register-action ${journal.editable ? "" : "secondary"}`}
                                    >
                                        {journal.editable
                                            ? journal.status === "correction"
                                                ? "Perbaiki isian"
                                                : "Isi jurnal"
                                            : "Lihat hasil"}
                                        <ArrowRight
                                            size={17}
                                            aria-hidden="true"
                                        />
                                    </span>
                                    {journal.status === "correction" && (
                                        <p className="error-text journal-register-note">
                                            {journal.correction_note}
                                        </p>
                                    )}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <section className="card">
                    <Empty title="Belum ada jurnal untuk diisi">
                        Jurnal tersedia setelah Ananda didaftarkan pada periode
                        kegiatan.
                    </Empty>
                </section>
            )}
            {pagination.total > 30 && (
                <div className="flex flex-wrap gap-2 mt-6">
                    {pagination.links.map((link, index) =>
                        link.url ? (
                            <Link
                                key={index}
                                href={link.url}
                                className={`button compact ${link.active ? "" : "secondary"}`}
                            >
                                {link.label.includes("laquo") ||
                                link.label.includes("Previous")
                                    ? "Sebelumnya"
                                    : link.label.includes("raquo") ||
                                        link.label.includes("Next")
                                      ? "Berikutnya"
                                      : link.label}
                            </Link>
                        ) : null,
                    )}
                </div>
            )}
            <p className="muted text-sm mt-6">
                Hasil pengisian, rekap periode, dan unduhan PDF tersedia di{" "}
                <Link href="/laporan" className="text-link">
                    halaman Laporan
                    <ArrowRight size={15} />
                </Link>
                .
            </p>
        </Layout>
    );
}
