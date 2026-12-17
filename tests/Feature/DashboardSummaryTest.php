<?php

namespace Tests\Feature;

use App\Models\Enrollment;
use App\Models\Journal;
use App\Models\Period;
use App\Models\Placement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardSummaryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
    }

    private function extendPeriodTo(string $date): void
    {
        Period::query()->update(['start_date' => $date]);
        Placement::query()->update(['starts_on' => $date]);
        Enrollment::query()->update(['joined_on' => $date]);
    }

    public function test_selected_date_opens_the_entire_past_week_or_month(): void
    {
        $this->extendPeriodTo('2026-11-01');
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        foreach ([
            ['daily', '2026-12-08', '2026-12-08', '2026-12-08', 8],
            ['weekly', '2026-12-09', '2026-12-07', '2026-12-13', 56],
            ['monthly', '2026-11-10', '2026-11-01', '2026-11-30', 240],
            ['weekly', '2026-11-30', '2026-11-30', '2026-12-06', 56],
            ['monthly', '2026-12-02', '2026-12-01', '2026-12-16', 128],
        ] as [$range, $date, $start, $end, $total]) {
            $this->get('/beranda?range='.$range.'&date='.$date)->assertOk()->assertInertia(fn ($page) => $page
                ->where('dashboard_summary.anchor_date', $date)->where('dashboard_summary.start_date', $start)
                ->where('dashboard_summary.end_date', $end)->where('dashboard_summary.total', $total));
        }
        $this->actingAs(User::where('username', 'nuraini')->firstOrFail())->withSession(['role' => 'wali_kelas'])
            ->get('/beranda?range=monthly&date=2026-11-10')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.students', 6)->where('dashboard_summary.total', 180));
    }

    public function test_selected_month_handles_leap_year_and_empty_history(): void
    {
        $this->extendPeriodTo('2024-02-01');
        $this->travelTo(now()->setDate(2024, 3, 15));
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        $this->get('/beranda?range=monthly&date=2024-02-10')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.start_date', '2024-02-01')->where('dashboard_summary.end_date', '2024-02-29')
            ->where('dashboard_summary.total', 232));
        $this->get('/beranda?range=monthly&date=2024-01-15')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.start_date', '2024-01-01')->where('dashboard_summary.end_date', '2024-01-31')
            ->where('dashboard_summary.total', 0)->where('dashboard_summary.students', 0));
    }

    public function test_dashboard_rejects_invalid_and_future_anchor_dates(): void
    {
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        foreach (['2026-12-17', '2026-02-30', 'invalid', '16-12-2026'] as $date) {
            $this->getJson('/beranda?range=weekly&date='.$date)->assertUnprocessable()->assertJsonValidationErrors('date');
        }
    }

    public function test_calendar_summary_counts_all_journals_instead_of_the_first_page(): void
    {
        $this->extendPeriodTo('2026-12-01');
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->update(['answers' => $journal->activities()->mapWithKeys(fn ($a) => [$a->id => false])->all(), 'testimony' => 'Terisi', 'suggestion' => 'Terisi', 'status' => 'pending']);
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        foreach (['daily' => [8, '2026-12-16'], 'weekly' => [24, '2026-12-14'], 'monthly' => [128, '2026-12-01']] as $range => [$total, $start]) {
            $this->get('/beranda?range='.$range)->assertOk()->assertInertia(fn ($page) => $page
                ->component('Dashboard')->where('dashboard_summary.range', $range)
                ->where('dashboard_summary.start_date', $start)->where('dashboard_summary.end_date', '2026-12-16')
                ->where('dashboard_summary.total', $total)->where('dashboard_summary.students', 8)
                ->where('dashboard_summary.complete', 1)->where('dashboard_summary.sent', 1));
        }
        $this->get('/beranda?range=monthly')->assertInertia(fn ($page) => $page->has('journals', 100)->where('dashboard_summary.total', 128));
        $this->get('/beranda')->assertInertia(fn ($page) => $page->where('dashboard_summary.range', 'daily')->where('dashboard_summary.total', 8));
    }

    public function test_summaries_respect_teacher_and_musyrif_assignments(): void
    {
        $this->extendPeriodTo('2026-12-01');
        foreach (['nuraini' => ['wali_kelas', 6, 96], 'hasan' => ['musyrif', 2, 32], 'admin' => ['admin', 8, 128]] as $username => [$role, $students, $total]) {
            $this->actingAs(User::where('username', $username)->firstOrFail())->withSession(['role' => $role])
                ->get('/beranda?range=monthly')->assertOk()->assertInertia(fn ($page) => $page
                ->where('dashboard_summary.total', $total)->where('dashboard_summary.students', $students));
        }
    }

    public function test_month_and_week_boundaries_exclude_future_journals(): void
    {
        $this->extendPeriodTo('2026-11-30');
        $this->travelTo(now()->setDate(2026, 12, 1));
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        $this->get('/beranda?range=weekly')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.start_date', '2026-11-30')->where('dashboard_summary.end_date', '2026-12-01')
            ->where('dashboard_summary.total', 16));
        $this->get('/beranda?range=monthly')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.start_date', '2026-12-01')->where('dashboard_summary.total', 8));
    }

    public function test_empty_summary_and_invalid_range_are_handled(): void
    {
        $this->actingAs(User::where('username', 'admin')->firstOrFail());
        $this->get('/beranda?range=monthly&class_id=999999')->assertInertia(fn ($page) => $page
            ->where('dashboard_summary.total', 0)->where('dashboard_summary.complete', 0)
            ->where('dashboard_summary.sent', 0)->where('dashboard_summary.students', 0));
        $this->getJson('/beranda?range=invalid')->assertUnprocessable()->assertJsonValidationErrors('range');
    }

    public function test_wali_dashboard_keeps_its_existing_daily_flow(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $this->actingAs($journal->student->user)->get('/beranda?range=monthly')->assertInertia(fn ($page) => $page
            ->component('Dashboard')->where('dashboard_summary', null)->where('student.id', $journal->student_id));
    }
}
