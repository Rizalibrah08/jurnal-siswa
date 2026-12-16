import { useRef, useState } from "react";
import { Head, router, useForm } from "@inertiajs/react";
import {
    ArrowRight,
    Eye,
    EyeOff,
    ShieldCheck,
    BookOpen,
    HeartHandshake,
} from "lucide-react";
import { Field, FormErrors } from "../components/UI";
import type { Group, Student } from "../types";
import SchoolLogo from "../components/SchoolLogo";

export default function Login({
    classes,
    students,
    audience,
}: {
    classes: Group[];
    students: Student[];
    audience: "wali" | "petugas";
}) {
    const [show, setShow] = useState(false);
    const form = useForm({
        class_id: "",
        student_id: "",
        username: "",
        password: "",
    });
    const isWali = audience === "wali";
    const logoClicks = useRef({ count: 0, lastClick: 0 });
    function handleLogoClick() {
        if (!isWali) {
            router.visit("/masuk");
            return;
        }
        const now = Date.now();
        const count =
            now - logoClicks.current.lastClick > 3000
                ? 1
                : logoClicks.current.count + 1;
        logoClicks.current = { count, lastClick: now };
        if (count >= 5) {
            logoClicks.current = { count: 0, lastClick: 0 };
            router.visit("/masuk/petugas");
        }
    }
    return (
        <div className="login-page">
            <Head title="Masuk" />
            <div className="login-story">
                <button
                    type="button"
                    className="brand text-left"
                    aria-label="Logo sekolah"
                    onClick={handleLogoClick}
                >
                    <SchoolLogo light />
                    <span>
                        <strong>Jurnal Santri</strong>
                        <small>MBS Kampung Sawah</small>
                    </span>
                </button>
                <div className="story-copy">
                    <span className="story-eyebrow">
                        <span />
                        DARI RUMAH, UNTUK MASA DEPAN
                    </span>
                    <h1>
                        Kebiasaan baik,
                        <br />
                        tumbuh setiap hari.
                    </h1>
                    <p>
                        Temani langkah kecil Ananda dalam menjaga ibadah,
                        mengulang hafalan, dan berbakti di rumah.
                    </p>
                    <div className="story-line" />
                    <div className="story-features">
                        <div>
                            <BookOpen size={22} />
                            <span>Ibadah yang terjaga</span>
                        </div>
                        <div>
                            <HeartHandshake size={22} />
                            <span>Pendampingan yang dekat</span>
                        </div>
                        <div>
                            <ShieldCheck size={22} />
                            <span>Perkembangan yang terpantau</span>
                        </div>
                    </div>
                </div>
                <div className="story-footer">
                    <span className="story-dot" />
                    Pondok Pesantren MBS Kampung Sawah
                </div>
                <div className="story-rings" aria-hidden="true" />
            </div>
            <main className="login-main">
                <div className="login-form-wrap">
                    <div className="mobile-brand">
                        <button
                            type="button"
                            className="inline-flex"
                            aria-label="Logo sekolah"
                            onClick={handleLogoClick}
                        >
                            <SchoolLogo />
                        </button>
                        <span>MBS KAMPUNG SAWAH</span>
                    </div>
                    <span className="eyebrow">SELAMAT DATANG KEMBALI</span>
                    <h1>Jurnal Santri</h1>
                    <p className="login-intro">
                        Pendamping kegiatan santri setiap hari.
                    </p>
                    <h2 className="mt-8">
                        Masuk sebagai {isWali ? "wali santri" : "petugas"}
                    </h2>
                    <p className="muted mb-7">
                        {isWali
                            ? "Pilih kelas dan nama siswa untuk membuka jurnal."
                            : "Gunakan akun yang diberikan admin sekolah."}
                    </p>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post("/masuk", {
                                onError: () => form.reset("password"),
                            });
                        }}
                    >
                        <FormErrors errors={form.errors} />
                        {isWali ? (
                            <>
                                <Field label="Kelas">
                                    <select
                                        required
                                        value={form.data.class_id}
                                        onChange={(e) =>
                                            form.setData({
                                                ...form.data,
                                                class_id: e.target.value,
                                                student_id: "",
                                            })
                                        }
                                    >
                                        <option value="">Pilih kelas</option>
                                        {classes.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field label="Nama siswa">
                                    <select
                                        required
                                        disabled={!form.data.class_id}
                                        value={form.data.student_id}
                                        onChange={(e) =>
                                            form.setData(
                                                "student_id",
                                                e.target.value,
                                            )
                                        }
                                    >
                                        <option value="">
                                            {form.data.class_id
                                                ? "Pilih nama siswa"
                                                : "Pilih kelas terlebih dahulu"}
                                        </option>
                                        {students
                                            .filter(
                                                (s) =>
                                                    String(s.class_id) ===
                                                    form.data.class_id,
                                            )
                                            .map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name}
                                                </option>
                                            ))}
                                    </select>
                                </Field>
                            </>
                        ) : (
                            <Field label="Username">
                                <input
                                    required
                                    autoComplete="username"
                                    placeholder="Masukkan username"
                                    value={form.data.username}
                                    onChange={(e) =>
                                        form.setData("username", e.target.value)
                                    }
                                />
                            </Field>
                        )}
                        <Field
                            label={
                                isWali
                                    ? "Password tanggal lahir siswa"
                                    : "Password"
                            }
                            hint={
                                isWali
                                    ? "Format DDMMYYYY · Contoh: 15032013"
                                    : undefined
                            }
                        >
                            <div className="password-input">
                                <input
                                    required
                                    type={show ? "text" : "password"}
                                    autoComplete="current-password"
                                    inputMode={isWali ? "numeric" : "text"}
                                    maxLength={isWali ? 8 : 200}
                                    placeholder={
                                        isWali
                                            ? "Masukkan tanggal lahir"
                                            : "Masukkan password"
                                    }
                                    value={form.data.password}
                                    onChange={(e) =>
                                        form.setData("password", e.target.value)
                                    }
                                />
                                <button
                                    type="button"
                                    aria-label={
                                        show
                                            ? "Sembunyikan password"
                                            : "Tampilkan password"
                                    }
                                    onClick={() => setShow(!show)}
                                >
                                    {show ? (
                                        <EyeOff size={19} />
                                    ) : (
                                        <Eye size={19} />
                                    )}
                                </button>
                            </div>
                        </Field>
                        <button
                            disabled={form.processing}
                            className="button w-full justify-between mt-7"
                            type="submit"
                        >
                            {form.processing ? "Memeriksa…" : "Masuk"}
                            <ArrowRight size={20} />
                        </button>
                    </form>
                    <p className="login-help">
                        Kesulitan masuk? <strong>Hubungi admin sekolah.</strong>
                    </p>
                    <div className="login-bottom">
                        <ShieldCheck size={15} />
                        Akses sesuai peran, data santri tetap terjaga.
                    </div>
                </div>
                <p className="login-copyright">
                    © {new Date().getFullYear()} MBS Kampung Sawah
                </p>
            </main>
        </div>
    );
}
