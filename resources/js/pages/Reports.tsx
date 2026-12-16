import { useState } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
    ArrowRight,
    FileSpreadsheet,
    FileText,
    FolderArchive,
} from "lucide-react";
import { Badge, Empty, Layout, PageHeading } from "../components/UI";
import type { ReportProps, Shared } from "../types";

export default function Reports({
    journals,
    periods,
    classes,
    halaqahs,
    filters,
    pagination,
    summary,
}: ReportProps) {
    const { auth } = usePage<Shared>().props;
    const wali = auth.role === "wali";
    const path = "/laporan";
    const [view, setView] = useState("daily");
    function filter(key: string, value: string) {
        const next = { ...filters, [key]: value };
        Object.keys(next).forEach((key) => {
            if (!next[key]) delete next[key];
        });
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
                    <label>
                        <span>Periode</span>
                        <select
                            aria-label="Filter periode"
                            value={filters.period_id ?? ""}
                            onChange={(e) =>
                                filter("period_id", e.target.value)
                            }
                        >
                            <option value="">Semua periode</option>
                            {periods.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </label>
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
                <button
                    role="tab"
                    aria-selected={view === "daily"}
                    className={view === "daily" ? "active" : ""}
                    onClick={() => setView("daily")}
                >
                    Hasil harian
                </button>
                <button
                    role="tab"
                    aria-selected={view === "recap"}
                    className={view === "recap" ? "active" : ""}
                    onClick={() => setView("recap")}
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
                        <h2>Hasil pengisian harian</h2>
                        <span className="muted text-sm">
                            {pagination.total} laporan
                        </span>
                    </div>
                    {!journals.length ? (
                        <section className="card">
                            <Empty title="Belum ada laporan">
                                Tidak ada hasil pengisian sesuai filter.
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
                                            <h2>{journal.date_label}</h2>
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
                        <section className="card table-card">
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
                                                        {journal.student.name}
                                                    </strong>
                                                    <small>
                                                        {journal.student.nis}
                                                    </small>
                                                </td>
                                                <td>{journal.date_label}</td>
                                                <td>
                                                    {
                                                        journal.placement
                                                            .school_class.name
                                                    }
                                                    <small>
                                                        {
                                                            journal.placement
                                                                .halaqah.name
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
                                                    >
                                                        Lihat hasil
                                                        <ArrowRight size={16} />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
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
                </>
            )}
        </Layout>
    );
}
