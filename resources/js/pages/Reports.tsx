import { useState } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
    ArrowRight,
    FileSpreadsheet,
    FileText,
    FolderArchive,
} from "lucide-react";
import { Badge, Empty, Layout, PageHeading } from "../components/UI";
import JournalProgress from "../components/JournalProgress";
import ReviewQueueCards, {
    submissionLabel,
} from "../components/ReviewQueueCards";
import type { ReportProps, Shared } from "../types";

export default function Reports({
    journals,
    classes,
    halaqahs,
    filters,
    pagination,
    summary,
    review_queue_count,
}: ReportProps) {
    const { auth } = usePage<Shared>().props;
    const wali = auth.role === "wali";
    const canReview = ["admin", "musyrif", "wali_kelas"].includes(auth.role);
    const queueActive = canReview && filters.queue === "review";
    const path = "/laporan";
    const [view, setView] = useState("daily");
    function filter(key: string, value: string) {
        const next = { ...filters, [key]: value };
        if (key === "status") delete next.queue;
        Object.keys(next).forEach((key) => {
            if (!next[key]) delete next[key];
        });
        router.get(path, next, { preserveState: true, preserveScroll: true });
    }
    function showView(nextView: "daily" | "recap" | "queue") {
        setView(nextView === "recap" ? "recap" : "daily");
        const next = { ...filters };
        if (nextView === "queue") {
            next.queue = "review";
            next.status = "pending";
        } else if (queueActive) {
            delete next.queue;
            delete next.status;
        } else {
            return;
        }
        router.get(path, next, { preserveState: true, preserveScroll: true });
    }
    const query = new URLSearchParams(filters).toString();
    return (
        <Layout title="Laporan">
            <PageHeading
                title={wali ? "Laporan Ananda" : "Laporan siswa"}
                description="Lihat hasil pengisian, status tinjauan, dan rekap kegiatan sesuai periode."
            >
                <div className="flex flex-wrap gap-2">
                    <a
                        className="button secondary compact"
                        href={`/ekspor/pdf?${query}`}
                    >
                        <FileText size={17} />
                        Unduh PDF
                    </a>
                    {!wali && (
                        <a
                            className="button secondary compact"
                            href={`/ekspor/xlsx?${query}`}
                        >
                            <FileSpreadsheet size={17} />
                            Excel
                        </a>
                    )}
                    {auth.role === "admin" && (
                        <a
                            className="button secondary compact"
                            href={`/ekspor/zip?${query}`}
                        >
                            <FolderArchive size={17} />
                            ZIP foto
                        </a>
                    )}
                </div>
            </PageHeading>
            <section className="card filter-card">
                <div className="filters">
                    {!wali && (
                        <>
                            <label>
                                <span>Kelas</span>
                                <select
                                    aria-label="Filter kelas"
                                    value={filters.class_id ?? ""}
                                    onChange={(e) =>
                                        filter("class_id", e.target.value)
                                    }
                                >
                                    <option value="">Semua kelas</option>
                                    {classes.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                <span>Halaqoh</span>
                                <select
                                    aria-label="Filter halaqoh"
                                    value={filters.halaqah_id ?? ""}
                                    onChange={(e) =>
                                        filter("halaqah_id", e.target.value)
                                    }
                                >
                                    <option value="">Semua halaqoh</option>
                                    {halaqahs.map((h) => (
                                        <option key={h.id} value={h.id}>
                                            {h.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </>
                    )}
                    <label>
                        <span>Tanggal</span>
                        <input
                            aria-label="Filter tanggal"
                            type="date"
                            value={filters.date ?? ""}
                            onChange={(e) => filter("date", e.target.value)}
                        />
                    </label>
                    <label>
                        <span>Status</span>
                        <select
                            aria-label="Filter status"
                            value={filters.status ?? ""}
                            onChange={(e) => filter("status", e.target.value)}
                        >
                            <option value="">Semua status</option>
                            <option value="draft">Belum dikirim</option>
                            <option value="pending">Menunggu tinjauan</option>
                            <option value="reviewed">Sudah ditinjau</option>
                            <option value="correction">Perlu koreksi</option>
                        </select>
                    </label>
                </div>
                {Object.values(filters).some(Boolean) && (
                    <button
                        className="text-link text-sm mt-3"
                        onClick={() => router.get(path)}
                    >
                        Hapus filter
                    </button>
                )}
            </section>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                    ["Laporan harian", summary?.total ?? 0],
                    ["Isian lengkap", summary?.complete ?? 0],
                    ["Sudah dikirim", summary?.sent ?? 0],
                    ["Sudah ditinjau", summary?.reviewed ?? 0],
                ].map(([label, value]) => (
                    <section className="card" key={label}>
                        <p className="muted text-sm">{label}</p>
                        <strong className="block text-3xl text-green-700 mt-2">
                            {value}
                        </strong>
                    </section>
                ))}
            </div>
            <div
                className="period-tabs"
                role="tablist"
                aria-label="Tampilan laporan"
            >
                {canReview && (
                    <button
                        role="tab"
                        aria-selected={queueActive && view === "daily"}
                        className={
                            queueActive && view === "daily" ? "active" : ""
                        }
                        onClick={() => showView("queue")}
                    >
                        Perlu ditinjau ({review_queue_count ?? 0})
                    </button>
                )}
                <button
                    role="tab"
                    aria-selected={view === "daily" && !queueActive}
                    className={view === "daily" && !queueActive ? "active" : ""}
                    onClick={() => showView("daily")}
                >
                    Hasil harian
                </button>
                <button
                    role="tab"
                    aria-selected={view === "recap"}
                    className={view === "recap" ? "active" : ""}
                    onClick={() => showView("recap")}
                >
                    Rekap periode
                </button>
            </div>
            {view === "recap" ? (
                <section className="card table-card">
                    <div className="table-toolbar">
                        <div>
                            <h2>Rekap kegiatan</h2>
                            <p className="muted text-sm mt-1">
                                Seluruh tanggal dan santri sesuai filter,
                                termasuk data pada halaman lainnya.
                            </p>
                        </div>
                    </div>
                    {summary?.activities.length ? (
                        <div className="table-scroll">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Kegiatan</th>
                                        <th>Kelompok</th>
                                        <th>Terlaksana</th>
                                        <th>Belum terlaksana</th>
                                        <th>Belum diisi</th>
                                        <th>Total isian</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {summary.activities.map((activity) => (
                                        <tr
                                            key={`${activity.category}-${activity.name}`}
                                        >
                                            <td>
                                                <strong>{activity.name}</strong>
                                            </td>
                                            <td>{activity.category}</td>
                                            <td>{activity.done}</td>
                                            <td>{activity.not_done}</td>
                                            <td>{activity.unanswered}</td>
                                            <td>{activity.total}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <Empty title="Belum ada rekap">
                            Pilih periode yang sudah memiliki jurnal.
                        </Empty>
                    )}
                </section>
            ) : (
                <>
                    <div className="section-heading mb-4">
                        <h2>
                            {queueActive
                                ? "Antrean tinjauan"
                                : "Hasil pengisian harian"}
                        </h2>
                        <span className="muted text-sm">
                            {pagination.total} laporan
                        </span>
                    </div>
                    {queueActive && (
                        <p className="muted text-sm mb-4">
                            Laporan terkirim yang belum ditinjau, dari
                            pengiriman terlama. Pilih Tinjau untuk memeriksa
                            laporan.
                        </p>
                    )}
                    {!journals.length ? (
                        <section className="card">
                            <Empty
                                title={
                                    queueActive
                                        ? "Tidak ada laporan perlu ditinjau"
                                        : "Belum ada laporan"
                                }
                            >
                                {queueActive
                                    ? "Tidak ada laporan menunggu tinjauan sesuai filter yang dipilih."
                                    : "Tidak ada hasil pengisian sesuai filter."}
                            </Empty>
                        </section>
                    ) : wali ? (
                        <div className="journal-register report-register">
                            <div
                                className="journal-register-heading"
                                aria-hidden="true"
                            >
                                <span>Tanggal laporan</span>
                                <span>Kelengkapan isian</span>
                                <span>Status laporan</span>
                                <span>Aksi</span>
                            </div>
                            <ul
                                className="journal-register-list"
                                aria-label="Daftar laporan harian"
                            >
                                {journals.map((journal) => (
                                    <li key={journal.id}>
                                        <Link
                                            className="report-day"
                                            href={`/laporan/${journal.id}`}
                                        >
                                            <div className="report-register-date">
                                                <h2>{journal.date_label}</h2>
                                                <JournalProgress
                                                    journal={journal}
                                                />
                                            </div>
                                            <div className="report-register-field">
                                                <span className="report-register-field-label">
                                                    Kelengkapan isian
                                                </span>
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
                                            </div>
                                            <div className="report-register-field">
                                                <span className="report-register-field-label">
                                                    Status laporan
                                                </span>
                                                <Badge
                                                    tone={
                                                        journal.status ===
                                                        "draft"
                                                            ? "gray"
                                                            : journal.status ===
                                                                "correction"
                                                              ? "amber"
                                                              : "green"
                                                    }
                                                >
                                                    {journal.label}
                                                </Badge>
                                            </div>
                                            <span className="button secondary compact report-register-action">
                                                Lihat hasil
                                                <ArrowRight
                                                    size={17}
                                                    aria-hidden="true"
                                                />
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <>
                            {queueActive && (
                                <ReviewQueueCards journals={journals} />
                            )}
                            <section
                                className={
                                    queueActive
                                        ? "card table-card hidden md:block"
                                        : "card table-card"
                                }
                            >
                                <div className="table-scroll">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Santri</th>
                                                <th>Tanggal kegiatan</th>
                                                <th>Kelas / Halaqoh</th>
                                                <th>Kelengkapan</th>
                                                <th>Status laporan</th>
                                                <th />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {journals.map((journal) => (
                                                <tr key={journal.id}>
                                                    <td>
                                                        <strong>
                                                            {
                                                                journal.student
                                                                    .name
                                                            }
                                                        </strong>
                                                        <small>
                                                            {
                                                                journal.student
                                                                    .nis
                                                            }
                                                        </small>
                                                    </td>
                                                    <td>
                                                        {journal.date_label}
                                                        {queueActive && (
                                                            <small>
                                                                Dikirim:{" "}
                                                                {submissionLabel(
                                                                    journal,
                                                                )}
                                                            </small>
                                                        )}
                                                        <JournalProgress
                                                            journal={journal}
                                                        />
                                                    </td>
                                                    <td>
                                                        {
                                                            journal.placement
                                                                .school_class
                                                                .name
                                                        }
                                                        <small>
                                                            {
                                                                journal
                                                                    .placement
                                                                    .halaqah
                                                                    .name
                                                            }
                                                        </small>
                                                    </td>
                                                    <td>
                                                        <Badge
                                                            tone={
                                                                journal.complete
                                                                    ? "green"
                                                                    : "amber"
                                                            }
                                                        >
                                                            {journal.complete
                                                                ? "Lengkap"
                                                                : "Tidak lengkap"}
                                                        </Badge>
                                                    </td>
                                                    <td>
                                                        <Badge
                                                            tone={
                                                                journal.status ===
                                                                "draft"
                                                                    ? "gray"
                                                                    : journal.status ===
                                                                        "correction"
                                                                      ? "amber"
                                                                      : "green"
                                                            }
                                                        >
                                                            {journal.label}
                                                        </Badge>
                                                    </td>
                                                    <td>
                                                        <Link
                                                            href={`/laporan/${journal.id}`}
                                                            className="text-link"
                                                            aria-label={
                                                                queueActive
                                                                    ? `Tinjau laporan ${journal.student.name} tanggal ${journal.date}`
                                                                    : undefined
                                                            }
                                                        >
                                                            {queueActive
                                                                ? "Tinjau"
                                                                : "Lihat hasil"}
                                                            <ArrowRight
                                                                size={16}
                                                            />
                                                        </Link>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </>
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
                </>
            )}
        </Layout>
    );
}
