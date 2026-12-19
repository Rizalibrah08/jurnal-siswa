import { Link, router, useForm, usePage, usePoll } from "@inertiajs/react";
import { useEffect } from "react";
import { ArrowLeft, Download, PencilLine } from "lucide-react";
import {
    Badge,
    Field,
    FormErrors,
    Layout,
    PageHeading,
    Submit,
} from "../components/UI";
import type { Journal, Shared } from "../types";

export default function ReportDetail({ journal }: { journal: Journal }) {
    const { auth } = usePage<Shared>().props;
    const canReview = ["admin", "musyrif", "wali_kelas"].includes(auth.role);
    const review = useForm({
        decision: "reviewed",
        note: "",
        version: journal.version,
    });
    const reopen = useForm({ until: "", reason: "" });
    function canRefresh() {
        return (
            !review.isDirty &&
            !reopen.isDirty &&
            !review.processing &&
            !reopen.processing
        );
    }
    usePoll(5000, () => ({ only: ["journal"], onBefore: canRefresh }));
    useEffect(() => {
        function refreshOnFocus() {
            if (document.visibilityState === "visible" && canRefresh()) {
                router.reload({ only: ["journal"] });
            }
        }
        window.addEventListener("focus", refreshOnFocus);
        document.addEventListener("visibilitychange", refreshOnFocus);
        return () => {
            window.removeEventListener("focus", refreshOnFocus);
            document.removeEventListener("visibilitychange", refreshOnFocus);
        };
    }, [review.isDirty, reopen.isDirty, review.processing, reopen.processing]);
    return (
        <Layout title="Hasil laporan harian">
            <Link
                className="text-link mb-6"
                href={
                    auth.role === "wali_kelas"
                        ? `/laporan?student_id=${journal.student_id}&period_id=${journal.period_id}`
                        : "/laporan"
                }
            >
                <ArrowLeft size={18} />
                Kembali ke laporan
            </Link>
            <PageHeading
                title="Hasil laporan harian"
                description={`${journal.date_label} · ${journal.student.name}`}
            >
                <a
                    className="button secondary compact"
                    href={`/ekspor/pdf?id=${journal.id}`}
                >
                    <Download size={17} />
                    Unduh PDF
                </a>
            </PageHeading>
            <div className="flex flex-wrap gap-2 mb-6">
                <Badge tone={journal.complete ? "green" : "amber"}>
                    {journal.complete ? "Lengkap" : "Tidak lengkap"}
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
                {journal.is_haid && <Badge tone="amber">Haid</Badge>}
            </div>
            {journal.status === "reviewed" && journal.auto_reviewed_at && (
                <div className="alert green">
                    <div>
                        <strong>Disetujui otomatis oleh sistem</strong>
                        <p>
                            Waktu pengisian sudah berakhir. Disetujui pada{" "}
                            {new Date(journal.auto_reviewed_at).toLocaleString(
                                "id-ID",
                                {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    timeZone: "Asia/Jakarta",
                                },
                            )}{" "}
                            WIB.
                        </p>
                    </div>
                </div>
            )}
            <p className="muted text-sm mb-6">
                Jawaban wali diperbarui otomatis. Pembaruan dijeda selama
                mengisi tinjauan atau alasan pembukaan jurnal.
            </p>
            {journal.status === "draft" && (
                <div className="alert amber">
                    <p>
                        Isian ini masih berupa draf dan belum dikirim oleh wali.
                    </p>
                </div>
            )}
            {journal.correction_note && (
                <div className="alert amber">
                    <div>
                        <strong>Catatan tinjauan</strong>
                        <p>{journal.correction_note}</p>
                    </div>
                </div>
            )}
            <div className="journal-content-grid">
                <div className="space-y-6">
                    <section className="card">
                        <div className="section-heading">
                            <h2>Hasil kegiatan</h2>
                            <span className="muted text-sm">
                                {journal.placement.school_class.name} ·{" "}
                                {journal.placement.halaqah.name}
                            </span>
                        </div>
                        {[
                            ...new Set(
                                journal.activities.map(
                                    (activity) => activity.category,
                                ),
                            ),
                        ].map((category) => (
                            <div className="activity-group" key={category}>
                                <h3>{category}</h3>
                                {journal.activities
                                    .filter(
                                        (activity) =>
                                            activity.category === category,
                                    )
                                    .map((activity) => (
                                        <div
                                            className="activity-row"
                                            key={activity.id}
                                        >
                                            <span>{activity.name}</span>
                                            <Badge
                                                tone={
                                                    journal.is_haid &&
                                                    activity.category ===
                                                        "Shalat"
                                                        ? "gray"
                                                        : journal.answers?.[
                                                                activity.id
                                                            ] === true
                                                          ? "green"
                                                          : journal.answers?.[
                                                                  activity.id
                                                              ] === false
                                                            ? "amber"
                                                            : "gray"
                                                }
                                            >
                                                {journal.is_haid &&
                                                activity.category === "Shalat"
                                                    ? "Haid"
                                                    : journal.answers?.[
                                                            activity.id
                                                        ] === true
                                                      ? "Terlaksana"
                                                      : journal.answers?.[
                                                              activity.id
                                                          ] === false
                                                        ? "Belum terlaksana"
                                                        : "Belum diisi"}
                                            </Badge>
                                        </div>
                                    ))}
                            </div>
                        ))}
                    </section>
                    <section className="card">
                        <h2 className="mb-5">Cerita dari rumah</h2>
                        <h3>Testimoni wali</h3>
                        <p className="muted whitespace-pre-wrap break-words mt-2 mb-6">
                            {journal.testimony || "Belum diisi"}
                        </p>
                        <h3>Saran</h3>
                        <p className="muted whitespace-pre-wrap break-words mt-2">
                            {journal.suggestion || "Belum diisi"}
                        </p>
                    </section>
                </div>
                <aside className="journal-aside">
                    <section className="card">
                        <h2 className="mb-4">Bukti murojaah</h2>
                        {journal.has_photo ? (
                            <a
                                href={`/jurnal/${journal.id}/foto`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <img
                                    className="photo-preview"
                                    src={`/jurnal/${journal.id}/foto?v=${journal.version}`}
                                    alt="Bukti murojaah santri"
                                />
                            </a>
                        ) : (
                            <p className="muted">
                                {journal.photo_purged_at
                                    ? "Foto telah dihapus sesuai masa simpan."
                                    : journal.needs_photo
                                      ? "Foto wajib belum diunggah."
                                      : "Foto tidak diwajibkan pada tanggal ini."}
                            </p>
                        )}
                    </section>
                    <section className="card">
                        <h3>Informasi laporan</h3>
                        <p className="muted text-sm mt-3">
                            Periode
                            <br />
                            <strong>{journal.period.name}</strong>
                        </p>
                        <p className="muted text-sm mt-3">
                            Batas pengisian
                            <br />
                            <strong>{journal.deadline}</strong>
                        </p>
                        {auth.role === "wali" && journal.editable && (
                            <Link
                                className="button secondary w-full mt-5"
                                href={`/jurnal/${journal.id}`}
                            >
                                <PencilLine size={17} />
                                Ubah melalui jurnal
                            </Link>
                        )}
                    </section>
                    {canReview && journal.status === "pending" && (
                        <section className="card">
                            <h2 className="mb-5">Tinjauan laporan</h2>
                            <form
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    review.transform((data) => ({
                                        ...data,
                                        version: journal.version,
                                    }));
                                    review.post(`/jurnal/${journal.id}/tinjau`);
                                }}
                            >
                                <FormErrors errors={review.errors} />
                                <Field label="Keputusan">
                                    <select
                                        value={review.data.decision}
                                        onChange={(event) =>
                                            review.setData(
                                                "decision",
                                                event.target.value,
                                            )
                                        }
                                    >
                                        <option value="reviewed">
                                            Sudah ditinjau
                                        </option>
                                        <option value="correction">
                                            Minta koreksi
                                        </option>
                                    </select>
                                </Field>
                                {review.data.decision === "correction" && (
                                    <Field label="Catatan koreksi">
                                        <textarea
                                            required
                                            maxLength={2000}
                                            value={review.data.note}
                                            onChange={(event) =>
                                                review.setData(
                                                    "note",
                                                    event.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                )}
                                <Submit processing={review.processing}>
                                    Simpan tinjauan
                                </Submit>
                            </form>
                        </section>
                    )}
                    {auth.role === "admin" && (
                        <section className="card">
                            <h2 className="mb-4">Buka kembali jurnal</h2>
                            <form
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    reopen.post(`/jurnal/${journal.id}/buka`);
                                }}
                            >
                                <FormErrors errors={reopen.errors} />
                                <Field label="Tenggat koreksi (WIB)">
                                    <input
                                        required
                                        type="datetime-local"
                                        value={reopen.data.until}
                                        onChange={(event) =>
                                            reopen.setData(
                                                "until",
                                                event.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field label="Alasan">
                                    <textarea
                                        required
                                        maxLength={2000}
                                        value={reopen.data.reason}
                                        onChange={(event) =>
                                            reopen.setData(
                                                "reason",
                                                event.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Submit processing={reopen.processing}>
                                    Buka jurnal
                                </Submit>
                            </form>
                        </section>
                    )}
                </aside>
            </div>
        </Layout>
    );
}
