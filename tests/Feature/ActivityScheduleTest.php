<?php

namespace Tests\Feature;

use App\Models\Audit;
use App\Models\Journal;
use App\Models\Period;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ActivityScheduleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(3, 59));
        $this->seed();
    }

    private function journal(): Journal
    {
        return Journal::whereDate('date', today())->firstOrFail();
    }

    public function test_murojaah_uses_the_related_prayer_time_and_dhuha_remains_unrestricted(): void
    {
        $journal = $this->journal();
        $this->actingAs($journal->student->user);
        foreach (['Bakda Subuh' => ['Subuh', 4], 'Bakda Maghrib' => ['Maghrib', 18]] as $name => [$prayer, $hour]) {
            $activity = $journal->activities()->firstWhere('name', $name);
            $activity->update(['opens_at' => '00:00']);
            $this->travelTo(now()->setTime($hour - 1, 59, 59));
            foreach ([true, false] as $answer) {
                $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$activity->id => $answer]])
                    ->assertUnprocessable()->assertJsonValidationErrors('answers');
            }
            $availability = $this->getJson('/jurnal/'.$journal->id.'/jadwal')->assertOk()->json('activities');
            $schedule = collect($availability)->firstWhere('id', $activity->id);
            $this->assertSame($prayer, $schedule['follows_prayer']);
            $this->assertSame(sprintf('%02d:00', $hour), $schedule['opens_at']);
            $this->travelTo(now()->setTime($hour, 0));
            $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$activity->id => false]])->assertOk();
        }
        $this->travelTo(now()->setTime(0, 1));
        $dhuha = $journal->activities()->firstWhere('name', 'Bakda Dhuha');
        $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$dhuha->id => false]])->assertOk();
    }

    public function test_admin_prayer_time_change_immediately_applies_to_related_murojaah(): void
    {
        $journal = $this->journal();
        $prayer = $journal->activities()->firstWhere('name', 'Subuh');
        $murojaah = $journal->activities()->firstWhere('name', 'Bakda Subuh');
        $this->actingAs(User::whereJsonContains('roles', 'admin')->firstOrFail());
        $this->putJson('/admin/periode/'.$journal->period_id.'/kegiatan/'.$prayer->id.'/jam', ['opens_at' => '05:00'])->assertRedirect();
        $this->get('/admin/periode')->assertInertia(fn ($page) => $page
            ->where('periods.0.activities.8.opens_at', '05:00')
            ->where('periods.0.activities.8.follows_prayer', 'Subuh'));
        $this->travelTo(now()->setTime(4, 30));
        $this->actingAs($journal->student->user)->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$murojaah->id => true]])
            ->assertUnprocessable()->assertJsonValidationErrors('answers');
        $this->travelTo(now()->setTime(5, 0));
        $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$murojaah->id => false]])->assertOk();
    }

    public function test_related_murojaah_cannot_have_a_separate_opening_time(): void
    {
        $journal = $this->journal();
        $activity = $journal->activities()->firstWhere('name', 'Bakda Subuh');
        $this->actingAs(User::whereJsonContains('roles', 'admin')->firstOrFail())
            ->putJson('/admin/periode/'.$journal->period_id.'/kegiatan/'.$activity->id.'/jam', ['opens_at' => '00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('opens_at');
    }

    public function test_default_prayer_opening_times_match_school_settings(): void
    {
        $times = $this->journal()->activities()->where('category', 'Shalat')->pluck('opens_at', 'name');
        foreach (['Subuh' => '04:00', 'Dzuhur' => '11:30', 'Asar' => '15:00', 'Maghrib' => '18:00', 'Isya' => '19:00'] as $name => $time) {
            $this->assertSame($time, $times[$name]);
        }
    }

    public function test_neither_answer_can_be_saved_before_each_prayers_opening_time(): void
    {
        $journal = $this->journal();
        $this->actingAs($journal->student->user);
        foreach (['Subuh' => [3, 59], 'Dzuhur' => [11, 29], 'Asar' => [14, 59], 'Maghrib' => [17, 59], 'Isya' => [18, 59]] as $name => [$hour, $minute]) {
            $this->travelTo(now()->setTime($hour, $minute, 59));
            $activity = $journal->activities()->firstWhere('name', $name);
            foreach ([true, false] as $answer) {
                $this->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$activity->id => $answer], 'testimony' => 'Tidak boleh ikut tersimpan'])
                    ->assertUnprocessable()->assertJsonValidationErrors('answers');
                $this->assertSame([], $journal->fresh()->answers ?? []);
                $this->assertNull($journal->fresh()->testimony);
                $this->assertSame(0, $journal->fresh()->version);
            }
        }
    }

    public function test_answers_are_accepted_at_exact_opening_time_and_remain_open_afterwards(): void
    {
        $journal = $this->journal();
        $this->actingAs($journal->student->user);
        foreach (['Subuh' => [4, 0], 'Dzuhur' => [11, 30], 'Asar' => [15, 0], 'Maghrib' => [18, 0], 'Isya' => [19, 0]] as $name => [$hour, $minute]) {
            $this->travelTo(now()->setTime($hour, $minute));
            $activity = $journal->activities()->firstWhere('name', $name);
            $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$activity->id => true]])->assertOk();
        }
        $this->travelTo(now()->setTime(23, 58));
        $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$activity->id => false]])->assertOk();
        $this->travelTo(now()->setTime(23, 59));
        $this->patchJson('/jurnal/'.$journal->id, ['version' => $journal->fresh()->version, 'answers' => [$activity->id => true]])->assertStatus(423);
    }

    public function test_unscheduled_activities_and_text_can_be_saved_before_prayers_open(): void
    {
        $journal = $this->journal();
        $activity = $journal->activities()->firstWhere('name', 'Membantu ibu');
        $this->actingAs($journal->student->user)->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$activity->id => false], 'testimony' => 'Sudah diisi'])
            ->assertOk()->assertJsonPath('testimony', 'Sudah diisi');
    }

    public function test_batch_with_a_locked_answer_is_rejected_without_partial_saving(): void
    {
        $journal = $this->journal();
        $this->travelTo(now()->setTime(11, 0));
        $subuh = $journal->activities()->firstWhere('name', 'Subuh');
        $dzuhur = $journal->activities()->firstWhere('name', 'Dzuhur');
        $this->actingAs($journal->student->user)->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$subuh->id => true, $dzuhur->id => false]])->assertUnprocessable();
        $this->assertSame([], $journal->fresh()->answers ?? []);
    }

    public function test_reopened_previous_day_uses_its_own_date_for_opening_time(): void
    {
        $journal = Journal::whereDate('date', today()->subDay())->firstOrFail();
        $journal->update(['reopened_until' => now()->addHour()]);
        $isya = $journal->activities()->firstWhere('name', 'Isya');
        $this->actingAs($journal->student->user)->patchJson('/jurnal/'.$journal->id, ['version' => 0, 'answers' => [$isya->id => true]])->assertOk();
    }

    public function test_prefilled_report_cannot_be_sent_before_remaining_prayers_open(): void
    {
        $journal = $this->journal();
        $journal->update(['answers' => $journal->activities()->mapWithKeys(fn ($a) => [$a->id => false])->all(), 'testimony' => 'Terisi', 'suggestion' => 'Terisi']);
        $this->actingAs($journal->student->user)->postJson('/jurnal/'.$journal->id.'/kirim', ['version' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('answers');
        $this->assertSame('draft', $journal->fresh()->status);
    }

    public function test_availability_is_based_on_server_time_and_not_client_input(): void
    {
        $journal = $this->journal();
        $subuh = $journal->activities()->firstWhere('name', 'Subuh');
        $this->actingAs($journal->student->user);
        $this->getJson('/jurnal/'.$journal->id.'/jadwal?now=2099-01-01')
            ->assertOk()->assertJsonPath('activities.0.available', false)->assertJsonPath('activities.0.opens_at', '04:00');
        $this->get('/jurnal/'.$journal->id)->assertInertia(fn ($page) => $page->where('journal.activities.0.available', false));
        $this->travelTo(now()->setTime(4, 0));
        $this->getJson('/jurnal/'.$journal->id.'/jadwal')->assertOk()->assertJsonPath('activities.0.available', true);
        $other = Journal::where('student_id', '!=', $journal->student_id)->firstOrFail();
        $this->getJson('/jurnal/'.$other->id.'/jadwal')->assertForbidden();
    }

    public function test_admin_can_change_and_clear_opening_time_during_active_period_with_audit(): void
    {
        $journal = $this->journal();
        $activity = $journal->activities()->firstWhere('name', 'Subuh');
        $url = '/admin/periode/'.$journal->period_id.'/kegiatan/'.$activity->id.'/jam';
        $this->actingAs(User::whereJsonContains('roles', 'admin')->firstOrFail());
        $this->putJson($url, ['opens_at' => '05:00'])->assertRedirect();
        $this->assertSame('05:00', $activity->fresh()->opens_at);
        $this->assertTrue(Audit::where('action', 'Ubah jam kegiatan')->where('subject', 'kegiatan:'.$activity->id)->exists());
        foreach (['25:00', '4:0', '12:30:00'] as $time) {
            $this->putJson($url, ['opens_at' => $time])->assertUnprocessable()->assertJsonValidationErrors('opens_at');
        }
        $this->assertSame('05:00', $activity->fresh()->opens_at);
        $this->putJson($url, ['opens_at' => null])->assertRedirect();
        $this->assertNull($activity->fresh()->opens_at);
        $this->actingAs($journal->student->user)->putJson($url, ['opens_at' => '00:00'])->assertForbidden();
    }

    public function test_admin_cannot_update_activity_through_another_period(): void
    {
        $journal = $this->journal();
        $otherPeriod = Period::create(['name' => 'Berikutnya', 'start_date' => '2027-01-01', 'end_date' => '2027-01-07', 'retention_days' => 365]);
        $activity = $journal->activities()->first();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->firstOrFail())
            ->putJson('/admin/periode/'.$otherPeriod->id.'/kegiatan/'.$activity->id.'/jam', ['opens_at' => '00:00'])->assertNotFound();
    }
}
