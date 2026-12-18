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

    public function test_only_active_musyrif_role_can_open_queue(): void
    {
        foreach (['nuraini' => 'wali_kelas', 'admin' => 'admin', 'ridwan' => 'wali_kelas'] as $username => $role) {
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
                ->get('/laporan?queue=review')->assertForbidden();
        }
        $wali = Journal::firstOrFail()->student->user;
        $this->actingAs($wali)->withSession(['role' => 'wali'])->get('/laporan?queue=review')->assertForbidden();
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
