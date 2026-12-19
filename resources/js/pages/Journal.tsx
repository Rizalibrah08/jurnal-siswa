import { useEffect, useRef, useState } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
    ArrowLeft,
    Check,
    CheckCheck,
    CloudUpload,
    ArrowRight,
    ImagePlus,
    LoaderCircle,
    LockKeyhole,
    RefreshCw,
    Send,
    ShieldCheck,
} from "lucide-react";
import { Badge, Field, Layout, Modal, PageHeading } from "../components/UI";
import JournalGuide from "../components/JournalGuide";
import type { Activity, Journal as JournalData, Shared } from "../types";

type Changes = {
    is_haid?: boolean;
    answers?: Record<string, boolean | null>;
    testimony?: string;
    suggestion?: string;
};
export default function Journal({
    journal: initial,
}: {
    journal: JournalData;
}) {
    const { auth } = usePage<Shared>().props;
    const wali = auth.role === "wali";
    const [journal, setJournal] = useState(initial);
    const [activitySchedule, setActivitySchedule] = useState(
        initial.activities,
    );
    const journalRef = useRef(initial);
    const [answers, setAnswers] = useState<Record<string, boolean | null>>(
        initial.answers ?? {},
    );
    const [isHaid, setIsHaid] = useState(initial.is_haid);
    const [testimony, setTestimony] = useState(initial.testimony ?? "");
    const [suggestion, setSuggestion] = useState(initial.suggestion ?? "");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [uploading, setUploading] = useState(false);
    const [sending, setSending] = useState(false);
    const [notification, setNotification] = useState<{
        title: string;
        message: string;
        missing?: Record<string, string>;
        success?: boolean;
    } | null>(null);
    const queue = useRef(Promise.resolve());
    const failed = useRef(false);
    const pending = useRef(0);
    const textDirty = useRef(false);
    const disabled = !wali || !journal.editable || uploading || failed.current;
    useEffect(() => {
        journalRef.current = initial;
        setJournal(initial);
        setActivitySchedule(initial.activities);
        setAnswers(initial.answers ?? {});
        setIsHaid(initial.is_haid);
        setTestimony(initial.testimony ?? "");
        setSuggestion(initial.suggestion ?? "");
        failed.current = false;
        textDirty.current = false;
        setError("");
    }, [initial.id, initial.version]);
    function accept(data: JournalData) {
        journalRef.current = data;
        setJournal(data);
        setActivitySchedule(data.activities);
    }
    useEffect(() => {
        if (!wali || !journal.editable) return;
        const controller = new AbortController();
        let loading = false;
        async function refreshSchedule() {
            if (document.visibilityState === "hidden" || loading) return;
            loading = true;
            try {
                const response = await fetch(`/jurnal/${initial.id}/jadwal`, {
                    headers: { Accept: "application/json" },
                    signal: controller.signal,
                    cache: "no-store",
                });
                if (response.ok && !response.redirected) {
                    const data = (await response.json()) as {
                        activities: Activity[];
                    };
                    if (!controller.signal.aborted)
                        setActivitySchedule(data.activities);
                }
            } catch {
                // Keep the last server-confirmed schedule when disconnected.
            } finally {
                loading = false;
            }
        }
        const timer = setInterval(() => void refreshSchedule(), 15000);
        document.addEventListener("visibilitychange", refreshSchedule);
        return () => {
            clearInterval(timer);
            controller.abort();
            document.removeEventListener("visibilitychange", refreshSchedule);
        };
    }, [initial.id, wali, journal.editable]);
    async function request(
        url: string,
        method: string,
        body: unknown,
        file = false,
    ): Promise<JournalData> {
        const headers: Record<string, string> = {
            Accept: "application/json",
            "X-Requested-With": "XMLHttpRequest",
            "X-XSRF-TOKEN": decodeURIComponent(
                document.cookie
                    .split("; ")
                    .find((c) => c.startsWith("XSRF-TOKEN="))
                    ?.split("=")
                    .slice(1)
                    .join("=") ?? "",
            ),
        };
        if (!file) headers["Content-Type"] = "application/json";
        const response = await fetch(url, {
            method,
            headers,
            credentials: "same-origin",
            body: file ? (body as FormData) : JSON.stringify(body),
        });
        if (response.redirected)
            throw new Error(
                "Sesi berakhir. Muat ulang halaman dan masuk kembali.",
            );
        const data = await response.json();
        if (!response.ok)
            throw new Error(
                Object.values(data.errors ?? {})
                    .flat()
                    .join(" ") ||
                    data.message ||
                    "Gagal menyimpan. Periksa koneksi lalu coba lagi.",
            );
        return data;
    }
    function save(change: Changes, retry = false) {
        if (retry) {
            failed.current = false;
            setError("");
        }
        pending.current++;
        setSaving(true);
        setSuccess("");
        queue.current = queue.current
            .then(async () => {
                if (failed.current) return;
                try {
                    accept(
                        await request(`/jurnal/${initial.id}`, "PATCH", {
                            ...change,
                            version: journalRef.current.version,
                        }),
                    );
                } catch (e) {
                    failed.current = true;
                    setError((e as Error).message);
                }
            })
            .finally(() => {
                pending.current--;
                if (!pending.current) setSaving(false);
            });
    }
    function toggleAnswer(id: number, value: boolean) {
        const next = answers[id] === value ? null : value;
        setAnswers((previous) => ({ ...previous, [id]: next }));
        save({ answers: { [id]: next } });
    }
    useEffect(() => {
        if (!textDirty.current || !wali || !journal.editable) return;
        const timer = setTimeout(() => {
            if (!textDirty.current) return;
            textDirty.current = false;
            save({ testimony, suggestion });
        }, 650);
        return () => clearTimeout(timer);
    }, [testimony, suggestion]);
    useEffect(() => {
        const handler = (e: BeforeUnloadEvent) => {
            if (pending.current || textDirty.current || failed.current)
                e.preventDefault();
        };
        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, []);
    useEffect(
        () =>
            router.on("before", (event) => {
                if (
                    !wali ||
                    !(pending.current || textDirty.current || failed.current)
                )
                    return;
                event.preventDefault();
                if (textDirty.current) {
                    textDirty.current = false;
                    save({ testimony, suggestion });
                }
                const target = event.detail.visit.url;
                void queue.current.then(() => {
                    if (!failed.current)
                        router.visit(target, {
                            method: event.detail.visit.method,
                            data: event.detail.visit.data,
                        });
                });
            }),
        [testimony, suggestion, wali],
    );
    async function send() {
        if (textDirty.current) {
            textDirty.current = false;
            save({ testimony, suggestion });
        }
        await queue.current;
        if (failed.current) return;
        const missing = journalRef.current.missing_fields;
        if (Object.keys(missing).length > 0) {
            setError("");
            setNotification({
                title: "Laporan belum bisa dikirim",
                message:
                    "Lengkapi isian berikut sebelum mengirim laporan hari ini:",
                missing,
            });
            return;
        }
        setSending(true);
        setError("");
        try {
            accept(
                await request(`/jurnal/${initial.id}/kirim`, "POST", {
                    version: journalRef.current.version,
                }),
            );
            setSuccess("Laporan berhasil dikirim ke musyrif dan wali kelas.");
            setNotification({
                title: "Laporan berhasil dikirim",
                message:
                    "Laporan hari ini sudah dikirim ke musyrif dan wali kelas.",
                success: true,
            });
        } catch (e) {
            setError((e as Error).message);
            setNotification({
                title: "Laporan belum bisa dikirim",
                message: (e as Error).message,
            });
        } finally {
            setSending(false);
        }
    }
    async function photo(file?: File) {
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            setError("Ukuran foto maksimal 5 MB.");
            return;
        }
        await queue.current;
        if (failed.current) return;
        setUploading(true);
        setError("");
        const body = new FormData();
        body.append("photo", file);
        body.append("version", String(journalRef.current.version));
        try {
            accept(
                await request(`/jurnal/${initial.id}/foto`, "POST", body, true),
            );
            setSuccess("Foto murojaah berhasil diunggah.");
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setUploading(false);
        }
    }
    const groups = [...new Set(journal.activities.map((a) => a.category))];
    const scheduleById = Object.fromEntries(
        activitySchedule.map((activity) => [activity.id, activity]),
    );
    const requiredActivities = journal.activities.filter(
        (a) => !(isHaid && a.category === "Shalat"),
    );
    const answered = requiredActivities.filter(
        (a) => typeof answers[a.id] === "boolean",
    ).length;
    const needsPhoto = journal.activities.some(
        (a) => a.category === "Murojaah" && answers[a.id] === true,
    );
    function closeNotification() {
        setNotification(null);
        if (notification?.success) {
            router.visit("/beranda");
        }
    }
    function completeMissingField() {
        const field = Object.keys(notification?.missing ?? {})[0];
        setNotification(null);
        const selectors: Record<string, string> = {
            answers: ".activity-group button:not(:disabled)",
            photo: 'input[aria-label="Unggah foto murojaah"]',
            testimony: 'textarea[aria-label="Testimoni wali"]',
            suggestion: 'textarea[aria-label="Saran"]',
        };
        requestAnimationFrame(() => {
            const target = document.querySelector<HTMLElement>(
                selectors[field] ?? "",
            );
            target?.scrollIntoView({ behavior: "smooth", block: "center" });
            target?.focus({ preventScroll: true });
        });
    }
    return (
        <Layout title="Jurnal harian">
            {notification && (
                <Modal title={notification.title} onClose={closeNotification}>
                    <div role={notification.success ? "status" : "alert"}>
                        <p className="muted">{notification.message}</p>
                        {notification.missing && (
                            <ul className="list-disc pl-5 mt-4 space-y-2">
                                {Object.values(notification.missing).map(
                                    (message) => (
                                        <li key={message}>{message}</li>
                                    ),
                                )}
                            </ul>
                        )}
                    </div>
                    <div className="flex justify-end mt-6">
                        <button
                            className="button"
                            onClick={
                                notification.missing
                                    ? completeMissingField
                                    : closeNotification
                            }
                        >
                            {notification.missing
                                ? "Lengkapi isian"
                                : notification.success
                                  ? "Kembali ke beranda"
                                  : "Mengerti"}
                        </button>
                    </div>
                </Modal>
            )}
            <Link className="text-link mb-6" href="/jurnal">
                <ArrowLeft size={18} />
                Kembali ke jurnal
            </Link>
            <PageHeading
                title={
                    wali && journal.editable
                        ? "Isi jurnal harian"
                        : "Laporan harian"
                }
                description={`${journal.date_label} · ${journal.student.name}`}
            >
                {wali && journal.editable && (
                    <JournalGuide
                        key={journal.student_id}
                        studentId={journal.student_id}
                        autoShow={journal.editable}
                    />
                )}
                <Link
                    className="button secondary compact"
                    href={`/laporan/${journal.id}`}
                >
                    Lihat hasil laporan
                    <ArrowRight size={17} />
                </Link>
            </PageHeading>
            <div className="journal-statusbar">
                <div className="flex flex-wrap items-center gap-2">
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
                </div>
                <span
                    className={`save-status ${error ? "error-text" : ""}`}
                    role="status"
                >
                    {saving ? (
                        <>
                            <LoaderCircle size={16} className="spin" />
                            Menyimpan…
                        </>
                    ) : error ? (
                        "Perlu diperiksa"
                    ) : (
                        <>
                            <CheckCheck size={17} />
                            Tersimpan
                        </>
                    )}
                </span>
            </div>
            {!journal.editable && (
                <div className="alert amber">
                    <LockKeyhole size={21} />
                    <div>
                        <strong>Jurnal terkunci · Lihat saja</strong>
                        <p>
                            Batas pengisian {journal.deadline}. Hanya admin yang
                            dapat membuka kembali.
                        </p>
                    </div>
                </div>
            )}
            {journal.reopened_until && journal.editable && (
                <div className="alert green">
                    <ShieldCheck size={21} />
                    <div>
                        <strong>Jurnal dibuka kembali oleh admin</strong>
                        <p>
                            Seluruh isian dapat diperbaiki sampai{" "}
                            {journal.deadline}.
                        </p>
                    </div>
                </div>
            )}
            {journal.correction_note && (
                <div className="alert amber">
                    <div>
                        <strong>Catatan tinjauan</strong>
                        <p>{journal.correction_note}</p>
                        {wali && (
                            <p>
                                Perbaiki isian, lalu tekan “Kirim ulang
                                laporan”.
                            </p>
                        )}
                    </div>
                </div>
            )}
            {error && (
                <div className="alert amber" role="alert">
                    <div>
                        <strong>{error}</strong>
                        <p>
                            Jawaban di layar tetap tersedia. Jika data berubah
                            atau jurnal terkunci, muat ulang halaman.
                        </p>
                        <div className="flex gap-4 mt-2">
                            {failed.current && (
                                <button
                                    className="text-link"
                                    onClick={() =>
                                        save(
                                            {
                                                answers: Object.fromEntries(
                                                    requiredActivities
                                                        .filter((a) =>
                                                            Object.hasOwn(
                                                                answers,
                                                                a.id,
                                                            ),
                                                        )
                                                        .map((a) => [
                                                            a.id,
                                                            answers[a.id],
                                                        ]),
                                                ),
                                                testimony,
                                                suggestion,
                                                is_haid: isHaid,
                                            },
                                            true,
                                        )
                                    }
                                >
                                    <RefreshCw size={16} />
                                    Coba lagi
                                </button>
                            )}
                            <button
                                className="text-link"
                                onClick={() => window.location.reload()}
                            >
                                Muat ulang
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {success && (
                <div className="alert green" role="status">
                    <Check size={19} />
                    {success}
                </div>
            )}
            <div className="journal-content-grid">
                <div>
                    {journal.student.gender === "female" && (
                        <section className="card mb-6">
                            <h2 className="mb-4">Status harian</h2>
                            <label className="checkbox-label">
                                <input
                                    type="checkbox"
                                    checked={isHaid}
                                    disabled={disabled || sending}
                                    onChange={(event) => {
                                        const checked = event.target.checked;
                                        setIsHaid(checked);
                                        save({ is_haid: checked });
                                    }}
                                />
                                Haid
                            </label>
                            <p className="muted text-sm mt-3">
                                Saat Haid aktif, kegiatan sholat tidak perlu
                                diisi dan tidak dihitung dalam kelengkapan
                                laporan. Kegiatan lainnya tetap dapat diisi.
                            </p>
                        </section>
                    )}
                    <section className="card mb-6">
                        <div className="section-heading">
                            <h2>Kegiatan hari ini</h2>
                            <span className="muted text-sm">
                                {answered}/{requiredActivities.length} terjawab
                            </span>
                        </div>
                        <div className="progress-track mb-7">
                            <span
                                style={{
                                    width: `${requiredActivities.length ? (answered / requiredActivities.length) * 100 : 0}%`,
                                }}
                            />
                        </div>
                        {activitySchedule.some(
                            (activity) => activity.opens_at,
                        ) && (
                            <p className="muted text-sm mt-3 mb-4">
                                Kegiatan dibuka bertahap sesuai jam WIB yang
                                diatur sekolah. Pilihan jawaban akan aktif
                                setelah waktunya tiba.
                            </p>
                        )}
                        {groups.map((group, groupIndex) => (
                            <div className="activity-group" key={group}>
                                <h3>
                                    <span>
                                        {String(groupIndex + 1).padStart(
                                            2,
                                            "0",
                                        )}
                                    </span>
                                    {group}
                                </h3>
                                {journal.activities
                                    .filter((a) => a.category === group)
                                    .map((a) => (
                                        <div
                                            className="activity-row"
                                            key={a.id}
                                        >
                                            <span>
                                                {a.name}
                                                {isHaid &&
                                                    a.category === "Shalat" && (
                                                        <small className="activity-opening">
                                                            Tidak perlu diisi ·
                                                            Haid
                                                        </small>
                                                    )}
                                                {!(
                                                    isHaid &&
                                                    a.category === "Shalat"
                                                ) &&
                                                    (scheduleById[a.id]
                                                        ?.opens_at ||
                                                        scheduleById[a.id]
                                                            ?.follows_prayer) && (
                                                        <small
                                                            className="activity-opening"
                                                            id={`activity-opening-${a.id}`}
                                                        >
                                                            {scheduleById[a.id]
                                                                ?.available ===
                                                            false ? (
                                                                <LockKeyhole
                                                                    size={13}
                                                                    aria-hidden="true"
                                                                />
                                                            ) : null}
                                                            {scheduleById[a.id]
                                                                ?.opens_at ? (
                                                                <>
                                                                    {scheduleById[
                                                                        a.id
                                                                    ]
                                                                        ?.available ===
                                                                    false
                                                                        ? "Belum dapat diisi · Mulai "
                                                                        : "Dibuka mulai "}
                                                                    {
                                                                        scheduleById[
                                                                            a.id
                                                                        ]
                                                                            .opens_at
                                                                    }{" "}
                                                                    WIB
                                                                    {scheduleById[
                                                                        a.id
                                                                    ]
                                                                        ?.follows_prayer &&
                                                                        ` · Mengikuti ${scheduleById[a.id].follows_prayer}`}
                                                                </>
                                                            ) : scheduleById[
                                                                  a.id
                                                              ]?.available ===
                                                              false ? (
                                                                `Menunggu pengaturan ${scheduleById[a.id].follows_prayer}`
                                                            ) : (
                                                                `Mengikuti ${scheduleById[a.id].follows_prayer} · Tanpa batas jam buka`
                                                            )}
                                                        </small>
                                                    )}
                                            </span>
                                            <div
                                                className="answer-buttons"
                                                role="group"
                                                aria-label={a.name}
                                                aria-describedby={
                                                    !(
                                                        isHaid &&
                                                        a.category === "Shalat"
                                                    ) &&
                                                    (scheduleById[a.id]
                                                        ?.opens_at ||
                                                        scheduleById[a.id]
                                                            ?.follows_prayer)
                                                        ? `activity-opening-${a.id}`
                                                        : undefined
                                                }
                                            >
                                                <button
                                                    disabled={
                                                        disabled ||
                                                        sending ||
                                                        (isHaid &&
                                                            a.category ===
                                                                "Shalat") ||
                                                        scheduleById[a.id]
                                                            ?.available ===
                                                            false
                                                    }
                                                    className={
                                                        !(
                                                            isHaid &&
                                                            a.category ===
                                                                "Shalat"
                                                        ) &&
                                                        answers[a.id] === true
                                                            ? "selected yes"
                                                            : ""
                                                    }
                                                    aria-pressed={
                                                        !(
                                                            isHaid &&
                                                            a.category ===
                                                                "Shalat"
                                                        ) &&
                                                        answers[a.id] === true
                                                    }
                                                    onClick={() =>
                                                        toggleAnswer(a.id, true)
                                                    }
                                                >
                                                    <Check size={15} />
                                                    Terlaksana
                                                </button>
                                                <button
                                                    disabled={
                                                        disabled ||
                                                        sending ||
                                                        (isHaid &&
                                                            a.category ===
                                                                "Shalat") ||
                                                        scheduleById[a.id]
                                                            ?.available ===
                                                            false
                                                    }
                                                    className={
                                                        !(
                                                            isHaid &&
                                                            a.category ===
                                                                "Shalat"
                                                        ) &&
                                                        answers[a.id] === false
                                                            ? "selected no"
                                                            : ""
                                                    }
                                                    aria-pressed={
                                                        !(
                                                            isHaid &&
                                                            a.category ===
                                                                "Shalat"
                                                        ) &&
                                                        answers[a.id] === false
                                                    }
                                                    onClick={() =>
                                                        toggleAnswer(
                                                            a.id,
                                                            false,
                                                        )
                                                    }
                                                >
                                                    Belum
                                                    <span className="answer-long">
                                                        {" "}
                                                        terlaksana
                                                    </span>
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                            </div>
                        ))}
                    </section>
                    <section className="card">
                        <h2 className="mb-2">Cerita dari rumah</h2>
                        <p className="muted mb-6">
                            Testimoni dan saran wajib diisi setiap hari sebelum
                            laporan dikirim.
                        </p>
                        <Field label="Testimoni wali">
                            <textarea
                                disabled={disabled || sending}
                                maxLength={5000}
                                rows={4}
                                placeholder="Ceritakan kegiatan atau perkembangan Ananda hari ini…"
                                value={testimony}
                                onChange={(e) => {
                                    textDirty.current = true;
                                    setTestimony(e.target.value);
                                }}
                            />
                        </Field>
                        <Field label="Saran">
                            <textarea
                                disabled={disabled || sending}
                                maxLength={5000}
                                rows={3}
                                placeholder="Tuliskan saran untuk pendampingan Ananda…"
                                value={suggestion}
                                onChange={(e) => {
                                    textDirty.current = true;
                                    setSuggestion(e.target.value);
                                }}
                            />
                        </Field>
                    </section>
                </div>
                <aside className="journal-aside">
                    <section className="card">
                        <h2 data-guide="photo">Foto murojaah</h2>
                        <p className="muted text-sm mt-2 mb-5">
                            Satu foto mewakili seluruh sesi murojaah yang
                            terlaksana hari ini.
                        </p>
                        {journal.has_photo ? (
                            <>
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
                                <p className="text-sm text-green-700 my-3 flex gap-2 items-center">
                                    <Check size={16} />
                                    Foto berhasil diunggah
                                </p>
                            </>
                        ) : (
                            <div className="photo-placeholder">
                                <ImagePlus size={34} strokeWidth={1.2} />
                                <p>
                                    {journal.photo_purged_at
                                        ? "Foto telah dihapus sesuai masa simpan."
                                        : needsPhoto
                                          ? "Foto wajib belum diunggah"
                                          : "Foto diperlukan jika ada murojaah terlaksana"}
                                </p>
                            </div>
                        )}
                        {wali && journal.editable && needsPhoto && (
                            <label
                                data-guide="photo-upload"
                                className={`button secondary w-full justify-center mt-4 ${uploading ? "opacity-50" : ""}`}
                            >
                                <CloudUpload size={18} />
                                {uploading
                                    ? "Mengunggah…"
                                    : journal.has_photo
                                      ? "Ganti foto"
                                      : "Pilih foto dari galeri"}
                                <input
                                    aria-label="Unggah foto murojaah"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="sr-only"
                                    disabled={disabled || saving || sending}
                                    onChange={(e) => {
                                        void photo(e.target.files?.[0]);
                                        e.target.value = "";
                                    }}
                                />
                            </label>
                        )}
                        <p className="muted text-xs mt-3">
                            JPEG, PNG, atau WebP · Maksimal 5 MB. Foto lama
                            tetap tersimpan sampai penggantian berhasil.
                        </p>
                    </section>
                    <section className="card">
                        <h3>Ringkasan pengisian</h3>
                        <ul className="checklist-summary">
                            <li>
                                <Check size={16} />
                                {answered} dari {requiredActivities.length}{" "}
                                kegiatan dijawab
                            </li>
                            <li>
                                <Check size={16} />
                                {needsPhoto
                                    ? journal.photo_evidence
                                        ? "Bukti foto terpenuhi"
                                        : "Lengkapi foto murojaah"
                                    : "Foto tidak diwajibkan"}
                            </li>
                            <li>
                                <Check size={16} />
                                {testimony.trim()
                                    ? "Testimoni terisi"
                                    : "Lengkapi testimoni"}
                            </li>
                            <li>
                                <Check size={16} />
                                {suggestion.trim()
                                    ? "Saran terisi"
                                    : "Lengkapi saran"}
                            </li>
                        </ul>
                        <p className="muted text-sm">
                            Batas pengisian
                            <br />
                            <strong>{journal.deadline}</strong>
                        </p>
                        {wali && journal.editable && (
                            <button
                                data-guide="send"
                                className="button w-full justify-between mt-5"
                                disabled={
                                    saving ||
                                    sending ||
                                    uploading ||
                                    failed.current
                                }
                                onClick={() => void send()}
                            >
                                {sending
                                    ? "Mengirim…"
                                    : journal.status === "correction"
                                      ? "Kirim ulang laporan"
                                      : journal.status === "pending"
                                        ? "Laporan terkirim"
                                        : "Kirim laporan"}
                                <Send size={17} />
                            </button>
                        )}
                    </section>
                </aside>
            </div>
        </Layout>
    );
}
