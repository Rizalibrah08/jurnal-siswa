<?php

namespace Tests\Feature;

use App\Models\Enrollment;
use App\Models\Journal;
use App\Models\Notice;
use App\Models\Period;
use App\Models\Student;
use App\Models\User;
use App\Services\JournalService;
use App\Services\PhotoRetentionService;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class WorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
        Storage::fake('local');
    }

    private function journal(): Journal
    {
        return Journal::whereDate('date', today())->firstOrFail();
    }

    private function complete(Journal $j): Journal
    {
        $j->answers = $j->activities()->mapWithKeys(fn ($a) => [$a->id => false])->all();
        $j->testimony = 'Ananda berlatih mandiri.';
        $j->suggestion = 'Terus didampingi.';
        $j->save();

        return $j;
    }

    public function test_complete_report_can_be_sent_and_reviewed(): void
    {
        $j = $this->complete($this->journal());
        $this->actingAs($j->student->user)->postJson('/jurnal/'.$j->id.'/kirim', ['version' => 0])->assertOk()->assertJsonPath('status', 'pending');
        $this->actingAs(User::find($j->placement->musyrif_id))->withSession(['role' => 'musyrif'])->post('/jurnal/'.$j->id.'/tinjau', ['version' => 1, 'decision' => 'reviewed'])->assertRedirect();
        $this->assertSame('reviewed', $j->fresh()->status);
        $this->actingAs($j->student->user)->withSession(['role' => 'wali'])->patchJson('/jurnal/'.$j->id, ['version' => 2, 'testimony' => 'Perubahan setelah tinjauan'])->assertOk()->assertJsonPath('status', 'pending');
    }

    public function test_correction_requires_explicit_resubmission(): void
    {
        $j = $this->complete($this->journal());
        $j->update(['status' => 'pending']);
        $this->actingAs(User::find($j->placement->musyrif_id))->withSession(['role' => 'musyrif'])->post('/jurnal/'.$j->id.'/tinjau', ['version' => 0, 'decision' => 'correction', 'note' => 'Perbaiki testimoni.'])->assertRedirect();
        $this->assertDatabaseHas('notices', ['user_id' => $j->student->user_id]);
        $this->actingAs($j->student->user)->withSession(['role' => 'wali'])->patchJson('/jurnal/'.$j->id, ['version' => 1, 'testimony' => 'Testimoni diperbaiki'])->assertOk()->assertJsonPath('status', 'correction');
        $this->postJson('/jurnal/'.$j->id.'/kirim', ['version' => 2])->assertOk()->assertJsonPath('status', 'pending');
    }

    public function test_teacher_cannot_edit_answers_or_access_other_class(): void
    {
        $j = $this->journal();
        $teacher = User::find($j->placement->teacher_id);
        $this->actingAs($teacher)->withSession(['role' => 'wali_kelas'])->get('/jurnal/'.$j->id)->assertOk();
        $this->patchJson('/jurnal/'.$j->id, ['version' => 0, 'testimony' => 'Tidak boleh'])->assertForbidden();
        $other = Journal::whereHas('placement', fn ($q) => $q->where('teacher_id', '!=', $teacher->id))->firstOrFail();
        $this->get('/jurnal/'.$other->id)->assertForbidden();
        $this->post('/jurnal/'.$other->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertForbidden();
    }

    public function test_only_admin_can_reopen_and_deadline_is_enforced(): void
    {
        $j = $this->journal();
        $this->travelTo(now()->addDay());
        $this->actingAs($j->student->user)->post('/jurnal/'.$j->id.'/buka', ['until' => now()->addHour()->format('Y-m-d H:i:s'), 'reason' => 'Koreksi'])->assertForbidden();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->post('/jurnal/'.$j->id.'/buka', ['until' => now()->addHour()->format('Y-m-d H:i:s'), 'reason' => 'Koreksi oleh wali'])->assertRedirect();
        $this->actingAs($j->student->user)->withSession(['role' => 'wali'])->patchJson('/jurnal/'.$j->id, ['version' => 1, 'testimony' => 'Koreksi susulan'])->assertOk();
        $this->travel(2)->hours();
        $this->patchJson('/jurnal/'.$j->id, ['version' => 2, 'testimony' => 'Kedaluwarsa'])->assertStatus(423);
    }

    public function test_photo_required_only_when_murojaah_is_done_and_is_private(): void
    {
        $j = $this->complete($this->journal());
        $answers = $j->answers;
        $a = $j->activities()->firstWhere('category', 'Murojaah');
        $answers[$a->id] = true;
        $j->update(['answers' => $answers]);
        $this->actingAs($j->student->user)->postJson('/jurnal/'.$j->id.'/kirim', ['version' => 0])->assertUnprocessable();
        $this->post('/jurnal/'.$j->id.'/foto', ['version' => 0, 'photo' => UploadedFile::fake()->image('foto.jpg')])->assertOk();
        $this->postJson('/jurnal/'.$j->id.'/kirim', ['version' => 1])->assertOk();
        $this->get('/jurnal/'.$j->id.'/foto')->assertOk();
        $this->actingAs(Student::where('id', '!=', $j->student_id)->first()->user)->get('/jurnal/'.$j->id.'/foto')->assertForbidden();
    }

    public function test_invalid_replacement_preserves_old_photo_and_answers(): void
    {
        $j = $this->complete($this->journal());
        $answers = $j->answers;
        $a = $j->activities()->firstWhere('category', 'Murojaah');
        $answers[$a->id] = true;
        Storage::disk('local')->put('photos/old.jpg', 'old');
        $j->update(['answers' => $answers, 'photo_path' => 'photos/old.jpg', 'photo_evidence' => true]);
        $this->actingAs($j->student->user)->postJson('/jurnal/'.$j->id.'/foto', ['version' => 0, 'photo' => UploadedFile::fake()->create('fake.jpg', 10, 'text/plain')])->assertUnprocessable();
        $this->assertSame('photos/old.jpg', $j->fresh()->photo_path);
        Storage::disk('local')->assertExists('photos/old.jpg');
        $this->assertSame($answers, $j->fresh()->answers);
    }

    public function test_agenda_is_locked_after_period_starts(): void
    {
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->post('/admin/periode/'.Period::first()->id.'/kegiatan', ['name' => 'Baru', 'category' => 'Shalat', 'weekdays' => [1]])->assertStatus(423);
    }

    public function test_retention_warns_admin_and_keeps_historical_completeness(): void
    {
        $j = $this->complete($this->journal());
        $answers = $j->answers;
        $a = $j->activities()->firstWhere('category', 'Murojaah');
        $answers[$a->id] = true;
        Storage::disk('local')->put('photos/test.jpg', 'photo');
        $j->update(['answers' => $answers, 'photo_path' => 'photos/test.jpg', 'photo_evidence' => true, 'status' => 'reviewed']);
        $expires = $j->period->end_date->copy()->addDays($j->period->retention_days);
        $this->travelTo($expires->copy()->subDays(7));
        $this->assertSame(0, app(PhotoRetentionService::class)->run());
        $this->assertGreaterThan(0, Notice::count());
        $this->travelTo($expires);
        $this->assertSame(1, app(PhotoRetentionService::class)->run());
        $j->refresh();
        $this->assertNull($j->photo_path);
        $this->assertTrue($j->complete());
        $this->assertSame('reviewed', $j->status);
        Storage::disk('local')->assertMissing('photos/test.jpg');
    }

    public function test_exports_are_scoped_and_wali_can_only_download_pdf(): void
    {
        $j = $this->journal();
        $this->actingAs($j->student->user)->get('/ekspor/xlsx')->assertForbidden();
        $this->get('/ekspor/zip')->assertForbidden();
        $this->get('/ekspor/pdf?id='.$j->id)->assertOk()->assertHeader('content-type', 'application/pdf');
        $other = Journal::where('student_id', '!=', $j->student_id)->first();
        $this->get('/ekspor/pdf?id='.$other->id)->assertNotFound();
    }

    public function test_staff_must_change_temporary_password(): void
    {
        $staff = User::where('username', 'ridwan')->first();
        $staff->update(['must_change_password' => true]);
        $this->actingAs($staff)->get('/beranda')->assertRedirect('/akun');
        $this->post('/akun/password', ['current_password' => 'PetugasSantri!2026', 'password' => 'NewPassword123!', 'password_confirmation' => 'NewPassword123!'])->assertRedirect('/beranda');
        $this->assertFalse($staff->fresh()->must_change_password);
    }

    public function test_role_switch_cannot_elevate_to_admin(): void
    {
        $this->actingAs(Student::first()->user)->post('/peran', ['role' => 'admin'])->assertForbidden();
        $this->get('/admin/murid')->assertForbidden();
    }

    public function test_leaving_period_removes_obligation_from_departure_day(): void
    {
        $j = $this->journal();
        $enrollment = Enrollment::where('period_id', $j->period_id)->where('student_id', $j->student_id)->firstOrFail();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->post('/admin/peserta/'.$enrollment->id.'/keluar')->assertRedirect();
        $this->actingAs($j->student->user)->withSession(['role' => 'wali']);
        $this->assertFalse(app(JournalService::class)->visible($j->student->user)->whereKey($j->id)->exists());
        $this->patchJson('/jurnal/'.$j->id, ['version' => 0, 'testimony' => 'Sesudah keluar'])->assertStatus(423);
    }

    public function test_storage_write_failure_cannot_replace_photo(): void
    {
        $j = $this->complete($this->journal());
        $a = $j->activities()->firstWhere('category', 'Murojaah');
        $answers = $j->answers;
        $answers[$a->id] = true;
        $j->update(['answers' => $answers, 'photo_path' => 'photos/old.jpg', 'photo_evidence' => true]);
        $disk = \Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('put')->once()->andReturn(false);
        $disk->shouldReceive('delete')->once()->andReturn(true);
        Storage::shouldReceive('disk')->with('local')->andReturn($disk);
        $this->actingAs($j->student->user)->postJson('/jurnal/'.$j->id.'/foto', ['version' => 0, 'photo' => UploadedFile::fake()->image('baru.jpg')])->assertStatus(503);
        $this->assertSame('photos/old.jpg', $j->fresh()->photo_path);
        $this->assertSame(0, $j->fresh()->version);
    }

    public function test_overdue_retention_still_gives_admin_seven_days_notice(): void
    {
        $j = $this->journal();
        Storage::disk('local')->put('photos/late.jpg', 'photo');
        $j->update(['photo_path' => 'photos/late.jpg', 'photo_evidence' => true]);
        $this->travelTo($j->period->end_date->copy()->addDays($j->period->retention_days + 30));
        $this->assertSame(0, app(PhotoRetentionService::class)->run());
        Storage::disk('local')->assertExists('photos/late.jpg');
        $this->travel(7)->days();
        $this->assertSame(1, app(PhotoRetentionService::class)->run());
    }

    public function test_admin_can_generate_excel_and_photo_zip(): void
    {
        $j = $this->journal();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first());
        $this->get('/ekspor/xlsx?id='.$j->id)->assertOk()->assertDownload('rekap-santri.xlsx');
        $this->get('/ekspor/zip?id='.$j->id)->assertOk()->assertDownload('foto-murojaah.zip');
    }

    public function test_teacher_assignment_immediately_transfers_all_class_reports(): void
    {
        $j = $this->journal();
        $oldTeacher = User::find($j->placement->teacher_id);
        $newTeacher = User::factory()->create(['roles' => ['wali_kelas'], 'active' => true]);
        $historical = Journal::where('student_id', $j->student_id)->whereDate('date', '<', today())->firstOrFail();
        $other = Journal::whereHas('placement', fn ($query) => $query->where('class_id', '!=', $j->placement->class_id))->firstOrFail();
        $this->actingAs($newTeacher)->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$j->id)->assertForbidden();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->put('/admin/kelompok/class/'.$j->placement->class_id, ['staff_id' => $newTeacher->id])->assertRedirect();
        $this->actingAs($newTeacher)->withSession(['role' => 'wali_kelas'])->get('/laporan')->assertOk()->assertInertia(fn ($page) => $page
            ->component('TeacherReports')->has('teacher_summary.students', 6)->where('summary.total', 18));
        $this->get('/beranda')->assertInertia(fn ($page) => $page->where('dashboard_summary.students', 6));
        $this->get('/laporan/'.$j->id)->assertOk();
        $this->get('/laporan/'.$historical->id)->assertOk();
        $this->get('/laporan/'.$other->id)->assertForbidden();
        $this->get('/laporan?class_id='.$other->placement->class_id)->assertInertia(fn ($page) => $page->where('summary.total', 0));
        $this->get('/ekspor/xlsx?id='.$historical->id)->assertOk()->assertDownload('rekap-santri.xlsx');
        $this->assertSame($oldTeacher->id, $j->fresh()->placement->teacher_id);
        $this->actingAs($oldTeacher)->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$j->id)->assertForbidden();
        $this->get('/laporan/'.$historical->id)->assertForbidden();
        $this->get('/ekspor/xlsx?id='.$historical->id)->assertNotFound();
        $this->travel(1)->days();
        app(JournalService::class)->materialize();
        $newJournal = Journal::where('student_id', $j->student_id)->whereDate('date', today())->firstOrFail();
        $this->actingAs($newTeacher)->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$newJournal->id)->assertOk();
        $this->actingAs($oldTeacher)->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$newJournal->id)->assertForbidden();
    }

    public function test_musyrif_assignment_immediately_transfers_all_halaqah_reports(): void
    {
        $j = $this->journal();
        $oldMusyrif = User::find($j->placement->musyrif_id);
        $newMusyrif = User::factory()->create(['roles' => ['musyrif'], 'active' => true]);
        $historical = Journal::where('student_id', $j->student_id)->whereDate('date', '<', today())->firstOrFail();
        $historical->update(['status' => 'pending']);
        $other = Journal::whereHas('placement', fn ($query) => $query->where('halaqah_id', '!=', $j->placement->halaqah_id))->firstOrFail();
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->put('/admin/kelompok/halaqah/'.$j->placement->halaqah_id, ['staff_id' => $newMusyrif->id])->assertRedirect();
        $this->actingAs($newMusyrif)->withSession(['role' => 'musyrif'])->get('/laporan')->assertOk()->assertInertia(fn ($page) => $page
            ->component('Reports')->where('summary.total', 18));
        $this->get('/beranda')->assertInertia(fn ($page) => $page->where('dashboard_summary.students', 6));
        $this->get('/laporan/'.$j->id)->assertOk();
        $this->get('/laporan/'.$historical->id)->assertOk();
        $this->get('/laporan/'.$other->id)->assertForbidden();
        $this->get('/laporan?halaqah_id='.$other->placement->halaqah_id)->assertInertia(fn ($page) => $page->where('summary.total', 0));
        $this->get('/ekspor/xlsx?id='.$historical->id)->assertOk()->assertDownload('rekap-santri.xlsx');
        $this->post('/jurnal/'.$historical->id.'/tinjau', ['version' => 0, 'decision' => 'correction', 'note' => 'Lengkapi laporan.'])->assertRedirect();
        $this->assertSame('correction', $historical->fresh()->status);
        $this->assertSame($oldMusyrif->id, $j->fresh()->placement->musyrif_id);
        $this->actingAs($oldMusyrif)->withSession(['role' => 'musyrif'])->get('/laporan/'.$j->id)->assertForbidden();
        $this->get('/laporan/'.$historical->id)->assertForbidden();
        $this->post('/jurnal/'.$historical->id.'/tinjau', ['version' => 1, 'decision' => 'reviewed'])->assertForbidden();
        $this->get('/ekspor/xlsx?id='.$historical->id)->assertNotFound();
    }

    public function test_removing_assignments_revokes_access_to_existing_reports(): void
    {
        $j = $this->journal();
        $teacher = User::find($j->placement->teacher_id);
        $musyrif = User::find($j->placement->musyrif_id);
        $admin = User::whereJsonContains('roles', 'admin')->firstOrFail();
        $this->actingAs($admin)->put('/admin/kelompok/class/'.$j->placement->class_id, ['staff_id' => null])->assertRedirect();
        $this->put('/admin/kelompok/halaqah/'.$j->placement->halaqah_id, ['staff_id' => null])->assertRedirect();
        foreach ([['user' => $teacher, 'role' => 'wali_kelas'], ['user' => $musyrif, 'role' => 'musyrif']] as $staff) {
            $this->actingAs($staff['user'])->withSession(['role' => $staff['role']])->get('/laporan')
                ->assertInertia(fn ($page) => $page->where('summary.total', 0)->has('classes', 0)->has('halaqahs', 0));
            $this->get('/laporan/'.$j->id)->assertForbidden();
            $this->get('/ekspor/xlsx?id='.$j->id)->assertNotFound();
        }
    }

    public function test_excel_import_rolls_back_every_row_if_one_row_is_invalid(): void
    {
        $book = new Spreadsheet;
        $book->getActiveSheet()->fromArray([
            ['nis', 'nama', 'tanggal_lahir', 'kelas', 'halaqoh'],
            ['999001', 'Santri Impor', '2013-04-10', 'Kelas 8A', 'Al Fatih'],
            ['999002', 'Santri Gagal', '2013-05-10', 'Kelas Tidak Ada', 'Al Fatih'],
        ]);
        $file = tempnam(sys_get_temp_dir(), 'impor-');
        (new Xlsx($book))->save($file);
        $upload = UploadedFile::fake()->createWithContent('murid.xlsx', file_get_contents($file));
        unlink($file);
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first())->post('/admin/impor', ['file' => $upload])->assertSessionHasErrors('file');
        $this->assertDatabaseMissing('students', ['nis' => '999001']);
        $this->assertDatabaseMissing('students', ['nis' => '999002']);
    }
}
