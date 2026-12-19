<?php

namespace Tests\Feature;

use App\Models\Journal;
use App\Models\User;
use App\Services\JournalService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StaffReviewQueueTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
    }

    public function test_queue_only_contains_assigned_pending_reports_oldest_submission_first(): void
    {
        $musyrif = User::where('username', 'ridwan')->firstOrFail();
        $journals = Journal::whereHas('placement.halaqah', fn ($query) => $query->where('musyrif_id', $musyrif->id))->orderBy('id')->take(4)->get();
        $journals[0]->update(['status' => 'pending', 'submitted_at' => now()->subHours(1)]);
        $journals[1]->update(['status' => 'pending', 'submitted_at' => now()->subHours(3)]);
        $journals[2]->update(['status' => 'reviewed']);
        $journals[3]->update(['status' => 'correction']);
        $other = Journal::whereHas('placement.halaqah', fn ($query) => $query->where('musyrif_id', '!=', $musyrif->id))->firstOrFail();
        $other->update(['status' => 'pending', 'submitted_at' => now()->subDay()]);
        $this->actingAs($musyrif)->withSession(['role' => 'musyrif'])->get('/laporan?queue=review&status=draft')->assertOk()
            ->assertInertia(fn ($page) => $page->component('Reports')->where('review_queue_count', 2)
                ->where('filters.queue', 'review')->where('filters.status', 'pending')->where('pagination.total', 2)
                ->has('journals', 2)->where('journals.0.id', $journals[1]->id)->where('journals.1.id', $journals[0]->id));
    }

    public function test_queue_count_ignores_status_filter_but_respects_group_and_date_filters(): void
    {
        $j = Journal::whereDate('date', today())->firstOrFail();
        $j->update(['status' => 'pending', 'submitted_at' => now()]);
        $this->actingAs(User::where('username', 'ridwan')->firstOrFail())->withSession(['role' => 'musyrif'])
            ->get('/laporan?status=reviewed&date=2026-12-16')->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 1)->where('pagination.total', 0));
        $this->get('/laporan?queue=review&date=2026-12-15')->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 0)->where('pagination.total', 0));
        $this->get('/laporan?queue=review&halaqah_id=999999')->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 0)->where('pagination.total', 0));
    }

    public function test_reviewed_report_leaves_queue(): void
    {
        $j = Journal::whereDate('date', today())->firstOrFail();
        $j->update(['status' => 'pending', 'submitted_at' => now()]);
        $this->actingAs(User::where('username', 'ridwan')->firstOrFail())->withSession(['role' => 'musyrif'])
            ->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 1));
        $this->post('/jurnal/'.$j->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->get('/laporan?queue=review')->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 0)->has('journals', 0));
    }

    public function test_only_review_staff_roles_can_open_queue(): void
    {
        foreach (['nuraini' => 'wali_kelas', 'admin' => 'admin', 'ridwan' => 'wali_kelas'] as $username => $role) {
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
                ->get('/laporan?queue=review')->assertOk();
        }
        $wali = Journal::firstOrFail()->student->user;
        $this->actingAs($wali)->withSession(['role' => 'wali'])->get('/laporan?queue=review')->assertForbidden();
        $this->withSession(['role' => 'admin'])->get('/laporan?queue=review')->assertForbidden();
    }

    public function test_admin_sees_all_pending_reports_and_teacher_only_sees_assigned_class(): void
    {
        $teacher = User::where('username', 'nuraini')->firstOrFail();
        $journals = Journal::whereHas('placement.schoolClass', fn ($q) => $q->where('teacher_id', $teacher->id))->orderBy('id')->take(3)->get();
        $journals[0]->update(['status' => 'pending', 'submitted_at' => now()->subHour()]);
        $journals[1]->update(['status' => 'pending', 'submitted_at' => now()->subHours(3)]);
        $journals[2]->update(['status' => 'correction']);
        $other = Journal::whereHas('placement.schoolClass', fn ($q) => $q->where('teacher_id', '!=', $teacher->id))->firstOrFail();
        $other->update(['status' => 'pending', 'submitted_at' => now()->subDay()]);
        $this->actingAs(User::where('username', 'admin')->firstOrFail())->withSession(['role' => 'admin'])
            ->get('/laporan?queue=review&status=draft')->assertInertia(fn ($page) => $page->component('Reports')
            ->where('review_queue_count', 3)->where('filters.status', 'pending')->has('journals', 3)->where('journals.0.id', $other->id));
        $this->actingAs($teacher)->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->component('TeacherReports')
            ->where('review_queue_count', 2)->where('pagination.total', 2)->has('journals', 2)
            ->where('journals.0.id', $journals[1]->id)->where('journals.1.id', $journals[0]->id));
        $this->get('/laporan?queue=review&class_id='.$other->placement->class_id)->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 0)->has('journals', 0));
        $this->get('/laporan?queue=review&student_id='.$other->student_id)->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 0)->has('journals', 0));
        $this->get('/laporan?status=reviewed&student_id='.$journals[0]->student_id)->assertInertia(fn ($page) => $page
            ->where('review_queue_count', 2)->has('journals', 0));
        $this->get('/laporan?queue=review&date=2026-12-16')->assertInertia(fn ($page) => $page->where('review_queue_count', 0)->has('journals', 0));
    }

    public function test_admin_and_teacher_decisions_remove_reports_from_queue(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        foreach (['admin' => ['admin', 'reviewed'], 'nuraini' => ['wali_kelas', 'correction']] as $username => [$role, $decision]) {
            $journal->update(['status' => 'pending', 'submitted_at' => now()]);
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role]);
            $this->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 1)->has('journals', 1));
            $this->post('/jurnal/'.$journal->id.'/tinjau', ['version' => $journal->version, 'decision' => $decision, 'note' => 'Mohon perjelas cerita Ananda.'])->assertRedirect();
            $journal->refresh();
            $this->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 0)->has('journals', 0));
        }
    }

    public function test_teacher_queue_pagination_preserves_student_and_period_filters(): void
    {
        $this->travel(5)->days();
        app(JournalService::class)->materialize();
        $teacher = User::where('username', 'nuraini')->firstOrFail();
        $query = app(JournalService::class)->visible($teacher, 'wali_kelas');
        $query->update(['status' => 'pending', 'submitted_at' => now()]);
        $expected = (clone $query)->orderBy('date')->orderBy('id')->pluck('id');
        $period = Journal::findOrFail($expected[0])->period_id;
        $this->assertGreaterThan(30, $expected->count());
        $this->actingAs($teacher)->withSession(['role' => 'wali_kelas'])
            ->get('/laporan?queue=review&period_id='.$period)->assertInertia(fn ($page) => $page
            ->component('TeacherReports')->has('journals', 30)->where('journals.0.id', $expected[0])
            ->where('pagination.links.2.url', fn ($url) => str_contains($url, 'queue=review') && str_contains($url, 'period_id='.$period)));
        $this->get('/laporan?queue=review&period_id='.$period.'&page=2')->assertInertia(fn ($page) => $page->where('journals.0.id', $expected[30]));
        $student = Journal::findOrFail($expected[0])->student_id;
        $studentCount = (clone $query)->where('student_id', $student)->count();
        $this->get('/laporan?queue=review&period_id='.$period.'&student_id='.$student)->assertInertia(fn ($page) => $page
            ->where('review_queue_count', $studentCount)->where('pagination.total', $studentCount)->has('journals', $studentCount));
    }

    public function test_queue_has_stable_order_and_retains_filters_across_pages(): void
    {
        $this->travel(5)->days();
        app(JournalService::class)->materialize();
        $musyrif = User::where('username', 'ridwan')->firstOrFail();
        $query = Journal::whereHas('placement.halaqah', fn ($query) => $query->where('musyrif_id', $musyrif->id));
        $query->update(['status' => 'pending', 'submitted_at' => now()]);
        $expected = (clone $query)->orderBy('date')->orderBy('id')->pluck('id');
        $this->assertGreaterThan(30, $expected->count());
        $this->actingAs($musyrif)->withSession(['role' => 'musyrif'])->get('/laporan?queue=review')
            ->assertInertia(fn ($page) => $page->has('journals', 30)->where('journals.0.id', $expected[0])
                ->where('pagination.links.2.url', fn ($url) => str_contains($url, 'queue=review') && str_contains($url, 'page=2')));
        $this->get('/laporan?queue=review&page=2')->assertInertia(fn ($page) => $page->where('journals.0.id', $expected[30]));
    }
}
