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
}
