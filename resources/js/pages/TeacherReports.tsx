import { useState } from "react";
import { Link, router } from "@inertiajs/react";
import {
    ArrowLeft,
    ArrowRight,
    CalendarDays,
    ChevronRight,
    Download,
    FileSpreadsheet,
    Search,
    UsersRound,
} from "lucide-react";
import { Badge, Empty, Layout, PageHeading } from "../components/UI";
import StudentAttentionList from "../components/StudentAttentionList";
import ReviewQueueCards from "../components/ReviewQueueCards";
import type { Journal, ReportProps, StudentReportSummary } from "../types";

const dateLabel = (date: string, full = false) =>
    new Date(`${date}T00:00:00+07:00`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: full ? "long" : "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
    });

export default function TeacherReports({
    journals,
    classes,
    filters,
    summary,
    teacher_summary,
    pagination,
    review_queue_count,
}: ReportProps) {
    const queueActive = filters.queue === "review";
    const students = teacher_summary?.students ?? [];
    const selected = filters.student_id
        ? students.find((student) => String(student.id) === filters.student_id)
        : null;
    const [search, setSearch] = useState("");
    const [attention, setAttention] = useState("all");
    const [view, setView] = useState("students");
    const attentionOptions = [
        {
            id: "all",
            name: "Semua siswa",
            matches: (_student: StudentReportSummary) => true,
        },
        {
            id: "unsent",
            name: "Ada laporan belum dikirim",
            matches: (student: StudentReportSummary) =>
                student.sent < student.total,
        },
        {
            id: "incomplete",
            name: "Isian belum lengkap",
            matches: (student: StudentReportSummary) =>
                student.complete < student.total,
        },
        {
            id: "correction",
            name: "Diminta koreksi",
            matches: (student: StudentReportSummary) => student.corrections > 0,
        },
    ];
    const visible = students.filter(
        (student) =>
            `${student.name} ${student.nis}`
                .toLocaleLowerCase("id-ID")
                .includes(search.toLocaleLowerCase("id-ID").trim()) &&
            (attentionOptions
                .find((option) => option.id === attention)
                ?.matches(student) ??
                true),
    );
    const query = new URLSearchParams(filters).toString();
    function filter(key: string, value: string) {
        const next = { ...filters, [key]: value };
        if (key === "status") delete next.queue;
        Object.keys(next).forEach((key) => {
            if (!next[key]) delete next[key];
        });
        router.get("/laporan", next, {
            preserveState: true,
            preserveScroll: true,
        });
    }
    function showView(nextView: "students" | "attention" | "recap" | "queue") {
        setView(nextView === "queue" ? "students" : nextView);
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
        router.get("/laporan", next, {
            preserveState: true,
            preserveScroll: true,
        });
    }
    function studentLink(id?: number) {
        const next = { ...filters };
        delete next.student_id;
        if (id) next.student_id = String(id);
        return `/laporan?${new URLSearchParams(next)}`;
    }
    const start = teacher_summary?.date_start;
    const end = teacher_summary?.date_end;
    return (
        <Layout title="Laporan siswa">
            {selected && (
                <Link href={studentLink()} className="text-link mb-5">
                    <ArrowLeft size={17} />
                    Kembali ke semua siswa
                </Link>
            )}
            <PageHeading
                title={selected ? `Laporan ${selected.name}` : "Laporan siswa"}
                description={
                    selected
                        ? "Lihat kegiatan dan laporan harian siswa ini sesuai filter yang dipilih."
                        : "Pantau pengisian jurnal dan kegiatan siswa di kelas binaan Anda."
                }
            >
                <a
                    className="button secondary compact"
                    href={`/ekspor/pdf?${query}`}
                >
                    <Download size={17} />
                    Unduh PDF
                </a>
                <a
                    className="button secondary compact"
                    href={`/ekspor/xlsx?${query}`}
                >
                    <FileSpreadsheet size={17} />
                    Excel
                </a>
            </PageHeading>

            <section
                className="teacher-report-scope"
                aria-label="Cakupan laporan"
            >
                <div className="teacher-report-context">
                    <UsersRound size={19} />
                    <strong>
                        {selected
                            ? selected.class_names.join(", ")
                            : classes.length === 1
                              ? classes[0].name
                              : `${classes.length} kelas binaan`}
                    </strong>
                    <span>
                        {selected
                            ? `NIS ${selected.nis}`
                            : `${students.length} siswa terpantau`}
                    </span>
                </div>
                <span className="teacher-report-date">
                    <CalendarDays size={17} />
                    {start && end
                        ? start === end
                            ? dateLabel(start, true)
                            : `${dateLabel(start)} – ${dateLabel(end)}`
                        : "Belum ada tanggal pelaporan"}
                </span>
            </section>

            <section className="card teacher-report-filters">
                <div className="filters">
                    {classes.length > 1 && (
                        <label>
                            <span>Kelas</span>
                            <select
                                aria-label="Filter kelas"
                                value={filters.class_id ?? ""}
                                onChange={(event) =>
                                    filter("class_id", event.target.value)
                                }
                            >
                                <option value="">Semua kelas binaan</option>
                                {classes.map((group) => (
                                    <option key={group.id} value={group.id}>
                                        {group.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <label>
                        <span>Tanggal kegiatan</span>
                        <input
                            type="date"
                            aria-label="Filter tanggal"
                            value={filters.date ?? ""}
                            onChange={(event) =>
                                filter("date", event.target.value)
                            }
                        />
                    </label>
                    <label>
                        <span>Status laporan</span>
                        <select
                            aria-label="Filter status"
                            value={filters.status ?? ""}
                            onChange={(event) =>
                                filter("status", event.target.value)
                            }
                        >
                            <option value="">Semua status</option>
                            <option value="draft">Belum dikirim wali</option>
                            <option value="pending">Menunggu tinjauan</option>
                            <option value="reviewed">Sudah ditinjau</option>
                            <option value="correction">Diminta koreksi</option>
                        </select>
                    </label>
                </div>
                <div className="teacher-filter-footnote">
                    <p>
                        Kosongkan tanggal untuk melihat seluruh hari dalam
                        periode.
                    </p>
                    {Object.keys(filters).some(
                        (key) => key !== "student_id",
                    ) && (
                        <button
                            className="text-link"
                            onClick={() =>
                                router.get(
                                    "/laporan",
                                    selected ? { student_id: selected.id } : {},
                                    { preserveState: true },
                                )
                            }
                        >
                            Hapus filter
                        </button>
                    )}
                </div>
            </section>

            <div className="teacher-report-metrics">
                <section>
                    <p>Jurnal yang dipantau</p>
                    <div>
                        <strong>{summary?.total ?? 0}</strong>
                        <span>jurnal harian</span>
                    </div>
                    <small>
                        {selected
                            ? "Untuk siswa ini"
                            : `Dari ${students.length} siswa`}
                        , sesuai filter di atas
                    </small>
                </section>
                <section>
                    <p>Laporan terkirim</p>
                    <div>
                        <strong>
                            {summary?.sent ?? 0}
                            <span> / {summary?.total ?? 0}</span>
                        </strong>
                        <span>jurnal</span>
                    </div>
                    <small>
                        {(summary?.total ?? 0) - (summary?.sent ?? 0)} jurnal
                        belum dikirim oleh wali
                    </small>
                </section>
                <section
                    className={
                        (summary?.total ?? 0) > (summary?.complete ?? 0)
                            ? "needs-attention"
                            : ""
                    }
                >
                    <p>Perlu dilengkapi</p>
                    <div>
                        <strong>
                            {(summary?.total ?? 0) - (summary?.complete ?? 0)}
                        </strong>
                        <span>jurnal harian</span>
                    </div>
                    <small>
                        Masih ada jawaban, foto wajib, atau catatan yang kurang
                    </small>
                </section>
            </div>

            <div
                className="period-tabs"
                role="tablist"
                aria-label="Tampilan laporan wali kelas"
            >
                <button
                    role="tab"
                    aria-selected={queueActive}
                    className={queueActive ? "active" : ""}
                    onClick={() => showView("queue")}
                >
                    Perlu ditinjau ({review_queue_count ?? 0})
                </button>
                <button
                    role="tab"
                    aria-selected={!queueActive && view === "attention"}
                    className={
                        !queueActive && view === "attention" ? "active" : ""
                    }
                    onClick={() => showView("attention")}
                >
                    Perlu perhatian (
                    {
                        students.filter(
                            (student) => student.attention.total > 0,
                        ).length
                    }
                    )
                </button>
                <button
                    role="tab"
                    aria-selected={!queueActive && view === "students"}
                    className={
                        !queueActive && view === "students" ? "active" : ""
                    }
                    onClick={() => showView("students")}
                >
                    {selected ? "Jurnal per tanggal" : "Ringkasan per siswa"}
                </button>
                <button
                    role="tab"
                    aria-selected={!queueActive && view === "recap"}
                    className={!queueActive && view === "recap" ? "active" : ""}
                    onClick={() => showView("recap")}
                >
                    {selected ? "Rekap kegiatan siswa" : "Rekap kegiatan kelas"}
                </button>
            </div>

            {queueActive ? (
                <section aria-label="Antrean tinjauan">
                    <div className="section-heading mb-4">
                        <h2>Antrean tinjauan</h2>
                        <span className="muted text-sm">
                            {pagination.total} laporan
                        </span>
                    </div>
                    <p className="muted text-sm mb-4">
                        Laporan terkirim yang belum ditinjau, dari pengiriman
                        terlama. Pilih Tinjau untuk memeriksa laporan.
                    </p>
                    {journals.length ? (
                        <ReviewQueueCards
                            journals={journals}
                            className="grid gap-4 md:grid-cols-2"
                        />
                    ) : (
                        <div className="card">
                            <Empty title="Tidak ada laporan perlu ditinjau">
                                Tidak ada laporan menunggu tinjauan sesuai
                                filter yang dipilih.
                            </Empty>
                        </div>
                    )}
                    {pagination.total > 30 && (
                        <nav
                            className="flex flex-wrap gap-2 mt-5"
                            aria-label="Halaman antrean tinjauan"
                        >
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
                        </nav>
                    )}
                </section>
            ) : view === "attention" ? (
                <StudentAttentionList students={students} />
            ) : view === "recap" ? (
                <TeacherRecap activities={summary?.activities ?? []} />
            ) : selected ? (
                <section
                    className="teacher-date-list"
                    aria-label="Jurnal per tanggal"
                >
                    <div className="section-heading">
                        <div>
                            <h2>Jurnal per tanggal</h2>
                            <p className="muted text-sm mt-1">
                                Buka satu tanggal untuk melihat jawaban lengkap,
                                foto, dan catatan wali.
                            </p>
                        </div>
                    </div>
                    {journals.map((journal) => (
                        <DailyResult key={journal.id} journal={journal} />
                    ))}
                    {pagination.total > 30 && (
                        <nav
                            className="flex flex-wrap gap-2 mt-5"
                            aria-label="Halaman jurnal siswa"
                        >
                            {pagination.links.map((link, index) =>
                                link.url ? (
                                    <Link
                                        className={`button compact ${link.active ? "" : "secondary"}`}
                                        key={index}
                                        href={link.url}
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
                        </nav>
                    )}
                </section>
            ) : (
                <section className="card table-card teacher-student-section">
                    <div className="teacher-student-toolbar">
                        <div>
                            <h2>Ringkasan per siswa</h2>
                            <p>
                                Satu siswa ditampilkan satu kali. Jumlah hari
                                mengikuti filter laporan.
                            </p>
                        </div>
                        <div className="search-input">
                            <Search size={18} />
                            <input
                                aria-label="Cari siswa"
                                placeholder="Cari nama atau NIS siswa"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                            />
                        </div>
                    </div>
                    <div
                        className="teacher-attention-tabs"
                        role="group"
                        aria-label="Saring siswa yang perlu perhatian"
                    >
                        {attentionOptions.map((option) => (
                            <button
                                key={option.id}
                                aria-pressed={attention === option.id}
                                className={
                                    attention === option.id ? "active" : ""
                                }
                                onClick={() => setAttention(option.id)}
                            >
                                {option.name}
                                <span>
                                    {students.filter(option.matches).length}
                                </span>
                            </button>
                        ))}
                    </div>
                    {!visible.length ? (
                        <Empty
                            title={
                                students.length
                                    ? "Tidak ada siswa yang cocok"
                                    : "Belum ada jurnal siswa"
                            }
                        >
                            {students.length
                                ? "Coba nama lain atau pilih Semua siswa."
                                : "Jurnal muncul setelah siswa mengikuti periode kegiatan."}
                        </Empty>
                    ) : (
                        <>
                            <div className="teacher-student-table">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Siswa</th>
                                            <th>Kelengkapan jurnal</th>
                                            <th>Pengiriman laporan</th>
                                            <th>Kegiatan terlaksana</th>
                                            <th />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visible.map((student) => (
                                            <tr
                                                key={student.id}
                                                data-testid="teacher-student-row"
                                            >
                                                <td>
                                                    <div className="teacher-student-identity">
                                                        <span className="avatar small">
                                                            {student.name
                                                                .split(" ")
                                                                .slice(0, 2)
                                                                .map(
                                                                    (name) =>
                                                                        name[0],
                                                                )
                                                                .join("")}
                                                        </span>
                                                        <div>
                                                            <strong>
                                                                {student.name}
                                                            </strong>
                                                            <small>
                                                                {student.class_names.join(
                                                                    ", ",
                                                                )}{" "}
                                                                ·{" "}
                                                                {student.halaqah_names.join(
                                                                    ", ",
                                                                )}
                                                            </small>
                                                            <small>
                                                                NIS{" "}
                                                                {student.nis}
                                                            </small>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <Completeness
                                                        student={student}
                                                    />
                                                </td>
                                                <td>
                                                    <strong>
                                                        {student.sent} dari{" "}
                                                        {student.total} laporan
                                                    </strong>
                                                    <small>
                                                        {student.sent <
                                                        student.total
                                                            ? `${student.total - student.sent} belum dikirim`
                                                            : "Semua sudah dikirim"}
                                                    </small>
                                                </td>
                                                <td>
                                                    <ActivityCount
                                                        student={student}
                                                    />
                                                </td>
                                                <td>
                                                    <Link
                                                        className="text-link"
                                                        href={studentLink(
                                                            student.id,
                                                        )}
                                                        aria-label={`Lihat rincian ${student.name}`}
                                                    >
                                                        Lihat rincian
                                                        <ChevronRight
                                                            size={17}
                                                        />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="teacher-student-cards">
                                {visible.map((student) => (
                                    <article
                                        key={student.id}
                                        className="teacher-student-mobile"
                                    >
                                        <div className="teacher-mobile-student-heading">
                                            <div>
                                                <h3>{student.name}</h3>
                                                <p>
                                                    {student.class_names.join(
                                                        ", ",
                                                    )}{" "}
                                                    ·{" "}
                                                    {student.halaqah_names.join(
                                                        ", ",
                                                    )}
                                                </p>
                                            </div>
                                            {student.corrections > 0 && (
                                                <Badge tone="amber">
                                                    Perlu koreksi
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="teacher-mobile-stats">
                                            <div>
                                                <span>Jurnal lengkap</span>
                                                <strong>
                                                    {student.complete} dari{" "}
                                                    {student.total} hari
                                                </strong>
                                            </div>
                                            <div>
                                                <span>Laporan terkirim</span>
                                                <strong>
                                                    {student.sent} dari{" "}
                                                    {student.total}
                                                </strong>
                                            </div>
                                        </div>
                                        <div className="teacher-mobile-activity">
                                            <span>Kegiatan terlaksana</span>
                                            <ActivityCount student={student} />
                                        </div>
                                        <Link
                                            className="text-link"
                                            href={studentLink(student.id)}
                                            aria-label={`Lihat rincian ${student.name}`}
                                        >
                                            Lihat rincian {student.total} jurnal
                                            <ArrowRight size={17} />
                                        </Link>
                                    </article>
                                ))}
                            </div>
                        </>
                    )}
                    <div className="teacher-list-footer">
                        <span>
                            Menampilkan {visible.length} dari {students.length}{" "}
                            siswa
                        </span>
                        <span className="teacher-footer-separator">•</span>
                        <span>
                            Data hanya dari kelas yang ditugaskan kepada Anda
                        </span>
                    </div>
                </section>
            )}
            <div className="teacher-report-guide">
                <strong>Cara membaca laporan</strong>
                <p>
                    <b>Lengkap</b> berarti seluruh jawaban, foto wajib,
                    testimoni, dan saran sudah terisi. <b>Terkirim</b> berarti
                    wali sudah mengirim laporan. Kegiatan yang dijawab “Belum
                    terlaksana” tetap dihitung sebagai jawaban yang terisi.
                </p>
            </div>
        </Layout>
    );
}

function Completeness({ student }: { student: StudentReportSummary }) {
    return (
        <div className="teacher-completeness">
            <strong>
                {student.complete} dari {student.total} hari lengkap
            </strong>
            <div
                className="progress-track"
                aria-label={`${student.complete} dari ${student.total} hari lengkap`}
            >
                <span
                    style={{
                        width: `${student.total ? (student.complete / student.total) * 100 : 0}%`,
                    }}
                />
            </div>
            <small>
                {student.complete < student.total
                    ? `${student.total - student.complete} hari perlu dilengkapi`
                    : "Seluruh isian sudah lengkap"}
            </small>
        </div>
    );
}
function ActivityCount({ student }: { student: StudentReportSummary }) {
    return (
        <div className="teacher-activity-count">
            <strong>
                {student.answered
                    ? `${student.done} dari ${student.required}`
                    : "Belum ada jawaban"}
            </strong>
            <small>
                {student.answered
                    ? `${student.required - student.answered} kegiatan belum dijawab`
                    : `${student.required} kegiatan belum dijawab`}
            </small>
        </div>
    );
}
function DailyResult({ journal }: { journal: Journal }) {
    const required = journal.activities.filter(
        (activity) => !(journal.is_haid && activity.category === "Shalat"),
    );
    const answered = required.filter(
        (activity) => typeof journal.answers?.[activity.id] === "boolean",
    ).length;
    return (
        <article className="card teacher-daily-result">
            <div className="teacher-daily-heading">
                <div>
                    <h3>{journal.date_label}</h3>
                    <p>
                        {answered} dari {required.length} kegiatan dijawab
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Badge tone={journal.complete ? "green" : "amber"}>
                        {journal.complete ? "Isian lengkap" : "Belum lengkap"}
                    </Badge>
                    <Badge
                        tone={
                            journal.status === "draft"
                                ? "gray"
                                : journal.status === "correction"
                                  ? "amber"
                                  : "green"
                        }
                    >
                        {journal.label}
                    </Badge>
                </div>
            </div>
            <div className="teacher-daily-categories">
                {[
                    ...new Set(
                        journal.activities.map((activity) => activity.category),
                    ),
                ].map((category) => {
                    const exempt = journal.is_haid && category === "Shalat";
                    const activities = journal.activities.filter(
                        (activity) => activity.category === category,
                    );
                    const filled = activities.filter((activity) =>
                        Object.hasOwn(journal.answers ?? {}, activity.id),
                    ).length;
                    const done = activities.filter(
                        (activity) => journal.answers?.[activity.id] === true,
                    ).length;
                    return (
                        <div key={category}>
                            <span>{category}</span>
                            <strong>
                                {exempt
                                    ? "Haid"
                                    : filled
                                      ? `${done} / ${activities.length} terlaksana`
                                      : "Belum diisi"}
                            </strong>
                            <small className="muted block mt-1">
                                {exempt
                                    ? "Tidak perlu diisi"
                                    : activities.length - filled > 0
                                      ? `${activities.length - filled} belum dijawab`
                                      : "Semua sudah dijawab"}
                            </small>
                        </div>
                    );
                })}
            </div>
            <div className="teacher-daily-footer">
                <span>
                    {journal.needs_photo
                        ? journal.photo_evidence
                            ? "Bukti foto terpenuhi"
                            : "Foto wajib belum ada"
                        : "Foto tidak diwajibkan"}
                </span>
                <Link className="text-link" href={`/laporan/${journal.id}`}>
                    Buka laporan
                    <ArrowRight size={17} />
                </Link>
            </div>
        </article>
    );
}
function TeacherRecap({
    activities,
}: {
    activities: NonNullable<ReportProps["summary"]>["activities"];
}) {
    return (
        <section className="card table-card teacher-recap">
            <div className="teacher-student-toolbar">
                <div>
                    <h2>Rekap kegiatan</h2>
                    <p>
                        Jumlah jawaban pada seluruh jurnal sesuai filter,
                        termasuk tanggal di halaman lain.
                    </p>
                </div>
            </div>
            {activities.length ? (
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Kegiatan</th>
                                <th>Terlaksana</th>
                                <th>Belum terlaksana</th>
                                <th>Belum diisi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activities.map((activity) => (
                                <tr
                                    key={`${activity.category}-${activity.name}`}
                                >
                                    <td>
                                        <strong>{activity.name}</strong>
                                        <small>{activity.category}</small>
                                    </td>
                                    <td>{activity.done}</td>
                                    <td>{activity.not_done}</td>
                                    <td>{activity.unanswered}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <Empty title="Belum ada rekap">
                    Pilih periode yang sudah memiliki jurnal siswa.
                </Empty>
            )}
        </section>
    );
}
