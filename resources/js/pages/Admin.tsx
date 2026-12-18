import { useEffect, useState } from "react";
import { Link, router, useForm, usePage } from "@inertiajs/react";
import SchoolLogo from "../components/SchoolLogo";
import {
    Plus,
    Upload,
    Pencil,
    Search,
    X,
    UsersRound,
    CalendarDays,
    Clock3,
    LockKeyhole,
    KeyRound,
    Trash2,
    ArrowRight,
    ArrowRightLeft,
} from "lucide-react";
import {
    Badge,
    Empty,
    Field,
    FormErrors,
    Layout,
    Modal,
    PageHeading,
    Submit,
} from "../components/UI";
import {
    roleLabels,
    type Activity,
    type Group,
    type Period,
    type Role,
    type Student,
    type User,
    type Shared,
} from "../types";

interface Audit {
    id: number;
    user?: { name: string };
    action: string;
    subject: string;
    details: unknown;
    created_at: string;
}
interface Props {
    section: string;
    students: Student[];
    staff: User[];
    classes: Group[];
    halaqahs: Group[];
    periods: Period[];
    audits: Audit[];
}
export default function Admin(props: Props) {
    const { section, students, staff, classes, halaqahs, periods, audits } =
        props;
    const [modal, setModal] = useState<string | null>(null);
    const [editing, setEditing] = useState<Student | undefined>();
    const [editingStaff, setEditingStaff] = useState<User | undefined>();
    const [search, setSearch] = useState("");
    const titles: Record<string, [string, string]> = {
        murid: [
            "Data murid",
            "Kelola identitas santri dan hubungkan dengan kelas serta halaqohnya.",
        ],
        petugas: [
            "Musyrif & wali kelas",
            "Satu akun petugas dapat memiliki beberapa peran.",
        ],
        kelompok: [
            "Kelas & halaqoh",
            "Atur kelompok dan petugas pendamping santri.",
        ],
        periode: [
            "Periode & kegiatan",
            "Tentukan jadwal, peserta, kegiatan, dan masa simpan foto.",
        ],
        riwayat: [
            "Riwayat perubahan",
            "Catatan aktivitas penting. Hanya dapat diakses admin.",
        ],
        pengaturan: [
            "Pengaturan sekolah",
            "Atur logo yang tampil pada halaman login dan aplikasi.",
        ],
    };
    const [title, description] = titles[section] ?? titles.murid;
    return (
        <Layout title={title}>
            <PageHeading title={title} description={description}>
                {section === "murid" && (
                    <>
                        <button
                            className="button secondary compact"
                            onClick={() => setModal("import")}
                        >
                            <Upload size={17} />
                            Impor Excel
                        </button>
                        <button
                            className="button compact"
                            onClick={() => {
                                setEditing(undefined);
                                setModal("student");
                            }}
                        >
                            <Plus size={18} />
                            Tambah murid
                        </button>
                    </>
                )}
                {section === "petugas" && (
                    <button
                        className="button compact"
                        onClick={() => {
                            setEditingStaff(undefined);
                            setModal("staff");
                        }}
                    >
                        <Plus size={18} />
                        Tambah petugas
                    </button>
                )}
                {section === "kelompok" && (
                    <button
                        className="button compact"
                        onClick={() => setModal("group")}
                    >
                        <Plus size={18} />
                        Tambah kelompok
                    </button>
                )}
                {section === "periode" && (
                    <button
                        className="button compact"
                        onClick={() => setModal("period")}
                    >
                        <Plus size={18} />
                        Buat periode
                    </button>
                )}
            </PageHeading>
            {section === "pengaturan" && <SchoolSettings />}
            {section === "murid" && (
                <section className="card table-card">
                    <div className="table-toolbar">
                        <div>
                            <h2>Seluruh murid</h2>
                            <span className="muted text-sm">
                                {students.length} murid terdaftar
                            </span>
                        </div>
                        <div className="search-input">
                            <Search size={18} />
                            <input
                                aria-label="Cari murid"
                                placeholder="Cari nama atau nomor induk…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>Nama murid</th>
                                    <th>Nomor induk</th>
                                    <th>Kelas</th>
                                    <th>Halaqoh</th>
                                    <th>Status</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {students
                                    .filter((s) =>
                                        `${s.name} ${s.nis}`
                                            .toLowerCase()
                                            .includes(search.toLowerCase()),
                                    )
                                    .map((s) => (
                                        <tr key={s.id}>
                                            <td>
                                                <strong>{s.name}</strong>
                                            </td>
                                            <td>{s.nis}</td>
                                            <td>{s.school_class.name}</td>
                                            <td>{s.halaqah.name}</td>
                                            <td>
                                                <Badge
                                                    tone={
                                                        s.active
                                                            ? "green"
                                                            : "gray"
                                                    }
                                                >
                                                    {s.active
                                                        ? "Aktif"
                                                        : "Nonaktif"}
                                                </Badge>
                                            </td>
                                            <td>
                                                <button
                                                    className="text-link"
                                                    onClick={() => {
                                                        setEditing(s);
                                                        setModal("student");
                                                    }}
                                                >
                                                    <Pencil size={15} />
                                                    Ubah
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    </div>
                    {!students.length && (
                        <Empty title="Belum ada murid">
                            Tambahkan murid satu per satu atau impor melalui
                            Excel.
                        </Empty>
                    )}
                </section>
            )}
            {section === "petugas" && (
                <section className="card table-card">
                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>Nama petugas</th>
                                    <th>Username</th>
                                    <th>Peran</th>
                                    <th>Status</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {staff.map((s) => (
                                    <tr key={s.id}>
                                        <td>
                                            <strong>{s.name}</strong>
                                        </td>
                                        <td>{s.username}</td>
                                        <td>
                                            <div className="flex flex-wrap gap-1">
                                                {s.roles.map((r) => (
                                                    <Badge key={r}>
                                                        {roleLabels[r]}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </td>
                                        <td>
                                            {!s.active
                                                ? "Nonaktif"
                                                : s.must_change_password
                                                  ? "Wajib ganti password"
                                                  : "Aktif"}
                                        </td>
                                        <td>
                                            <button
                                                className="text-link"
                                                onClick={() => {
                                                    setEditingStaff(s);
                                                    setModal("staff");
                                                }}
                                            >
                                                <Pencil size={15} />
                                                Ubah
                                            </button>
                                            <button
                                                className="text-link ml-4"
                                                onClick={() => {
                                                    if (
                                                        confirm(
                                                            `Reset password ${s.name}? Semua sesi akun ini akan dikeluarkan.`,
                                                        )
                                                    )
                                                        router.post(
                                                            `/admin/petugas/${s.id}/reset`,
                                                        );
                                                }}
                                            >
                                                <KeyRound size={15} />
                                                Reset password
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
            {section === "kelompok" && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <section className="card">
                        <h2 className="mb-5">Kelas</h2>
                        {classes.map((c) => (
                            <Assignment
                                key={c.id}
                                group={c}
                                kind="class"
                                groups={classes}
                                students={students.filter(
                                    (s) => s.class_id === c.id,
                                )}
                                staff={staff.filter((s) =>
                                    s.roles.includes("wali_kelas"),
                                )}
                            />
                        ))}
                    </section>
                    <section className="card">
                        <h2 className="mb-5">Halaqoh</h2>
                        {halaqahs.map((h) => (
                            <Assignment
                                key={h.id}
                                group={h}
                                kind="halaqah"
                                groups={halaqahs}
                                students={students.filter(
                                    (s) => s.halaqah_id === h.id,
                                )}
                                staff={staff.filter((s) =>
                                    s.roles.includes("musyrif"),
                                )}
                            />
                        ))}
                    </section>
                    <div className="alert green lg:col-span-2">
                        <p>
                            Petugas yang ditugaskan langsung dapat mengakses
                            seluruh laporan kelas atau halaqoh tersebut,
                            termasuk laporan sebelumnya. Petugas lama tidak lagi
                            memiliki akses setelah penugasan dialihkan.
                        </p>
                    </div>
                </div>
            )}
            {section === "periode" && (
                <div className="space-y-6">
                    {periods.map((p) => (
                        <PeriodCard
                            key={p.id}
                            period={p}
                            students={students}
                            classes={classes}
                        />
                    ))}
                    {!periods.length && (
                        <section className="card">
                            <Empty title="Belum ada periode">
                                Buat periode pertama untuk mulai mengatur
                                kegiatan santri.
                            </Empty>
                        </section>
                    )}
                </div>
            )}
            {section === "riwayat" && (
                <section className="card table-card">
                    <div className="table-toolbar">
                        <h2>100 perubahan terbaru</h2>
                        <Badge tone="gray">Khusus admin</Badge>
                    </div>
                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>Waktu (WIB)</th>
                                    <th>Pelaku</th>
                                    <th>Tindakan</th>
                                    <th>Objek</th>
                                    <th>Rincian</th>
                                </tr>
                            </thead>
                            <tbody>
                                {audits.map((a) => (
                                    <tr key={a.id}>
                                        <td>
                                            {new Date(
                                                a.created_at,
                                            ).toLocaleString("id-ID", {
                                                timeZone: "Asia/Jakarta",
                                            })}
                                        </td>
                                        <td>{a.user?.name ?? "Sistem"}</td>
                                        <td>{a.action}</td>
                                        <td>{a.subject}</td>
                                        <td>
                                            <details>
                                                <summary className="text-link">
                                                    Lihat perubahan
                                                </summary>
                                                <pre className="audit-detail">
                                                    {JSON.stringify(
                                                        a.details,
                                                        null,
                                                        2,
                                                    )}
                                                </pre>
                                            </details>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
            {modal && (
                <Modal
                    title={
                        {
                            student: editing ? "Ubah murid" : "Tambah murid",
                            staff: editingStaff
                                ? "Ubah petugas"
                                : "Tambah petugas",
                            group: "Tambah kelas / halaqoh",
                            period: "Buat periode",
                            import: "Impor data murid",
                        }[modal] ?? ""
                    }
                    onClose={() => setModal(null)}
                >
                    {modal === "student" && (
                        <StudentForm
                            student={editing}
                            classes={classes}
                            halaqahs={halaqahs}
                            onDone={() => setModal(null)}
                        />
                    )}
                    {modal === "staff" && (
                        <StaffForm
                            staff={editingStaff}
                            onDone={() => setModal(null)}
                        />
                    )}
                    {modal === "group" && (
                        <GroupForm
                            staff={staff}
                            onDone={() => setModal(null)}
                        />
                    )}
                    {modal === "period" && (
                        <PeriodForm onDone={() => setModal(null)} />
                    )}
                    {modal === "import" && (
                        <ImportForm onDone={() => setModal(null)} />
                    )}
                </Modal>
            )}
        </Layout>
    );
}
function StudentForm({
    student,
    classes,
    halaqahs,
    onDone,
}: {
    student?: Student;
    classes: Group[];
    halaqahs: Group[];
    onDone: () => void;
}) {
    const f = useForm({
        nis: student?.nis ?? "",
        name: student?.name ?? "",
        birth_date: student?.birth_date ?? "",
        gender: student?.gender ?? "",
        class_id: String(student?.class_id ?? ""),
        halaqah_id: String(student?.halaqah_id ?? ""),
        active: student?.active ?? true,
    });
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                const options = { onSuccess: onDone };
                if (student) f.put(`/admin/murid/${student.id}`, options);
                else f.post("/admin/murid", options);
            }}
        >
            <FormErrors errors={f.errors} />
            <div className="form-grid">
                <Field label="Nomor induk siswa *">
                    <input
                        required
                        maxLength={50}
                        value={f.data.nis}
                        onChange={(e) => f.setData("nis", e.target.value)}
                    />
                </Field>
                <Field label="Nama lengkap *">
                    <input
                        required
                        value={f.data.name}
                        onChange={(e) => f.setData("name", e.target.value)}
                    />
                </Field>
            </div>
            <Field
                label="Tanggal lahir *"
                hint="Password wali mengikuti tanggal lahir siswa dalam format DDMMYYYY."
            >
                <input
                    required
                    type="date"
                    value={f.data.birth_date}
                    onChange={(e) => f.setData("birth_date", e.target.value)}
                />
            </Field>
            <Field label="Jenis kelamin">
                <select
                    aria-label="Jenis kelamin"
                    value={f.data.gender}
                    onChange={(e) => f.setData("gender", e.target.value)}
                >
                    <option value="">Jenis kelamin belum diatur</option>
                    <option value="male">Laki-laki</option>
                    <option value="female">Perempuan</option>
                </select>
            </Field>
            <Field label="Kelas *">
                <select
                    required
                    value={f.data.class_id}
                    onChange={(e) => f.setData("class_id", e.target.value)}
                >
                    <option value="">Pilih kelas</option>
                    {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.name}
                        </option>
                    ))}
                </select>
            </Field>
            <Field label="Halaqoh *">
                <select
                    required
                    value={f.data.halaqah_id}
                    onChange={(e) => f.setData("halaqah_id", e.target.value)}
                >
                    <option value="">Pilih halaqoh</option>
                    {halaqahs.map((h) => (
                        <option key={h.id} value={h.id}>
                            {h.name}
                        </option>
                    ))}
                </select>
            </Field>
            <label className="checkbox-label mb-6">
                <input
                    type="checkbox"
                    checked={f.data.active}
                    onChange={(e) => f.setData("active", e.target.checked)}
                />
                Santri aktif
            </label>
            <Submit processing={f.processing}>Simpan murid</Submit>
        </form>
    );
}
function StaffForm({ staff, onDone }: { staff?: User; onDone: () => void }) {
    const f = useForm({
        name: staff?.name ?? "",
        username: staff?.username ?? "",
        roles: staff?.roles ?? (["musyrif"] as Role[]),
        active: staff?.active ?? true,
    });
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                if (staff) {
                    f.put(`/admin/petugas/${staff.id}`, { onSuccess: onDone });
                } else {
                    f.post("/admin/petugas", { onSuccess: onDone });
                }
            }}
        >
            <FormErrors errors={f.errors} />
            <Field label="Nama lengkap">
                <input
                    required
                    value={f.data.name}
                    onChange={(e) => f.setData("name", e.target.value)}
                />
            </Field>
            <Field label="Username">
                <input
                    required
                    pattern="[A-Za-z0-9_-]+"
                    value={f.data.username}
                    onChange={(e) => f.setData("username", e.target.value)}
                />
            </Field>
            <fieldset className="mb-6">
                <legend className="field-label mb-3">
                    Peran (boleh lebih dari satu)
                </legend>
                {(["musyrif", "wali_kelas", "admin"] as Role[]).map((r) => (
                    <label key={r} className="checkbox-label mb-3">
                        <input
                            type="checkbox"
                            checked={f.data.roles.includes(r)}
                            onChange={(e) =>
                                f.setData(
                                    "roles",
                                    e.target.checked
                                        ? [...f.data.roles, r]
                                        : f.data.roles.filter((x) => x !== r),
                                )
                            }
                        />
                        {roleLabels[r]}
                    </label>
                ))}
            </fieldset>
            {staff && (
                <label className="checkbox-label mb-4">
                    <input
                        type="checkbox"
                        checked={f.data.active}
                        onChange={(e) => f.setData("active", e.target.checked)}
                    />
                    Akun aktif
                </label>
            )}
            {staff && !f.data.active && (
                <p className="alert amber text-sm">
                    Akun tidak dapat masuk dan seluruh sesi akan dikeluarkan.
                    Penugasan kelas dan halaqoh tetap tersimpan; pindahkan
                    penugasan jika diperlukan.
                </p>
            )}
            {staff ? (
                <p className="alert green text-sm">
                    Password tetap sama. Jika peran diubah, sesi lain akun ini
                    akan dikeluarkan dan petugas perlu masuk kembali.
                </p>
            ) : (
                <p className="alert green text-sm">
                    Sistem membuat password sementara. Pengguna wajib
                    menggantinya saat pertama masuk.
                </p>
            )}
            <Submit processing={f.processing}>
                {staff ? "Simpan perubahan" : "Buat akun"}
            </Submit>
        </form>
    );
}
function GroupForm({
    staff,
    group,
    kind = "class",
    onDone,
}: {
    staff: User[];
    group?: Group;
    kind?: string;
    onDone: () => void;
}) {
    const f = useForm({
        kind,
        name: group?.name ?? "",
        staff_id: String(
            (kind === "class" ? group?.teacher_id : group?.musyrif_id) ?? "",
        ),
        second_staff_id: String(group?.second_musyrif_id ?? ""),
    });
    const eligibleStaff = staff.filter((s) =>
        s.roles.includes(f.data.kind === "class" ? "wali_kelas" : "musyrif"),
    );
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                if (group) {
                    f.put(`/admin/kelompok/${kind}/${group.id}`, {
                        preserveScroll: true,
                        onSuccess: onDone,
                    });
                } else {
                    f.post("/admin/kelompok", { onSuccess: onDone });
                }
            }}
        >
            <FormErrors errors={f.errors} />
            {!group && (
                <Field label="Jenis kelompok">
                    <select
                        value={f.data.kind}
                        onChange={(e) =>
                            f.setData({
                                ...f.data,
                                kind: e.target.value,
                                staff_id: "",
                                second_staff_id: "",
                            })
                        }
                    >
                        <option value="class">Kelas</option>
                        <option value="halaqah">Halaqoh</option>
                    </select>
                </Field>
            )}
            <Field label="Nama kelompok">
                <input
                    required
                    value={f.data.name}
                    onChange={(e) => f.setData("name", e.target.value)}
                />
            </Field>
            <Field
                label={
                    f.data.kind === "class" ? "Wali kelas" : "Musyrif pertama"
                }
            >
                <select
                    value={f.data.staff_id}
                    onChange={(e) =>
                        f.setData({
                            ...f.data,
                            staff_id: e.target.value,
                            second_staff_id:
                                !e.target.value ||
                                e.target.value === f.data.second_staff_id
                                    ? ""
                                    : f.data.second_staff_id,
                        })
                    }
                >
                    <option value="">Belum ditugaskan</option>
                    {eligibleStaff.map((s) => (
                        <option
                            key={s.id}
                            value={s.id}
                            disabled={
                                !s.active && String(s.id) !== f.data.staff_id
                            }
                        >
                            {s.name}
                            {!s.active ? " (nonaktif)" : ""}
                        </option>
                    ))}
                </select>
            </Field>
            {f.data.kind === "halaqah" && (
                <Field
                    label="Musyrif kedua (opsional)"
                    hint="Satu halaqoh dapat diampu maksimal dua musyrif. Keduanya memiliki akses laporan dan tinjauan yang sama."
                >
                    <select
                        value={f.data.second_staff_id}
                        onChange={(e) =>
                            f.setData("second_staff_id", e.target.value)
                        }
                        disabled={!f.data.staff_id}
                    >
                        <option value="">Tanpa musyrif kedua</option>
                        {eligibleStaff.map((s) => (
                            <option
                                key={s.id}
                                value={s.id}
                                disabled={
                                    String(s.id) === f.data.staff_id ||
                                    (!s.active &&
                                        String(s.id) !== f.data.second_staff_id)
                                }
                            >
                                {s.name}
                                {!s.active ? " (nonaktif)" : ""}
                            </option>
                        ))}
                    </select>
                </Field>
            )}
            <Submit processing={f.processing}>
                {group ? "Simpan perubahan" : "Simpan kelompok"}
            </Submit>
        </form>
    );
}
function Assignment({
    group,
    kind,
    staff,
    groups,
    students,
}: {
    group: Group;
    kind: string;
    staff: User[];
    groups: Group[];
    students: Student[];
}) {
    const [editing, setEditing] = useState(false);
    const [action, setAction] = useState<"move" | "delete" | null>(null);
    const groupLabel = kind === "class" ? "kelas" : "halaqoh";
    const assignedStaff =
        kind === "class"
            ? [group.teacher]
            : [group.musyrif, group.second_musyrif];
    return (
        <section
            className="assignment-row"
            aria-label={`${kind === "class" ? "Kelas" : "Halaqoh"} ${group.name}`}
        >
            <div className="flex items-start justify-between gap-4">
                <div>
                    <strong>{group.name}</strong>
                    <p className="mt-1 text-sm text-muted">
                        {students.length} santri
                    </p>
                    <div className="mt-2 space-y-1 text-sm text-muted">
                        {assignedStaff.some(Boolean) ? (
                            assignedStaff.map(
                                (s) =>
                                    s && (
                                        <p key={s.id}>
                                            {s.name}
                                            {!s.active ? " (nonaktif)" : ""}
                                        </p>
                                    ),
                            )
                        ) : (
                            <p>Belum ditugaskan</p>
                        )}
                    </div>
                </div>
                <button
                    type="button"
                    className="text-link"
                    aria-label={`Ubah ${group.name}`}
                    onClick={() => setEditing(true)}
                >
                    <Pencil size={15} /> Ubah
                </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
                <button
                    type="button"
                    className="text-link"
                    aria-label={`Pindahkan santri dari ${group.name}`}
                    onClick={() => setAction("move")}
                >
                    <ArrowRightLeft size={15} /> Pindahkan santri
                </button>
                <button
                    type="button"
                    className="text-link"
                    aria-label={`Hapus ${group.name}`}
                    onClick={() => setAction("delete")}
                >
                    <Trash2 size={15} /> Hapus
                </button>
            </div>
            {editing && (
                <Modal
                    title={kind === "class" ? "Ubah kelas" : "Ubah halaqoh"}
                    onClose={() => setEditing(false)}
                >
                    <GroupForm
                        staff={staff}
                        group={group}
                        kind={kind}
                        onDone={() => setEditing(false)}
                    />
                </Modal>
            )}
            {action && (
                <Modal
                    title={
                        action === "move"
                            ? `Pindahkan santri dari ${group.name}`
                            : `Hapus ${groupLabel}`
                    }
                    onClose={() => setAction(null)}
                >
                    {action === "move" ? (
                        <GroupTransferForm
                            group={group}
                            kind={kind}
                            groups={groups}
                            students={students}
                            onDone={() => setAction(null)}
                        />
                    ) : (
                        <GroupDeleteForm
                            group={group}
                            kind={kind}
                            memberCount={students.length}
                            onDone={() => setAction(null)}
                        />
                    )}
                </Modal>
            )}
        </section>
    );
}

function GroupDeleteForm({
    group,
    kind,
    memberCount,
    onDone,
}: {
    group: Group;
    kind: string;
    memberCount: number;
    onDone: () => void;
}) {
    const f = useForm({});
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                f.delete(`/admin/kelompok/${kind}/${group.id}`, {
                    preserveScroll: true,
                    onSuccess: onDone,
                });
            }}
        >
            <FormErrors errors={f.errors} />
            <p className="mb-4">
                Hapus <strong>{group.name}</strong>?
            </p>
            <p className="alert amber text-sm mb-5">
                {memberCount > 0
                    ? `Kelompok ini masih memiliki ${memberCount} santri. Pindahkan santrinya terlebih dahulu.`
                    : "Hanya kelompok tanpa santri dan tanpa riwayat penempatan atau jurnal yang dapat dihapus. Penghapusan tidak dapat dibatalkan."}
            </p>
            <div className="flex flex-wrap gap-3">
                <button
                    type="button"
                    className="button secondary"
                    onClick={onDone}
                >
                    Batal
                </button>
                <button
                    type="submit"
                    className="button"
                    disabled={f.processing || memberCount > 0}
                >
                    {f.processing ? "Menghapus…" : "Hapus kelompok"}
                </button>
            </div>
        </form>
    );
}

