import { Link } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import { Badge } from "./UI";
import JournalProgress from "./JournalProgress";
import type { Journal } from "../types";

export function submissionLabel(journal: Journal): string {
    return journal.submitted_at
        ? new Date(journal.submitted_at).toLocaleString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Jakarta",
          }) + " WIB"
        : "Waktu pengiriman tidak tercatat";
}

export default function ReviewQueueCards({
    journals,
    className = "space-y-4 md:hidden",
}: {
    journals: Journal[];
    className?: string;
}) {
    return (
        <div className={className} aria-label="Daftar antrean tinjauan">
            {journals.map((journal) => (
                <article className="card" key={journal.id}>
                    <h3>{journal.student.name}</h3>
                    <p className="muted text-sm mt-2">
                        {journal.placement.school_class.name} ·{" "}
                        {journal.placement.halaqah.name}
                    </p>
                    <p className="text-sm mt-3">{journal.date_label}</p>
                    <p className="muted text-sm mt-2">
                        Dikirim: {submissionLabel(journal)}
                    </p>
                    <div className="mt-3">
                        <Badge tone="green">Menunggu tinjauan</Badge>
                        <JournalProgress journal={journal} />
                    </div>
                    <Link
                        href={`/laporan/${journal.id}`}
                        className="button compact mt-4"
                        aria-label={`Tinjau laporan ${journal.student.name} tanggal ${journal.date}`}
                    >
                        Tinjau <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                </article>
            ))}
        </div>
    );
}
