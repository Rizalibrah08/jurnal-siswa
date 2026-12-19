import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { router } from "@inertiajs/react";
import { ArrowLeft, ArrowRight, BookOpen, X } from "lucide-react";

type GuidePage = "dashboard" | "journal";
type Progress = { page: GuidePage; step: number } | "done";
type GuideStep = {
    selector: string;
    fallback?: string;
    title: string;
    text: string;
};
const sessionProgress = new Map<string, Progress>();
const journalSteps: GuideStep[] = [
    {
        selector: ".page-heading",
        title: "Periksa tanggal jurnal",
        text: "Pastikan nama Ananda dan tanggal di bagian ini sudah sesuai. Isilah kegiatan untuk tanggal jurnal yang sedang dibuka.",
    },
    {
        selector: ".activity-row",
        title: "Pilih jawaban kegiatan",
        text: "Pada setiap kegiatan, pilih Terlaksana atau Belum terlaksana sesuai keadaan Ananda. Pilihan aktif mengikuti jadwal sekolah dalam WIB. Ketuk pilihan yang sama untuk membatalkannya. Untuk santri putri yang sedang haid, aktifkan Haid agar sholat tidak perlu diisi.",
    },
    {
        selector: '[data-guide="photo-upload"]',
        fallback: '[data-guide="photo"]',
        title: "Foto murojaah",
        text: "Bagian ini untuk bukti foto. Jika ada sesi murojaah yang terlaksana, tombol Pilih foto dari galeri akan muncul. Unggah satu foto JPEG, PNG, atau WebP, maksimal 5 MB, lalu tunggu unggahan berhasil.",
    },
    {
        selector: 'textarea[aria-label="Testimoni wali"]',
        title: "Testimoni wali",
        text: "Ceritakan kegiatan atau perkembangan Ananda hari ini pada kolom ini. Testimoni wajib diisi. Tulisan tersimpan otomatis; tunggu status Tersimpan.",
    },
    {
        selector: 'textarea[aria-label="Saran"]',
        title: "Saran pendampingan",
        text: "Tuliskan saran untuk pendampingan Ananda di sini. Kolom saran juga wajib diisi setiap hari sebelum laporan dikirim.",
    },
    {
        selector: '[data-guide="send"]',
        title: "Kirim laporan",
        text: "Setelah semua isian lengkap, tekan tombol ini dan tunggu konfirmasi berhasil. Tersimpan belum berarti terkirim. Kirim sebelum 23.59 WIB. Jika diminta koreksi, perbaiki lalu kirim ulang saat jurnal masih terbuka. Tombol Selesai hanya menutup panduan.",
    },
];
const dashboardSteps: GuideStep[] = [
    {
        selector: '[data-guide="today"]',
        title: "Mulai dari sini",
        text: "Klik Isi hari ini yang disorot untuk membuka jurnal Ananda. Anda juga bisa menekan Lanjutkan di bawah ini. Panduan akan diteruskan di halaman jurnal.",
    },
];

function readProgress(key: string): Progress | undefined {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        if (value === "done") return value;
        if (
            value &&
            typeof value === "object" &&
            "page" in value &&
            "step" in value &&
            (value.page === "dashboard" || value.page === "journal") &&
            Number.isInteger(value.step) &&
            Number(value.step) >= 0
        ) {
            return { page: value.page, step: Number(value.step) };
        }
    } catch {
        // Browser storage may be unavailable; keep the tour usable for this visit.
    }
    return sessionProgress.get(key);
}

function saveProgress(key: string, progress: Progress) {
    sessionProgress.set(key, progress);
    try {
        localStorage.setItem(key, JSON.stringify(progress));
    } catch {
        /* Fall back to memory across Inertia visits. */
    }
}

