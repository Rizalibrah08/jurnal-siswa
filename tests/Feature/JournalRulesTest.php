<?php

namespace Tests\Feature;

use App\Models\Enrollment;
use App\Models\Journal;
use App\Models\Period;
use App\Models\Student;
use App\Models\User;
use App\Services\JournalService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class JournalRulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(12, 0));
        $this->seed();
    }

    public function test_login_page_is_available(): void
    {
        $this->get('/masuk')->assertOk()->assertInertia(fn ($page) => $page->component('Login')->has('classes')->has('students'));
    }

    public function test_haid_is_saved_for_female_students_without_changing_completeness(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->student->update(['gender' => 'female']);
        $missing = $journal->missingFields();
        $this->actingAs($journal->student->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])
            ->assertOk()->assertJsonPath('is_haid', true)->assertJsonPath('status', 'draft');
        $this->assertSame($missing, $journal->fresh()->missingFields());
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())
            ->withSession(['role' => 'admin'])->get('/beranda')
            ->assertInertia(fn ($page) => $page->where('dashboard_summary.haid', 1));
        $this->actingAs($journal->student->user)->withSession(['role' => 'wali'])
            ->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'is_haid' => false])
            ->assertOk()->assertJsonPath('is_haid', false);
    }

    public function test_haid_cannot_be_set_for_male_or_unspecified_students(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $this->actingAs($journal->student->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_haid');
        $journal->student->update(['gender' => 'male']);
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_haid');
    }

    public function test_answer_can_be_cleared_without_erasing_other_answers(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $activities = $journal->activities()->where('category', 'Shalat')->values();
        $first = $activities[0]->id;
        $second = $activities[1]->id;
        $journal->update(['answers' => [$first => false, $second => true], 'status' => 'pending']);
        $this->actingAs($journal->student->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$first => null]])
            ->assertOk()->assertJsonPath('status', 'draft');
        $this->assertArrayNotHasKey($first, $journal->fresh()->answers);
        $this->assertTrue($journal->fresh()->answers[$second]);
        $this->assertArrayHasKey('answers', $journal->fresh()->missingFields());
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'answers' => [999999 => null]])
            ->assertUnprocessable()->assertJsonValidationErrors('answers');
    }

    public function test_haid_blocks_prayer_answers_and_keeps_existing_answers(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->student->update(['gender' => 'female']);
        $prayer = $journal->activities()->firstWhere('category', 'Shalat');
        $other = $journal->activities()->firstWhere('name', 'Bakda Dhuha');
        $journal->update(['answers' => [$prayer->id => true]]);
        $this->actingAs($journal->student->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])->assertOk();
        foreach ([true, false, null] as $answer) {
            $this->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'answers' => [$prayer->id => $answer]])
                ->assertUnprocessable()->assertJsonValidationErrors('answers');
        }
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'answers' => [$other->id => false]])->assertOk();
        $this->assertTrue($journal->fresh()->answers[$prayer->id]);
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 2, 'is_haid' => false])->assertOk();
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 3, 'answers' => [$prayer->id => null]])->assertOk();
    }

    public function test_haid_exempts_prayers_from_completeness_and_report_totals(): void
    {
        $this->travelTo(now()->setTime(20, 0));
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->student->update(['gender' => 'female']);
        $journal->update(['is_haid' => true, 'testimony' => 'Terisi', 'suggestion' => 'Terisi',
            'answers' => $journal->activities()->reject(fn ($a) => $a->category === 'Shalat')->mapWithKeys(fn ($a) => [$a->id => false])->all()]);
        $this->assertTrue($journal->fresh()->complete());
        $this->actingAs($journal->student->user)->postJson('/jurnal/'.$journal->id.'/kirim', ['version' => 0])->assertOk();
        $summary = app(JournalService::class)->summarize(new Collection([$journal->fresh()]));
        foreach ($summary['activities'] as $activity) {
            if ($activity['category'] === 'Shalat') {
                $this->assertSame(0, $activity['total']);
                $this->assertSame(0, $activity['unanswered']);
            }
        }
    }

    public function test_haid_changes_respect_ownership_version_and_deadline(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->student->update(['gender' => 'female']);
        $other = Student::where('id', '!=', $journal->student_id)->firstOrFail();
        $this->actingAs($other->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])->assertForbidden();
        $this->actingAs($journal->student->user)
            ->patchJson('/jurnal/'.$journal->id, ['version' => 9, 'is_haid' => true])->assertStatus(409);
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => 'invalid'])
            ->assertUnprocessable()->assertJsonValidationErrors('is_haid');
        $this->travelTo(now()->setTime(23, 59));
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'is_haid' => true])->assertStatus(423);
        $this->assertFalse($journal->fresh()->is_haid);
    }

    public function test_admin_can_set_gender_and_invalid_gender_is_rejected(): void
    {
        $student = Student::firstOrFail();
        $data = ['nis' => $student->nis, 'name' => $student->name, 'birth_date' => $student->birth_date->toDateString(),
            'class_id' => $student->class_id, 'halaqah_id' => $student->halaqah_id, 'active' => true, 'gender' => 'female'];
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())
            ->withSession(['role' => 'admin'])->put('/admin/murid/'.$student->id, $data)->assertSessionHasNoErrors();
        $this->assertSame('female', $student->fresh()->gender);
        $this->put('/admin/murid/'.$student->id, [...$data, 'gender' => 'invalid'])->assertSessionHasErrors('gender');
        $this->assertSame('female', $student->fresh()->gender);
    }

    public function test_wali_login_uses_class_student_and_birth_date(): void
    {
        $student = Student::first();
        $this->post('/masuk', ['class_id' => $student->class_id, 'student_id' => $student->id, 'password' => '15032013'])
            ->assertRedirect('/beranda');
        $this->assertAuthenticatedAs($student->user);
    }

    public function test_staff_login_has_separate_page_without_student_list(): void
    {
        $this->get('/masuk/petugas')->assertOk()->assertInertia(fn ($page) => $page
            ->component('Login')->where('audience', 'petugas')->has('students', 0)->has('classes', 0));
        $this->get('/masuk')->assertOk()->assertInertia(fn ($page) => $page
            ->where('audience', 'wali')->has('students', 8));
    }

    public function test_wali_cannot_open_another_students_journal(): void
    {
        $service = app(JournalService::class);
        $service->materialize();
        $student = Student::first();
        $journal = Journal::where('student_id', '!=', $student->id)->firstOrFail();
        $this->actingAs($student->user)->get('/jurnal/'.$journal->id)->assertForbidden();
    }

    public function test_autosave_rejects_old_version_and_late_changes(): void
    {
        $service = app(JournalService::class);
        $service->materialize();
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $user = $journal->student->user;
        $activity = $journal->activities()->first();
        $this->actingAs($user)->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$activity->id => true]])->assertOk()->assertJsonPath('student.name', $journal->student->name)->assertJsonPath('placement.school_class.id', $journal->placement->class_id);
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'testimony' => 'Tab lama'])->assertStatus(409);
        $this->travelTo(now()->setTime(23, 59));
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 1, 'testimony' => 'Terlambat'])->assertStatus(423);
    }

    public function test_incomplete_report_cannot_be_sent(): void
    {
        app(JournalService::class)->materialize();
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $this->actingAs($journal->student->user)->postJson('/jurnal/'.$journal->id.'/kirim', ['version' => 0])->assertUnprocessable();
    }

    public function test_completed_answers_still_explain_missing_daily_testimony_and_suggestion(): void
    {
        $this->travelTo(now()->setTime(20, 0));
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->update(['answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all()]);
        $this->actingAs($journal->student->user)
            ->postJson('/jurnal/'.$journal->id.'/kirim', ['version' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['testimony', 'suggestion'])
            ->assertJsonMissingValidationErrors(['answers', 'photo']);
    }

    public function test_overlapping_period_is_rejected(): void
    {
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first());
        $this->post('/admin/periode', ['name' => 'Bertumpuk', 'start_date' => '2026-12-16', 'end_date' => '2026-12-25', 'retention_days' => 365])
            ->assertSessionHasErrors('start_date');
        $this->assertSame(1, Period::count());
    }

    public function test_journal_entry_and_report_results_use_separate_pages(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $this->actingAs($journal->student->user);
        $this->get('/jurnal')->assertInertia(fn ($page) => $page->component('JournalList'));
        $this->get('/jurnal/'.$journal->id)->assertInertia(fn ($page) => $page->component('Journal'));
        $this->get('/laporan/'.$journal->id)->assertOk()->assertInertia(fn ($page) => $page->component('ReportDetail'));
        $other = Journal::where('student_id', '!=', $journal->student_id)->firstOrFail();
        $this->get('/laporan/'.$other->id)->assertForbidden();
    }

    public function test_report_summary_uses_all_filtered_days_and_counts_false_answers(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $journal->update(['answers' => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(), 'testimony' => 'Terisi', 'suggestion' => 'Terisi']);
        $this->actingAs($journal->student->user)->get('/laporan?date=2026-12-16')->assertInertia(fn ($page) => $page
            ->component('Reports')->where('summary.total', 1)->where('summary.complete', 1)
            ->where('summary.activities.0.done', 0)->where('summary.activities.0.not_done', 1)->where('summary.activities.0.unanswered', 0));
    }

    public function test_period_recap_includes_days_outside_current_page(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $start = today()->subDays(39);
        $journal->period->update(['start_date' => $start]);
        $journal->placement->update(['starts_on' => $start]);
        Enrollment::where('period_id', $journal->period_id)->where('student_id', $journal->student_id)->update(['joined_on' => $start]);
        $this->actingAs($journal->student->user)->get('/laporan')->assertInertia(fn ($page) => $page
            ->has('journals', 30)->where('pagination.total', 40)->where('summary.total', 40)
            ->where('summary.activities.0.total', 40));
    }
}
