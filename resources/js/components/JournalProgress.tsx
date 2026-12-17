import type { Journal } from "../types";

export default function JournalProgress({
    journal,
}: {
    journal: Pick<Journal, "activities" | "answers" | "date_label">;
}) {
    const total = journal.activities.length;
    const answered = journal.activities.filter(
        (activity) => typeof journal.answers?.[activity.id] === "boolean",
    ).length;
    const percentage = total ? Math.round((answered / total) * 100) : 0;

    return (
        <div className="journal-list-progress">
            <div className="journal-list-progress-caption">
                <span>
                    {answered}/{total} kegiatan diisi
                </span>
                <span aria-hidden="true">{percentage}%</span>
            </div>
            <div
                className="progress-track"
                role="progressbar"
                aria-label={`Progres kegiatan ${journal.date_label}`}
                aria-valuemin={0}
                aria-valuemax={Math.max(total, 1)}
                aria-valuenow={answered}
                aria-valuetext={`${answered} dari ${total} kegiatan diisi`}
            >
                <span style={{ width: `${percentage}%` }} />
            </div>
        </div>
    );
}
