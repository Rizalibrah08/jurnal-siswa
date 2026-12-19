<?php

namespace App\Services;

use App\Models\Audit;
use App\Models\Enrollment;
use App\Models\Journal;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class AutoReviewService
{
    public function run(bool $dryRun = false): int
    {
        $fromDate = validator(['from' => config('journal.auto_review_from')], ['from' => 'required|date_format:Y-m-d'])->validate()['from'];
        $cutoff = now()->gte(today()->setTime(23, 59)) ? today() : today()->subDay();
        $approved = 0;
        Journal::where('status', 'pending')->whereNotNull('submitted_at')->whereDate('date', '>=', $fromDate)->whereDate('date', '<=', today())
            ->where(fn ($query) => $query
                ->where(fn ($query) => $query->whereNull('reopened_until')->whereDate('date', '<=', $cutoff))
                ->orWhere('reopened_until', '<=', now()))
            ->select('id')->chunkById(100, function (Collection $journals) use (&$approved, $dryRun, $fromDate): void {
                foreach ($journals as $journal) {
                    $approved += DB::transaction(fn (): int => $this->approve($journal->id, $dryRun, $fromDate));
                }
            });

        return $approved;
    }

    private function approve(int $id, bool $dryRun, string $fromDate): int
    {
        $journal = Journal::with('period.activities')->lockForUpdate()->find($id);
        if (! $journal || $journal->status !== 'pending' || ! $journal->submitted_at
            || $journal->date->lt($fromDate) || $journal->date->gt(today()) || $journal->editable() || ! $journal->complete()) {
            return 0;
        }
        $enrolled = Enrollment::where('student_id', $journal->student_id)->where('period_id', $journal->period_id)
            ->whereDate('joined_on', '<=', $journal->date)
            ->where(fn ($query) => $query->whereNull('left_on')->orWhereDate('left_on', '>', $journal->date))->exists();
        if (! $enrolled) {
            return 0;
        }
        if ($dryRun) {
            return 1;
        }
        $reviewedAt = now();
        $journal->update([
            'status' => 'reviewed', 'reviewer_id' => null, 'reviewed_at' => $reviewedAt,
            'auto_reviewed_at' => $reviewedAt, 'correction_note' => null, 'version' => $journal->version + 1,
        ]);
        Audit::create([
            'user_id' => null, 'action' => 'Setujui laporan otomatis', 'subject' => 'jurnal:'.$journal->id,
            'details' => ['deadline' => ($journal->reopened_until ?? $journal->date->copy()->setTime(23, 59))->toIso8601String(), 'version' => $journal->version],
        ]);

        return 1;
    }
}
