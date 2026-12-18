import { Link } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import { Badge, Empty } from "./UI";
import type { StudentReportSummary } from "../types";

export default function StudentAttentionList({
    students,
}: {
    students: StudentReportSummary[];
}) {
    const attention = students
        .filter((student) => student.attention.total > 0)
        .sort(
            (a, b) =>
                b.attention.total - a.attention.total ||
                (a.attention.first_date ?? "").localeCompare(
                    b.attention.first_date ?? "",
                ) ||
                a.name.localeCompare(b.name, "id-ID"),
        );

    return (
        <section className="card" aria-label="Siswa perlu perhatian">
            <div className="section-heading mb-4">
                <div>
                    <h2>Siswa perlu perhatian</h2>
                    <p className="muted text-sm mt-2">
                        Laporan hari sebelumnya yang belum dikirim atau masih
                        perlu koreksi, sesuai filter di atas. Isian hari ini
                        tidak dihitung.
                    </p>
                </div>
            </div>
            <p className="muted text-sm mb-4" role="status">
                {attention.length} siswa perlu tindak lanjut. Jumlah hari
                terbanyak ditampilkan lebih dahulu.
            </p>
            {!attention.length ? (
                <Empty title="Tidak ada siswa perlu perhatian">
                    Tidak ada laporan hari sebelumnya yang belum dikirim atau
                    masih perlu koreksi sesuai filter yang dipilih.
                </Empty>
            ) : (
                <ul
                    className="space-y-4"
                    aria-label="Daftar siswa perlu perhatian"
                >
                    {attention.map((student) => (
                        <li
                            key={student.id}
                            className="rounded-lg border border-slate-200 p-4"
                        >
                            <article className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <h3>{student.name}</h3>
                                    <p className="muted text-sm mt-1">
                                        {student.class_names.join(", ")} · NIS{" "}
                                        {student.nis}
                                    </p>
                                    <div className="flex flex-wrap gap-2 mt-3">
                                        <Badge tone="amber">
                                            {student.attention.total} hari perlu
                                            perhatian
                                        </Badge>
                                        {student.attention.unsent > 0 && (
                                            <span className="text-sm">
                                                {student.attention.unsent} hari
                                                belum dikirim
                                            </span>
                                        )}
                                        {student.attention.corrections > 0 && (
                                            <span className="text-sm">
                                                {student.attention.corrections}{" "}
                                                hari perlu koreksi
                                            </span>
                                        )}
                                    </div>
                                    {student.attention.first_date && (
                                        <p className="muted text-sm mt-2">
                                            Laporan pertama:{" "}
                                            {new Date(
                                                `${student.attention.first_date}T00:00:00+07:00`,
                                            ).toLocaleDateString("id-ID", {
                                                day: "numeric",
                                                month: "long",
                                                year: "numeric",
                                                timeZone: "Asia/Jakarta",
                                            })}
                                        </p>
                                    )}
                                </div>
                                <Link
                                    className="button secondary compact self-start sm:self-auto shrink-0"
                                    href={`/laporan/${student.attention.journal_id}`}
                                    aria-label={`Lihat rincian perhatian ${student.name}`}
                                >
                                    Lihat rincian{" "}
                                    <ArrowRight size={17} aria-hidden="true" />
                                </Link>
                            </article>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