function GroupTransferForm({
    group,
    kind,
    groups,
    students,
    onDone,
}: {
    group: Group;
    kind: string;
    groups: Group[];
    students: Student[];
    onDone: () => void;
}) {
    const destinations = groups.filter(
        (destination) => destination.id !== group.id,
    );
    const f = useForm({
        target_id: "",
        student_ids: students.map((s) => s.id),
    });
    if (!students.length) {
        return (
            <p className="alert amber">
                Belum ada santri dalam kelompok ini untuk dipindahkan.
            </p>
        );
    }
    if (!destinations.length) {
        return (
            <p className="alert amber">
                Tambahkan {kind === "class" ? "kelas" : "halaqoh"} tujuan
                melalui Tambah kelompok terlebih dahulu.
            </p>
        );
    }
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                f.post(`/admin/kelompok/${kind}/${group.id}/pindah`, {
                    preserveScroll: true,
                    onSuccess: onDone,
                });
            }}
        >
            <FormErrors errors={f.errors} />
            <Field label={kind === "class" ? "Kelas tujuan" : "Halaqoh tujuan"}>
                <select
                    required
                    value={f.data.target_id}
                    onChange={(e) => f.setData("target_id", e.target.value)}
                >
                    <option value="">Pilih kelompok tujuan</option>
                    {destinations.map((destination) => (
                        <option key={destination.id} value={destination.id}>
                            {destination.name}
                        </option>
                    ))}
                </select>
            </Field>
            <fieldset className="mb-5">
                <legend className="field-label mb-3">
                    Pilih santri ({f.data.student_ids.length}/{students.length})
                </legend>
                <label className="checkbox-label mb-3">
                    <input
                        type="checkbox"
                        checked={f.data.student_ids.length === students.length}
                        onChange={(e) =>
                            f.setData(
                                "student_ids",
                                e.target.checked
                                    ? students.map((s) => s.id)
                                    : [],
                            )
                        }
                    />
                    Pilih semua santri
                </label>
                <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border p-3">
                    {students.map((s) => (
                        <label key={s.id} className="checkbox-label">
                            <input
                                type="checkbox"
                                checked={f.data.student_ids.includes(s.id)}
                                onChange={(e) =>
                                    f.setData(
                                        "student_ids",
                                        e.target.checked
                                            ? [...f.data.student_ids, s.id]
                                            : f.data.student_ids.filter(
                                                  (id) => id !== s.id,
                                              ),
                                    )
                                }
                            />
                            {s.name}
                            {!s.active ? " (nonaktif)" : ""}
                        </label>
                    ))}
                </div>
            </fieldset>
            <p className="alert amber text-sm mb-5">
                Riwayat jurnal tetap pada kelompok asal. Jika jurnal hari ini
                sudah terbentuk, kelompok tujuan berlaku untuk jurnal
                berikutnya. Akun dan password wali tetap sama.
            </p>
            <div className="flex flex-wrap gap-3">
                <button
                    type="button"
                    className="button secondary"
                    onClick={onDone}
                >
                    Batal
                </button>
                <button
                    type="submit"
                    className="button"
                    disabled={
                        f.processing ||
                        !f.data.target_id ||
                        !f.data.student_ids.length
                    }
                >
                    {f.processing
                        ? "Memindahkan…"
                        : `Pindahkan ${f.data.student_ids.length} santri`}
                </button>
            </div>
        </form>
    );
}
function PeriodForm({ onDone }: { onDone: () => void }) {
    const f = useForm({
        name: "",
        start_date: "",
        end_date: "",
        retention_days: 365,
    });
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                f.post("/admin/periode", { onSuccess: onDone });
            }}
        >
            <FormErrors errors={f.errors} />
            <Field label="Nama periode">
                <input
                    required
                    placeholder="Contoh: Liburan semester ganjil"
                    value={f.data.name}
                    onChange={(e) => f.setData("name", e.target.value)}
                />
            </Field>
            <div className="form-grid">
                <Field label="Tanggal mulai">
                    <input
                        required
                        type="date"
                        value={f.data.start_date}
                        onChange={(e) =>
                            f.setData("start_date", e.target.value)
                        }
                    />
                </Field>
                <Field label="Tanggal akhir">
                    <input
                        required
                        type="date"
                        min={f.data.start_date}
                        value={f.data.end_date}
                        onChange={(e) => f.setData("end_date", e.target.value)}
                    />
                </Field>
            </div>
            <Field
                label="Masa simpan foto (hari setelah akhir periode)"
                hint="Admin diberi tahu tujuh hari sebelum foto dihapus. Tanpa backup otomatis."
            >
                <input
                    required
                    type="number"
                    min={7}
                    max={3650}
                    value={f.data.retention_days}
                    onChange={(e) =>
                        f.setData("retention_days", Number(e.target.value))
                    }
                />
            </Field>
            <p className="alert green text-sm">
                Kegiatan awal mengikuti PRD. Atur sebelum tanggal mulai;
                kegiatan dikunci setelah periode dimulai.
            </p>
            <Submit processing={f.processing}>Buat periode</Submit>
        </form>
    );
}
function PeriodCard({
    period,
    students,
    classes,
}: {
    period: Period;
    students: Student[];
    classes: Group[];
}) {
    const [tab, setTab] = useState("participants");
    const [adding, setAdding] = useState(false);
    const [editingActivity, setEditingActivity] = useState<
        Activity | undefined
    >();
    const [schedulingActivity, setSchedulingActivity] = useState<Activity>();
    const enroll = useForm({
        mode: "all",
        class_id: "",
        student_ids: [] as number[],
    });
    const retention = useForm({ retention_days: period.retention_days });
    return (
        <section className="card">
            <div className="section-heading">
                <div>
                    <h2>{period.name}</h2>
                    <p className="muted text-sm mt-1">
                        {period.start_date} — {period.end_date} ·{" "}
                        {period.enrollments.length} peserta
                    </p>
                </div>
                <Badge tone={period.started ? "green" : "gray"}>
                    {period.started ? "Sudah dimulai" : "Terjadwal"}
                </Badge>
            </div>
            <div className="period-tabs">
                {[
                    ["participants", "Peserta"],
                    ["activities", "Daftar kegiatan"],
                    ["retention", "Penyimpanan foto"],
                ].map(([value, label]) => (
                    <button
                        key={value}
                        className={tab === value ? "active" : ""}
                        onClick={() => setTab(value)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {tab === "participants" && (
                <>
                    <form
                        className="enroll-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            enroll.post(`/admin/periode/${period.id}/peserta`, {
                                preserveScroll: true,
                            });
                        }}
                    >
                        <FormErrors errors={enroll.errors} />
                        <div className="flex flex-wrap items-end gap-3">
                            <Field label="Tambah peserta">
                                <select
                                    value={enroll.data.mode}
                                    onChange={(e) =>
                                        enroll.setData("mode", e.target.value)
                                    }
                                >
                                    <option value="all">
                                        Seluruh santri aktif
                                    </option>
                                    <option value="class">
                                        Berdasarkan kelas
                                    </option>
                                    <option value="individual">
                                        Pilih santri
                                    </option>
                                </select>
                            </Field>
                            {enroll.data.mode === "class" && (
                                <Field label="Kelas">
                                    <select
                                        required
                                        value={enroll.data.class_id}
                                        onChange={(e) =>
                                            enroll.setData(
                                                "class_id",
                                                e.target.value,
                                            )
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
                            )}
                            {enroll.data.mode === "individual" && (
                                <Field label="Santri (bisa lebih dari satu)">
                                    <select
                                        multiple
                                        required
                                        value={enroll.data.student_ids.map(
                                            String,
                                        )}
                                        onChange={(e) =>
                                            enroll.setData(
                                                "student_ids",
                                                [
                                                    ...e.target.selectedOptions,
                                                ].map((o) => Number(o.value)),
                                            )
                                        }
                                    >
                                        {students
                                            .filter((s) => s.active)
                                            .map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name}
                                                </option>
                                            ))}
                                    </select>
                                </Field>
                            )}
                            <button
                                className="button compact mb-5"
                                disabled={enroll.processing}
                            >
                                <Plus size={16} />
                                Tambahkan
                            </button>
                        </div>
                    </form>
                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>Santri</th>
                                    <th>Bergabung</th>
                                    <th>Status</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {period.enrollments.map((e) => (
                                    <tr key={e.id}>
                                        <td>{e.student.name}</td>
                                        <td>{e.joined_on.slice(0, 10)}</td>
                                        <td>
                                            <Badge
                                                tone={
                                                    e.left_on ? "gray" : "green"
                                                }
                                            >
                                                {e.left_on
                                                    ? `Keluar ${e.left_on.slice(0, 10)}`
                                                    : "Aktif"}
                                            </Badge>
                                        </td>
                                        <td>
                                            {!e.left_on && (
                                                <button
                                                    className="text-link text-sm"
                                                    onClick={() => {
                                                        if (
                                                            confirm(
                                                                `Hentikan kewajiban ${e.student.name} sejak hari ini?`,
                                                            )
                                                        )
                                                            router.post(
                                                                `/admin/peserta/${e.id}/keluar`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            );
                                                    }}
                                                >
                                                    Keluarkan
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {!period.enrollments.length && (
                        <p className="muted py-5">
                            Belum ada peserta. Pilih peserta di atas.
                        </p>
                    )}
                </>
            )}
            {tab === "activities" && (
                <>
                    {period.started && (
                        <div className="alert green">
                            <LockKeyhole size={18} />
                            <p>
                                Daftar kegiatan dikunci setelah periode dimulai.
                            </p>
                        </div>
                    )}
                    <div className="activity-admin-list">
                        {period.activities.map((a) => (
                            <div key={a.id}>
                                <span>
                                    <strong>{a.name}</strong>
                                    <small>
                                        {a.category} ·{" "}
                                        {a.weekdays.length === 7
                                            ? "Setiap hari"
                                            : a.weekdays
                                                  .map(
                                                      (d) =>
                                                          [
                                                              "",
                                                              "Sen",
                                                              "Sel",
                                                              "Rab",
                                                              "Kam",
                                                              "Jum",
                                                              "Sab",
                                                              "Min",
                                                          ][d],
                                                  )
                                                  .join(", ")}
                                    </small>
                                    <small>
                                        {a.follows_prayer &&
                                            `Mengikuti jam ${a.follows_prayer} · `}
                                        {a.opens_at
                                            ? `Bisa diisi mulai ${a.opens_at} WIB`
                                            : "Tanpa batas jam buka"}
                                    </small>
                                </span>
                                {!a.follows_prayer && (
                                    <button
                                        className="icon-button"
                                        aria-label={`Atur jam ${a.name}`}
                                        title="Atur jam buka pengisian"
                                        onClick={() => setSchedulingActivity(a)}
                                    >
                                        <Clock3 size={17} />
                                    </button>
                                )}
                                {!period.started && (
                                    <button
                                        className="icon-button"
                                        aria-label={`Ubah ${a.name}`}
                                        onClick={() => {
                                            setEditingActivity(a);
                                            setAdding(true);
                                        }}
                                    >
                                        <Pencil size={16} />
                                    </button>
                                )}
                                {!period.started && (
                                    <button
                                        className="icon-button"
                                        aria-label={`Hapus ${a.name}`}
                                        onClick={() =>
                                            router.delete(
                                                `/admin/periode/${period.id}/kegiatan/${a.id}`,
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                    <p className="muted text-sm mt-3">
                        Jam buka memakai WIB dan dapat diubah meskipun periode
                        sudah dimulai. Jawaban yang sudah tersimpan tetap
                        dipertahankan.
                    </p>
                    {schedulingActivity && (
                        <Modal
                            title={`Jam buka ${schedulingActivity.name}`}
                            onClose={() => setSchedulingActivity(undefined)}
                        >
                            <ActivityTimeForm
                                period={period}
                                activity={schedulingActivity}
                                onDone={() => setSchedulingActivity(undefined)}
                            />
                        </Modal>
                    )}
                    {!period.started && (
                        <button
                            className="button secondary compact mt-5"
                            onClick={() => {
                                setEditingActivity(undefined);
                                setAdding(true);
                            }}
                        >
                            <Plus size={17} />
                            Tambah kegiatan
                        </button>
                    )}
                    {adding && (
                        <Modal
                            title="Tambah kegiatan"
                            onClose={() => setAdding(false)}
                        >
                            <ActivityForm
                                period={period}
                                activity={editingActivity}
                                onDone={() => setAdding(false)}
                            />
                        </Modal>
                    )}
                </>
            )}
            {tab === "retention" && (
                <form
                    className="max-w-xl"
                    onSubmit={(e) => {
                        e.preventDefault();
                        retention.put(`/admin/periode/${period.id}/retensi`, {
                            preserveScroll: true,
                        });
                    }}
                >
                    <FormErrors errors={retention.errors} />
                    <Field label="Masa simpan foto (hari setelah akhir periode)">
                        <input
                            required
                            type="number"
                            min={7}
                            max={3650}
                            value={retention.data.retention_days}
                            onChange={(e) =>
                                retention.setData(
                                    "retention_days",
                                    Number(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <div className="alert amber">
                        <p>
                            Foto dihapus tanpa backup otomatis setelah masa
                            simpan berakhir. Peringatan muncul tujuh hari
                            sebelumnya. Status kelengkapan dan tinjauan laporan
                            tetap dipertahankan.
                        </p>
                    </div>
                    <Submit processing={retention.processing}>
                        Simpan masa simpan
                    </Submit>
                </form>
            )}
        </section>
    );
}
function ActivityTimeForm({
    period,
    activity,
    onDone,
}: {
    period: Period;
    activity: Activity;
    onDone: () => void;
}) {
    const form = useForm({ opens_at: activity.opens_at ?? "" });
    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                form.put(
                    `/admin/periode/${period.id}/kegiatan/${activity.id}/jam`,
                    { preserveScroll: true, onSuccess: onDone },
                );
            }}
        >
            <FormErrors errors={form.errors} />
            <Field
                label="Jam mulai pengisian (WIB)"
                hint="Kosongkan untuk mengizinkan pengisian sejak awal hari."
            >
                <input
                    type="time"
                    value={form.data.opens_at}
                    onChange={(event) =>
                        form.setData("opens_at", event.target.value)
                    }
                />
            </Field>
            <p className="muted text-sm mb-5">
                Sebelum jam ini, kedua pilihan jawaban dikunci. Setelah terbuka,
                kegiatan tetap bisa diisi hingga tenggat jurnal.
            </p>
            <div className="flex flex-wrap gap-3">
                <Submit processing={form.processing}>Simpan jam buka</Submit>
                <button
                    type="button"
                    className="button secondary"
                    disabled={form.processing}
                    onClick={() => form.setData("opens_at", "")}
                >
                    Tanpa batas jam
                </button>
            </div>
        </form>
    );
}
function ActivityForm({
    period,
    activity,
    onDone,
}: {
    period: Period;
    activity?: Activity;
    onDone: () => void;
}) {
    const f = useForm({
        name: activity?.name ?? "",
        category: activity?.category ?? "Shalat",
        weekdays: activity?.weekdays ?? [1, 2, 3, 4, 5, 6, 7],
    });
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                activity
                    ? f.put(
                          `/admin/periode/${period.id}/kegiatan/${activity.id}`,
                          { onSuccess: onDone, preserveScroll: true },
                      )
                    : f.post(`/admin/periode/${period.id}/kegiatan`, {
                          onSuccess: onDone,
                          preserveScroll: true,
                      });
            }}
        >
            <FormErrors errors={f.errors} />
            <Field label="Nama kegiatan">
                <input
                    required
                    value={f.data.name}
                    onChange={(e) => f.setData("name", e.target.value)}
                />
            </Field>
            <Field label="Kelompok">
                <select
                    value={f.data.category}
                    onChange={(e) => f.setData("category", e.target.value)}
                >
                    {[
                        "Shalat",
                        "Murojaah",
                        "Shaum sunnah",
                        "Tugas di rumah",
                    ].map((c) => (
                        <option key={c}>{c}</option>
                    ))}
                </select>
            </Field>
            <fieldset className="mb-6">
                <legend className="field-label mb-3">Hari berlaku</legend>
                <div className="flex flex-wrap gap-4">
                    {[
                        "Senin",
                        "Selasa",
                        "Rabu",
                        "Kamis",
                        "Jumat",
                        "Sabtu",
                        "Minggu",
                    ].map((day, i) => (
                        <label className="checkbox-label" key={day}>
                            <input
                                type="checkbox"
                                checked={f.data.weekdays.includes(i + 1)}
                                onChange={(e) =>
                                    f.setData(
                                        "weekdays",
                                        e.target.checked
                                            ? [...f.data.weekdays, i + 1]
                                            : f.data.weekdays.filter(
                                                  (d) => d !== i + 1,
                                              ),
                                    )
                                }
                            />
                            {day}
                        </label>
                    ))}
                </div>
            </fieldset>
            <Submit processing={f.processing}>Tambah kegiatan</Submit>
        </form>
    );
}
function ImportForm({ onDone }: { onDone: () => void }) {
    const f = useForm({ file: null as File | null });
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                f.post("/admin/impor", {
                    forceFormData: true,
                    onSuccess: onDone,
                });
            }}
        >
            <FormErrors errors={f.errors} />
            <p className="muted mb-4">
                Gunakan file .xlsx dengan kolom berikut pada baris pertama.
                Kelas dan halaqoh harus sudah dibuat.
            </p>
            <code className="import-columns">
                nis | nama | tanggal_lahir | kelas | halaqoh
            </code>
            <p className="muted text-sm my-4">
                Tanggal lahir berupa teks YYYY-MM-DD, misalnya 2013-03-15.
                Maksimal 5 MB dan 1.000 baris. NIS yang sama memperbarui data
                santri. Jika satu baris gagal, seluruh impor dibatalkan.
            </p>
            <Field label="File Excel">
                <input
                    required
                    type="file"
                    accept=".xlsx"
                    onChange={(e) =>
                        f.setData("file", e.target.files?.[0] ?? null)
                    }
                />
            </Field>
            <Submit processing={f.processing}>Impor data</Submit>
        </form>
    );
}

function SchoolSettings() {
    const { school } = usePage<Shared>().props;
    const form = useForm({ logo: null as File | null });
    const [preview, setPreview] = useState<string | null>(null);
    useEffect(() => {
        if (!form.data.logo) {
            setPreview(null);
            return;
        }
        const url = URL.createObjectURL(form.data.logo);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [form.data.logo]);
    return (
        <section className="card max-w-2xl">
            <h2>Logo sekolah</h2>
            <p className="muted mt-2 mb-6">
                Logo digunakan pada halaman login dan menu aplikasi. Akses
                petugas dengan 5 klik logo tetap berfungsi.
            </p>
            <div className="flex items-center gap-5 mb-7">
                {preview ? (
                    <img
                        src={preview}
                        alt="Pratinjau logo baru"
                        className="h-24 w-24 object-contain rounded-xl border border-green-100 bg-white p-2"
                    />
                ) : (
                    <SchoolLogo className="h-24! w-24! text-3xl!" />
                )}
                <div>
                    <h3>MBS Kampung Sawah</h3>
                    <p className="muted text-sm mt-1">
                        {preview
                            ? "Pratinjau logo yang akan diunggah"
                            : school.logo_url
                              ? "Logo sekolah saat ini"
                              : "Logo bawaan aplikasi"}
                    </p>
                </div>
            </div>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post("/admin/logo", {
                        forceFormData: true,
                        preserveScroll: true,
                        onSuccess: () => form.reset(),
                    });
                }}
            >
                <FormErrors errors={form.errors} />
                <Field
                    label="Pilih logo sekolah"
                    hint="PNG, JPEG, atau WebP. Maksimal 2 MB. PNG transparan disarankan."
                >
                    <input
                        key={school.logo_url ?? "default"}
                        required
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(event) =>
                            form.setData(
                                "logo",
                                event.target.files?.[0] ?? null,
                            )
                        }
                    />
                </Field>
                {form.progress && (
                    <p className="muted text-sm mb-3">
                        Mengunggah {form.progress.percentage}%
                    </p>
                )}
                <div className="flex flex-wrap items-center gap-4">
                    <Submit processing={form.processing}>Simpan logo</Submit>
                    {school.logo_url && (
                        <button
                            type="button"
                            className="text-link text-sm"
                            disabled={form.processing}
                            onClick={() => {
                                if (
                                    confirm(
                                        "Gunakan kembali logo bawaan aplikasi?",
                                    )
                                )
                                    router.delete("/admin/logo", {
                                        preserveScroll: true,
                                    });
                            }}
                        >
                            Gunakan logo bawaan
                        </button>
                    )}
                </div>
            </form>
        </section>
    );
}
