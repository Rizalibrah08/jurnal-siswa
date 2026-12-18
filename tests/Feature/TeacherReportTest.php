<?php

namespace Tests\Feature;

use App\Models\Journal;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TeacherReportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(12, 0));
        $this->seed();
    }

    public function test_teacher_sees_one_summary_per_assigned_student(): void
    {
        $this->actingAs(User::where('username', 'nuraini')->first())->withSession(['role' => 'wali_kelas'])
            ->get('/laporan')->assertInertia(fn ($page) => $page->component('TeacherReports')
            ->has('teacher_summary.students', 6)->where('teacher_summary.students.0.total', 3)
            ->where('teacher_summary.students.0.name', 'Abdullah Fikri')
            ->where('teacher_summary.students.0.class_names.0', 'Kelas 8A')
            ->where('summary.total', 18));
    }

    public function test_attention_counts_prior_day_drafts_and_corrections_but_not_today(): void
    {
        $journals = Journal::whereHas('student', fn ($query) => $query->where('name', 'Abdullah Fikri'))->orderBy('date')->get();
        $journals[1]->update(['status' => 'correction']);
        $this->actingAs(User::where('username', 'nuraini')->firstOrFail())->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?student_id='.$journals[0]->student_id)->assertInertia(fn ($page) => $page
            ->where('teacher_summary.students.0.attention.total', 2)->where('teacher_summary.students.0.attention.unsent', 1)
            ->where('teacher_summary.students.0.attention.corrections', 1)->where('teacher_summary.students.0.attention.first_date', '2026-12-14')
            ->where('teacher_summary.students.0.attention.journal_id', $journals[0]->id));
        $this->get('/laporan?student_id='.$journals[0]->student_id.'&date=2026-12-16')->assertInertia(fn ($page) => $page
            ->where('teacher_summary.students.0.attention.total', 0)->where('teacher_summary.students.0.attention.journal_id', null));
        $journals[2]->update(['status' => 'correction']);
        $this->get('/laporan?student_id='.$journals[0]->student_id.'&date=2026-12-16')->assertInertia(fn ($page) => $page
            ->where('teacher_summary.students.0.attention.total', 0));
    }

    public function test_attention_respects_status_filter_and_clears_after_submission(): void
    {
        $journals = Journal::whereHas('student', fn ($query) => $query->where('name', 'Abdullah Fikri'))->orderBy('date')->get();
        $journals[0]->update(['status' => 'pending']);
        $journals[1]->update(['status' => 'reviewed']);
        $this->actingAs(User::where('username', 'nuraini')->firstOrFail())->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?student_id='.$journals[0]->student_id)->assertInertia(fn ($page) => $page
            ->where('teacher_summary.students.0.attention.total', 0)->where('teacher_summary.students.0.attention.first_date', null));
        $journals[1]->update(['status' => 'correction']);
        $this->get('/laporan?student_id='.$journals[0]->student_id.'&status=correction')->assertInertia(fn ($page) => $page
            ->where('teacher_summary.students.0.attention.total', 1)->where('teacher_summary.students.0.attention.unsent', 0)
            ->where('teacher_summary.students.0.attention.corrections', 1)->where('teacher_summary.students.0.attention.journal_id', $journals[1]->id));
    }

    public function test_teacher_student_summary_respects_date_filter_and_false_answers(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->update(['answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(), 'testimony' => 'Terisi', 'suggestion' => 'Terisi']);
        $this->actingAs(User::where('username', 'nuraini')->first())->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?student_id='.$journal->student_id.'&date=2026-12-16')->assertInertia(fn ($page) => $page
            ->has('teacher_summary.students', 1)->where('teacher_summary.students.0.total', 1)
            ->where('teacher_summary.students.0.complete', 1)->where('teacher_summary.students.0.done', 0)
            ->where('teacher_summary.students.0.answered', 14)->where('teacher_summary.students.0.required', 14));
    }

    public function test_teacher_cannot_discover_other_class_through_student_filter(): void
    {
        $journal = Journal::whereHas('placement', fn ($q) => $q->where('teacher_id', User::where('username', 'ridwan')->value('id')))->firstOrFail();
        $this->actingAs(User::where('username', 'nuraini')->first())->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?student_id='.$journal->student_id)->assertInertia(fn ($page) => $page
            ->has('teacher_summary.students', 0)->where('summary.total', 0));
        $this->get('/laporan/'.$journal->id)->assertForbidden();
    }

    public function test_musyrif_and_teacher_read_the_latest_saved_answers_even_before_submission(): void
    {
        $journal = Journal::whereDate('date', today())->whereHas('student', fn ($query) => $query->where('name', 'Ali Zulfikar'))->firstOrFail();
        $subuh = $journal->activities()->firstWhere('name', 'Subuh');
        $dhuha = $journal->activities()->firstWhere('name', 'Dhuha');
        $unanswered = $journal->activities()->firstWhere('name', 'Asar');
        $this->actingAs($journal->student->user)->withSession(['role' => 'wali'])
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$subuh->id => true, $dhuha->id => false]])
            ->assertOk()->assertJsonPath('answers.'.$subuh->id, true)->assertJsonPath('answers.'.$dhuha->id, false);
        foreach (['ridwan' => 'musyrif', 'nuraini' => 'wali_kelas'] as $username => $role) {
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
                ->get('/laporan/'.$journal->id)->assertOk()->assertInertia(fn ($page) => $page
                ->component('ReportDetail')->where('journal.answers.'.$subuh->id, true)
                ->where('journal.answers.'.$dhuha->id, false)->missing('journal.answers.'.$unanswered->id)
                ->where('journal.status', 'draft'));
        }
        $this->actingAs($journal->student->user)->withSession(['role' => 'wali'])
            ->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'answers' => [$subuh->id => false]])->assertOk();
        foreach (['ridwan' => 'musyrif', 'nuraini' => 'wali_kelas'] as $username => $role) {
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
                ->get('/laporan/'.$journal->id)->assertOk()->assertInertia(fn ($page) => $page
                ->where('journal.answers.'.$subuh->id, false)->where('journal.version', 2));
        }
    }
}
