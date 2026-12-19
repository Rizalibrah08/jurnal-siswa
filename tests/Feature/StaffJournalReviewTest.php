<?php

namespace Tests\Feature;

use App\Models\Journal;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StaffJournalReviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
    }

    public static function reviewers(): array
    {
        return [['admin', 'admin'], ['ridwan', 'musyrif'], ['nuraini', 'wali_kelas']];
    }

    private function pendingJournal(): Journal
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->update([
            'status' => 'pending', 'submitted_at' => now(),
            'answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(),
            'testimony' => 'Ananda belajar disiplin.', 'suggestion' => 'Tetap didampingi.',
        ]);

        return $journal;
    }

    #[DataProvider('reviewers')]
    public function test_assigned_staff_can_review_and_record_the_actual_reviewer(string $username, string $role): void
    {
        $journal = $this->pendingJournal();
        $user = User::where('username', $username)->firstOrFail();
        $this->actingAs($user)->withSession(['role' => $role])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])
            ->assertRedirect()->assertSessionHas('success');
        $this->assertSame('reviewed', $journal->fresh()->status);
        $this->assertSame($user->id, $journal->fresh()->reviewer_id);
        $this->assertNotNull($journal->fresh()->reviewed_at);
        $this->assertSame(1, $journal->fresh()->version);
        $this->assertDatabaseHas('audits', ['user_id' => $user->id, 'action' => 'Tinjau laporan', 'subject' => 'jurnal:'.$journal->id]);
    }

    #[DataProvider('reviewers')]
    public function test_staff_can_request_correction_and_notify_the_parent(string $username, string $role): void
    {
        $journal = $this->pendingJournal();
        $user = User::where('username', $username)->firstOrFail();
        $this->actingAs($user)->withSession(['role' => $role])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'correction', 'note' => 'Mohon lengkapi cerita Ananda.'])
            ->assertRedirect()->assertSessionHas('success');
        $this->assertSame('correction', $journal->fresh()->status);
        $this->assertSame($user->id, $journal->fresh()->reviewer_id);
        $this->assertSame('Mohon lengkapi cerita Ananda.', $journal->fresh()->correction_note);
        $this->assertDatabaseHas('notices', ['user_id' => $journal->student->user_id, 'key' => 'correction:'.$journal->id.':1']);
    }

    public function test_teacher_is_limited_to_own_class_while_admin_can_review_all_classes(): void
    {
        $teacher = User::where('username', 'nuraini')->firstOrFail();
        $journal = Journal::whereHas('placement.schoolClass', fn ($query) => $query->where('teacher_id', '!=', $teacher->id))->firstOrFail();
        $journal->update(['status' => 'pending']);
        $this->actingAs($teacher)->withSession(['role' => 'wali_kelas']);
        foreach (['reviewed', 'correction'] as $decision) {
            $this->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => $decision, 'note' => 'Di luar kelas.'])->assertForbidden();
        }
        $this->assertSame('pending', $journal->fresh()->status);
        $this->assertNull($journal->fresh()->reviewer_id);
        $admin = User::where('username', 'admin')->firstOrFail();
        $this->actingAs($admin)->withSession(['role' => 'admin'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->assertSame('reviewed', $journal->fresh()->status);
        $this->assertSame($admin->id, $journal->fresh()->reviewer_id);
    }

    public function test_review_permission_follows_current_class_assignment(): void
    {
        $journal = $this->pendingJournal();
        $previous = User::where('username', 'nuraini')->firstOrFail();
        $replacement = User::where('username', 'ridwan')->firstOrFail();
        $journal->placement->schoolClass->update(['teacher_id' => $replacement->id]);
        $this->actingAs($previous)->withSession(['role' => 'wali_kelas'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertForbidden();
        $this->actingAs($replacement)->withSession(['role' => 'wali_kelas'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->assertSame($replacement->id, $journal->fresh()->reviewer_id);
    }

    public function test_parent_cannot_review_even_with_a_forged_active_role(): void
    {
        $journal = $this->pendingJournal();
        foreach (['wali', 'admin', 'wali_kelas'] as $role) {
            $this->actingAs($journal->student->user)->withSession(['role' => $role])
                ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertForbidden();
        }
        $this->assertSame('pending', $journal->fresh()->status);
    }

    public function test_concurrent_review_does_not_overwrite_the_first_decision(): void
    {
        $journal = $this->pendingJournal();
        $admin = User::where('username', 'admin')->firstOrFail();
        $teacher = User::where('username', 'nuraini')->firstOrFail();
        $this->actingAs($admin)->withSession(['role' => 'admin'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->actingAs($teacher)->withSession(['role' => 'wali_kelas'])
            ->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'correction', 'note' => 'Keputusan kedua.'])->assertStatus(409);
        $this->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 1, 'decision' => 'correction', 'note' => 'Keputusan kedua.'])->assertStatus(422);
        $this->assertSame('reviewed', $journal->fresh()->status);
        $this->assertSame($admin->id, $journal->fresh()->reviewer_id);
        $this->assertNull($journal->fresh()->correction_note);
        $this->assertDatabaseMissing('notices', ['key' => 'correction:'.$journal->id.':2']);
    }

    #[DataProvider('reviewers')]
    public function test_correction_requires_a_note_and_drafts_cannot_be_reviewed(string $username, string $role): void
    {
        $journal = $this->pendingJournal();
        $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
            ->postJson('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'correction'])->assertUnprocessable()->assertJsonValidationErrors('note');
        $journal->update(['status' => 'draft']);
        $this->postJson('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertUnprocessable();
        $this->assertSame('draft', $journal->fresh()->status);
        $this->assertNull($journal->fresh()->reviewer_id);
    }
}
