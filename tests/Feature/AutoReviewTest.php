<?php

namespace Tests\Feature;

use App\Models\Audit;
use App\Models\Enrollment;
use App\Models\Journal;
use App\Models\User;
use App\Services\AutoReviewService;
use App\Services\JournalService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class AutoReviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
        config(['journal.auto_review_from' => '2026-12-14']);
        Storage::fake('local');
    }

    private function pendingJournal(string $date = '2026-12-16'): Journal
    {
        $journal = Journal::whereDate('date', $date)->firstOrFail();
        $journal->update([
            'status' => 'pending', 'submitted_at' => now(), 'reviewer_id' => null,
            'reviewed_at' => null, 'auto_reviewed_at' => null, 'correction_note' => null,
            'answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(),
            'testimony' => 'Ananda belajar disiplin.', 'suggestion' => 'Tetap didampingi.',
        ]);

        return $journal;
    }

    public function test_approval_starts_at_the_deadline_and_is_idempotent(): void
    {
        $journal = $this->pendingJournal();
        $service = app(AutoReviewService::class);
        $this->travelTo(now()->setTime(23, 58, 59));
        $this->assertSame(0, $service->run());
        $this->assertSame('pending', $journal->fresh()->status);
        $this->travelTo(now()->setTime(23, 59));
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        $this->assertSame(1, $service->run());
        $journal->refresh();
        $this->assertSame('reviewed', $journal->status);
        $this->assertNull($journal->reviewer_id);
        $this->assertTrue($journal->reviewed_at->equalTo(now()));
        $this->assertTrue($journal->auto_reviewed_at->equalTo(now()));
        $this->assertSame('Disetujui otomatis', $journal->label());
        $this->assertSame(1, $journal->version);
        $this->assertDatabaseHas('audits', ['action' => 'Setujui laporan otomatis', 'subject' => 'jurnal:'.$journal->id, 'user_id' => null]);
        $this->assertSame(0, $service->run());
        $this->assertSame(1, Audit::where('action', 'Setujui laporan otomatis')->count());
    }

    public function test_overdue_reports_are_processed_after_a_missed_scheduler_run(): void
    {
        $journal = $this->pendingJournal('2026-12-15');
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->assertSame('reviewed', $journal->fresh()->status);
    }

    public function test_journals_before_activation_are_never_approved_even_if_reopened_later(): void
    {
        config(['journal.auto_review_from' => '2026-12-16']);
        $old = $this->pendingJournal('2026-12-15');
        $old->update(['reopened_until' => now()->subMinute(), 'submitted_at' => now()]);
        $new = $this->pendingJournal('2026-12-16');
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->assertSame('reviewed', $new->fresh()->status);
        $this->assertSame('pending', $old->fresh()->status);
        $this->assertNull($old->fresh()->auto_reviewed_at);
    }

    public function test_missing_activation_date_fails_without_approving_history(): void
    {
        $this->pendingJournal('2026-12-15');
        config(['journal.auto_review_from' => '']);
        $this->expectException(ValidationException::class);
        app(AutoReviewService::class)->run();
    }

    public function test_reopened_journal_waits_for_its_override_deadline(): void
    {
        $journal = $this->pendingJournal('2026-12-15');
        $journal->update(['reopened_until' => now()->addDay()->setTime(1, 0)]);
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->travelTo(now()->addDay()->setTime(1, 0));
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->assertSame('reviewed', $journal->fresh()->status);
    }

    public function test_future_dated_journals_are_not_approved(): void
    {
        $journal = $this->pendingJournal();
        $journal->update(['date' => today()->addDay(), 'reopened_until' => now()->subMinute()]);
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->assertSame('pending', $journal->fresh()->status);
    }

    public function test_drafts_corrections_unsubmitted_and_incomplete_reports_are_not_approved(): void
    {
        $this->travelTo(now()->setTime(23, 59));
        foreach ([['status' => 'draft'], ['status' => 'correction', 'correction_note' => 'Lengkapi cerita.'], ['status' => 'reviewed'], ['submitted_at' => null], ['testimony' => ''], ['suggestion' => ''], ['answers' => []]] as $changes) {
            $journal = $this->pendingJournal();
            $journal->update($changes);
            $this->assertSame(0, app(AutoReviewService::class)->run());
            $this->assertSame($changes['status'] ?? 'pending', $journal->fresh()->status);
            $this->assertNull($journal->fresh()->auto_reviewed_at);
        }
        $this->assertSame(0, Audit::where('action', 'Setujui laporan otomatis')->count());
    }

    public function test_required_photo_evidence_is_checked_without_changing_retained_completeness(): void
    {
        $journal = $this->pendingJournal();
        $activity = $journal->activities()->firstWhere('category', 'Murojaah');
        $journal->update(['answers' => array_replace($journal->answers, [$activity->id => true])]);
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $journal->update(['photo_evidence' => true, 'photo_purged_at' => now()]);
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->assertTrue($journal->fresh()->complete());
        $this->assertNull($journal->fresh()->photo_path);
    }

    public function test_reopening_and_editing_invalidates_auto_approval_until_new_deadline(): void
    {
        $journal = $this->pendingJournal();
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->actingAs(User::where('username', 'admin')->firstOrFail())->withSession(['role' => 'admin'])
            ->post('/jurnal/'.$journal->id.'/buka', ['until' => now()->addDay()->setTime(1, 0)->toDateTimeString(), 'reason' => 'Perbaikan catatan.'])->assertRedirect();
        $this->actingAs($journal->student->user)->withSession(['role' => 'wali'])
            ->patchJson('/jurnal/'.$journal->id, ['version' => 2, 'testimony' => 'Catatan diperbaiki.'])->assertOk()
            ->assertJsonPath('status', 'pending')->assertJsonPath('auto_reviewed_at', null);
        $this->assertNull($journal->fresh()->reviewed_at);
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->travelTo(now()->addDay()->setTime(1, 0));
        $this->assertSame(1, app(AutoReviewService::class)->run());
    }

    public function test_changing_photo_invalidates_auto_approval(): void
    {
        $journal = $this->pendingJournal();
        $activity = $journal->activities()->firstWhere('category', 'Murojaah');
        $journal->update(['answers' => array_replace($journal->answers, [$activity->id => true]), 'photo_evidence' => true]);
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(1, app(AutoReviewService::class)->run());
        $this->actingAs(User::where('username', 'admin')->firstOrFail())->withSession(['role' => 'admin'])
            ->post('/jurnal/'.$journal->id.'/buka', ['until' => now()->addDay()->setTime(1, 0)->toDateTimeString(), 'reason' => 'Ganti bukti.'])->assertRedirect();
        $this->actingAs($journal->student->user)->withSession(['role' => 'wali'])
            ->postJson('/jurnal/'.$journal->id.'/foto', ['version' => 2, 'photo' => UploadedFile::fake()->image('murojaah.jpg')])->assertOk()
            ->assertJsonPath('status', 'pending')->assertJsonPath('auto_reviewed_at', null);
    }

    public function test_manual_review_does_not_keep_automatic_marker(): void
    {
        $journal = $this->pendingJournal();
        $journal->update(['auto_reviewed_at' => now()->subDay()]);
        $this->actingAs(User::where('username', 'nuraini')->firstOrFail())->withSession(['role' => 'wali_kelas'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->assertNull($journal->fresh()->auto_reviewed_at);
        $this->assertSame('Sudah ditinjau', $journal->fresh()->label());
        $this->travelTo(now()->setTime(23, 59));
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->assertNotNull($journal->fresh()->reviewer_id);
    }

    public function test_journals_outside_the_students_enrollment_are_not_approved(): void
    {
        $journal = $this->pendingJournal('2026-12-15');
        Enrollment::where('student_id', $journal->student_id)->where('period_id', $journal->period_id)->update(['left_on' => $journal->date]);
        $this->assertSame(0, app(AutoReviewService::class)->run());
        $this->assertSame('pending', $journal->fresh()->status);
    }

    public function test_backlog_larger_than_one_batch_is_processed_without_skipping_reports(): void
    {
        $this->travel(15)->days();
        app(JournalService::class)->materialize();
        $journals = Journal::with('period.activities')->get();
        $this->assertGreaterThan(100, $journals->count());
        foreach ($journals as $journal) {
            $journal->update([
                'status' => 'pending', 'submitted_at' => $journal->date->copy()->setTime(20, 0),
                'answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(),
                'testimony' => 'Catatan Ananda.', 'suggestion' => 'Tetap didampingi.',
            ]);
        }
        $this->assertSame($journals->count(), app(AutoReviewService::class)->run());
        $this->assertSame($journals->count(), Journal::whereNotNull('auto_reviewed_at')->count());
        $this->assertSame(0, app(AutoReviewService::class)->run());
    }

    public function test_command_supports_safe_preview_and_approved_reports_leave_queue(): void
    {
        $journal = $this->pendingJournal('2026-12-15');
        $this->artisan('jurnal:setujui-otomatis', ['--dry-run' => true])->expectsOutput('Laporan yang memenuhi syarat: 1')->assertSuccessful();
        $this->assertSame('pending', $journal->fresh()->status);
        $this->assertSame(0, $journal->fresh()->version);
        $this->assertSame(0, Audit::where('action', 'Setujui laporan otomatis')->count());
        $this->artisan('jurnal:setujui-otomatis')->expectsOutput('Laporan disetujui otomatis: 1')->assertSuccessful();
        $this->actingAs(User::where('username', 'admin')->firstOrFail())->withSession(['role' => 'admin'])
            ->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 0)->has('journals', 0));
        $this->get('/laporan/'.$journal->id)->assertInertia(fn ($page) => $page->where('journal.label', 'Disetujui otomatis')->where('journal.auto_reviewed_at', fn ($value) => $value !== null));
    }
}