export default function JournalGuide({
    studentId,
    autoShow,
    page = "journal",
    journalId,
}: {
    studentId: number;
    autoShow: boolean;
    page?: GuidePage;
    journalId?: number;
}) {
    const trigger = useRef<HTMLButtonElement>(null);
    const popup = useRef<HTMLDivElement>(null);
    const closeTimer = useRef<number | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const [traveling, setTraveling] = useState(false);
    const [closing, setClosing] = useState(false);
    const [step, setStep] = useState(0);
    const [position, setPosition] = useState<{
        left: number;
        top: number;
        width: number;
        height: number;
        popupLeft: number;
        popupTop: number;
        arrow: number;
        above: boolean;
    } | null>(null);
    const steps = page === "dashboard" ? dashboardSteps : journalSteps;
    const current = steps[step];
    const storageKey = `jurnal:tour:2026-12-v2:student:${studentId}`;

    useEffect(() => {
        if (!autoShow) return;
        const saved = readProgress(storageKey);
        if (saved === "done") return;
        const index =
            saved?.page === page ? Math.min(saved.step, steps.length - 1) : 0;
        setStep(index);
        saveProgress(storageKey, { page, step: index });
        setOpen(true);
    }, [autoShow, storageKey, page, steps.length]);

    function close() {
        saveProgress(storageKey, "done");
        window.clearTimeout(closeTimer.current);
        const finish = () => {
            setOpen(false);
            setClosing(false);
            trigger.current?.focus({ preventScroll: true });
        };
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            finish();
        } else {
            setClosing(true);
            closeTimer.current = window.setTimeout(finish, 160);
        }
    }

    useEffect(() => () => window.clearTimeout(closeTimer.current), []);

    function next() {
        if (page === "dashboard" && journalId) {
            saveProgress(storageKey, { page: "journal", step: 0 });
            router.visit(`/jurnal/${journalId}`);
        } else if (step === steps.length - 1) {
            close();
        } else {
            move(step + 1);
        }
    }

    function move(index: number) {
        saveProgress(storageKey, { page, step: index });
        setStep(index);
    }

    useEffect(() => {
        if (!open) return;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = overflow;
        };
    }, [open]);

    useLayoutEffect(() => {
        if (!open) return;
        const target =
            document.querySelector<HTMLElement>(current.selector) ??
            (current.fallback
                ? document.querySelector<HTMLElement>(current.fallback)
                : null);
        if (!target || !popup.current) {
            setOpen(false);
            return;
        }
        const initialScroll = window.scrollY;
        const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
        ).matches;
        let scrolling = false;
        let frame = 0;
        let settleTimer: number | undefined;
        target.scrollIntoView({
            behavior: "instant",
            block: "center",
            inline: "nearest",
        });
        function measure() {
            if (scrolling || !target || !popup.current) return;
            let rect = target.getBoundingClientRect();
            const viewportWidth = document.documentElement.clientWidth;
            const viewportHeight = window.innerHeight;
            const gap = 16;
            const popupWidth = popup.current.offsetWidth;
            const popupHeight = popup.current.offsetHeight;
            if (
                rect.bottom + 5 + gap + popupHeight > viewportHeight - 12 &&
                rect.top - 5 - gap - popupHeight < 12
            ) {
                const desiredTop = Math.max(
                    12,
                    (viewportHeight - popupHeight - rect.height - gap - 24) / 2,
                );
                window.scrollBy({
                    top: rect.top - desiredTop,
                    behavior: "instant",
                });
                rect = target.getBoundingClientRect();
            }
            const left = Math.max(6, rect.left - 5);
            const top = Math.max(6, rect.top - 5);
            const width = Math.max(
                0,
                Math.min(viewportWidth - 6, rect.right + 5) - left,
            );
            const height = Math.max(
                0,
                Math.min(viewportHeight - 6, rect.bottom + 5) - top,
            );
            const above =
                top + height + gap + popupHeight > viewportHeight - 12 &&
                top - gap - popupHeight >= 12;
            const popupLeft = Math.max(
                12,
                Math.min(
                    viewportWidth - popupWidth - 12,
                    left + width / 2 - popupWidth / 2,
                ),
            );
            const popupTop = Math.max(
                12,
                Math.min(
                    viewportHeight - popupHeight - 12,
                    above ? top - popupHeight - gap : top + height + gap,
                ),
            );
            setPosition({
                left,
                top,
                width,
                height,
                popupLeft,
                popupTop,
                arrow: Math.max(
                    22,
                    Math.min(popupWidth - 22, left + width / 2 - popupLeft),
                ),
                above,
            });
        }
        measure();
        const destination = window.scrollY;
        if (!reducedMotion) {
            setTraveling(true);
            if (Math.abs(destination - initialScroll) > 1) {
                scrolling = true;
                window.scrollTo({ top: initialScroll, behavior: "instant" });
                const started = performance.now();
                function animateScroll(now: number) {
                    const progress = Math.min(1, (now - started) / 420);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    window.scrollTo({
                        top:
                            initialScroll +
                            (destination - initialScroll) * eased,
                        behavior: "instant",
                    });
                    if (progress < 1) {
                        frame = requestAnimationFrame(animateScroll);
                    } else {
                        scrolling = false;
                        measure();
                        setTraveling(false);
                    }
                }
                frame = requestAnimationFrame(animateScroll);
            } else {
                settleTimer = window.setTimeout(() => setTraveling(false), 420);
            }
        } else {
            setTraveling(false);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(target);
        observer.observe(popup.current);
        window.addEventListener("resize", measure);
        window.addEventListener("scroll", measure, true);
        const rememberNavigation = () => {
            if (page === "dashboard")
                saveProgress(storageKey, { page: "journal", step: 0 });
        };
        target.addEventListener("click", rememberNavigation, true);
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(settleTimer);
            observer.disconnect();
            window.removeEventListener("resize", measure);
            window.removeEventListener("scroll", measure, true);
            target.removeEventListener("click", rememberNavigation, true);
        };
    }, [open, step, current.selector, current.fallback, page, storageKey]);

    const positioned = position !== null;
    useEffect(() => {
        if (open && positioned && !traveling && !closing) {
            popup.current
                ?.querySelector<HTMLButtonElement>("[data-tour-next]")
                ?.focus({ preventScroll: true });
        }
    }, [open, step, positioned, traveling, closing]);

    useEffect(() => {
        if (!open) return;
        function keyboard(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                close();
            }
            if (event.key !== "Tab" || !popup.current) return;
            const buttons = [
                ...popup.current.querySelectorAll<HTMLButtonElement>(
                    "button:not(:disabled)",
                ),
            ];
            const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
            );
            event.preventDefault();
            const nextIndex =
                index < 0
                    ? event.shiftKey
                        ? buttons.length - 1
                        : 0
                    : (index + (event.shiftKey ? -1 : 1) + buttons.length) %
                      buttons.length;
            buttons[nextIndex]?.focus();
        }
        document.addEventListener("keydown", keyboard);
        return () => document.removeEventListener("keydown", keyboard);
    }, [open, storageKey]);

    return (
        <>
            <button
                ref={trigger}
                type="button"
                className="button secondary compact"
                onClick={() => {
                    setStep(0);
                    saveProgress(storageKey, { page, step: 0 });
                    setOpen(true);
                }}
            >
                <BookOpen size={17} aria-hidden="true" /> Panduan pengisian
            </button>
            {open &&
                createPortal(
                    <div
                        className={`journal-tour${traveling ? " is-traveling" : ""}${closing ? " is-closing" : ""}`}
                        aria-busy={traveling || closing}
                        style={{ visibility: position ? "visible" : "hidden" }}
                    >
                        {position && (
                            <>
                                <div
                                    className="journal-tour-highlight"
                                    aria-hidden="true"
                                    style={{
                                        left: position.left,
                                        top: position.top,
                                        width: position.width,
                                        height: position.height,
                                    }}
                                />
                                <div
                                    className="journal-tour-blocker"
                                    style={{
                                        inset: `0 0 auto 0`,
                                        height: position.top,
                                    }}
                                />
                                <div
                                    className="journal-tour-blocker"
                                    style={{
                                        left: 0,
                                        top: position.top,
                                        width: position.left,
                                        height: position.height,
                                    }}
                                />
                                <div
                                    className="journal-tour-blocker"
                                    style={{
                                        left: position.left + position.width,
                                        right: 0,
                                        top: position.top,
                                        height: position.height,
                                    }}
                                />
                                <div
                                    className="journal-tour-blocker"
                                    style={{
                                        top: position.top + position.height,
                                        bottom: 0,
                                        left: 0,
                                        right: 0,
                                    }}
                                />
                            </>
                        )}
                        <div
                            ref={popup}
                            role="dialog"
                            aria-label="Panduan pengisian jurnal"
                            aria-describedby="journal-tour-description"
                            className="journal-tour-popup"
                            style={{
                                left: position?.popupLeft ?? 12,
                                top: position?.popupTop ?? 12,
                            }}
                        >
                            {position && (
                                <span
                                    aria-hidden="true"
                                    className={`journal-tour-arrow ${position.above ? "below" : ""}`}
                                    style={{ left: position.arrow }}
                                />
                            )}
                            <div className="journal-tour-content">
                                <div className="journal-tour-header">
                                    <span>
                                        Langkah{" "}
                                        {page === "dashboard" ? 1 : step + 2}{" "}
                                        dari 7
                                    </span>
                                    <button
                                        type="button"
                                        className="icon-button"
                                        aria-label="Tutup panduan"
                                        onClick={close}
                                    >
                                        <X size={19} />
                                    </button>
                                </div>
                                <div aria-live="polite" aria-atomic="true">
                                    <h2>{current.title}</h2>
                                    <p id="journal-tour-description">
                                        {current.text}
                                    </p>
                                </div>
                                <div className="journal-tour-footer">
                                    <button
                                        type="button"
                                        className="button secondary compact"
                                        disabled={step === 0}
                                        onClick={() => move(step - 1)}
                                    >
                                        <ArrowLeft
                                            size={15}
                                            aria-hidden="true"
                                        />{" "}
                                        Kembali
                                    </button>
                                    <button
                                        type="button"
                                        className="button compact"
                                        data-tour-next
                                        onClick={next}
                                    >
                                        {page === "journal" &&
                                        step === steps.length - 1
                                            ? "Selesai"
                                            : "Lanjutkan"}
                                        <ArrowRight
                                            size={15}
                                            aria-hidden="true"
                                        />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
        </>
    );
}
