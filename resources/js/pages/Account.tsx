import { router, useForm, usePage } from "@inertiajs/react";
import { LogOut, ShieldCheck } from "lucide-react";
import {
    Field,
    FormErrors,
    Layout,
    PageHeading,
    Submit,
} from "../components/UI";
import { roleLabels, type Shared } from "../types";
export default function Account() {
    const { auth } = usePage<Shared>().props;
    const form = useForm({
        current_password: "",
        password: "",
        password_confirmation: "",
    });
    return (
        <Layout title="Akun">
            <PageHeading
                title="Akun Anda"
                description="Informasi akses dan keamanan akun."
            />
            <section className="card max-w-2xl">
                <div className="student-card p-0! border-0! mb-7!">
                    <div className="avatar">
                        <ShieldCheck size={30} />
                    </div>
                    <div>
                        <h2>{auth.user?.name}</h2>
                        <p>{roleLabels[auth.role]}</p>
                    </div>
                </div>
                {auth.role !== "wali" ? (
                    <>
                        {auth.user?.must_change_password && (
                            <div className="alert amber">
                                <strong>
                                    Ganti password untuk melanjutkan.
                                </strong>
                                <p>
                                    Gunakan password baru yang berbeda dari
                                    password sementara.
                                </p>
                            </div>
                        )}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                form.post("/akun/password", {
                                    onSuccess: () => form.reset(),
                                });
                            }}
                        >
                            <h2 className="mb-5">Ganti password</h2>
                            <FormErrors errors={form.errors} />
                            <Field label="Password saat ini">
                                <input
                                    required
                                    type="password"
                                    autoComplete="current-password"
                                    value={form.data.current_password}
                                    onChange={(e) =>
                                        form.setData(
                                            "current_password",
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                            <Field
                                label="Password baru"
                                hint="Minimal 10 karakter, mengandung huruf dan angka."
                            >
                                <input
                                    required
                                    type="password"
                                    minLength={10}
                                    autoComplete="new-password"
                                    value={form.data.password}
                                    onChange={(e) =>
                                        form.setData("password", e.target.value)
                                    }
                                />
                            </Field>
                            <Field label="Konfirmasi password baru">
                                <input
                                    required
                                    type="password"
                                    autoComplete="new-password"
                                    value={form.data.password_confirmation}
                                    onChange={(e) =>
                                        form.setData(
                                            "password_confirmation",
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                            <Submit processing={form.processing}>
                                Ganti password
                            </Submit>
                        </form>
                    </>
                ) : (
                    <p className="muted">
                        Anda masuk menggunakan data Ananda. Untuk melihat anak
                        lain, keluar lalu masuk kembali dengan memilih kelas dan
                        nama anak tersebut. Hubungi admin jika data perlu
                        diperbaiki.
                    </p>
                )}
                <button
                    className="button secondary mt-7"
                    onClick={() => router.post("/keluar")}
                >
                    <LogOut size={17} />
                    Keluar dari akun
                </button>
            </section>
        </Layout>
    );
}
