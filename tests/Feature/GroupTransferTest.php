<?php

namespace Tests\Feature;

use App\Models\Enrollment;
use App\Models\Halaqah;
use App\Models\Journal;
use App\Models\Placement;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use App\Services\JournalService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GroupTransferTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(20, 0));
        $this->seed();
    }

    private function admin(): User
    {
        return User::where('username', 'admin')->firstOrFail();
    }

    public function test_admin_can_delete_unused_classes_and_halaqahs(): void
    {
        $this->actingAs($this->admin());
        foreach (['class' => SchoolClass::class, 'halaqah' => Halaqah::class] as $kind => $model) {
            $group = $model::create(['name' => 'Salah input']);
            $this->from('/admin/kelompok')->delete('/admin/kelompok/'.$kind.'/'.$group->id)->assertRedirect('/admin/kelompok')->assertSessionHas('success');
            $this->assertModelMissing($group);
            $this->assertDatabaseHas('audits', ['action' => 'Hapus kelompok', 'subject' => $kind.':'.$group->id]);
        }
    }

    public function test_groups_with_students_or_historical_placements_cannot_be_deleted(): void
    {
        $this->actingAs($this->admin());
        foreach (['class' => SchoolClass::class, 'halaqah' => Halaqah::class] as $kind => $model) {
            $group = $model::firstOrFail();
            $column = $kind === 'class' ? 'class_id' : 'halaqah_id';
            $target = $model::create(['name' => 'Tujuan '.$kind]);
            $this->delete('/admin/kelompok/'.$kind.'/'.$group->id)->assertSessionHasErrors('group');
            $this->post('/admin/kelompok/'.$kind.'/'.$group->id.'/pindah', [
                'target_id' => $target->id, 'student_ids' => Student::where($column, $group->id)->pluck('id')->all(),
            ])->assertSessionHasNoErrors();
            $this->assertSame(0, Student::where($column, $group->id)->count());
            $this->delete('/admin/kelompok/'.$kind.'/'.$group->id)->assertSessionHasErrors('group');
            $this->assertModelExists($group);
            $this->assertGreaterThan(0, Placement::where($column, $group->id)->count());
        }
    }

    public function test_moving_selected_students_preserves_accounts_enrollment_and_existing_journals(): void
    {
        foreach (['class' => SchoolClass::class, 'halaqah' => Halaqah::class] as $kind => $model) {
            $groups = $model::orderBy('id')->get();
            $column = $kind === 'class' ? 'class_id' : 'halaqah_id';
            $students = Student::where($column, $groups[0]->id)->get();
            $student = $students[0];
            $student->user->update(['password' => 'PasswordBaru!2026']);
            $password = $student->user->fresh()->password;
            $enrollment = Enrollment::where('student_id', $student->id)->firstOrFail()->getAttributes();
            $journal = Journal::where('student_id', $student->id)->whereDate('date', today())->firstOrFail();
            $journalBefore = $journal->getAttributes();
            $otherGroupColumn = $kind === 'class' ? 'halaqah_id' : 'class_id';
            $otherGroupId = $student->$otherGroupColumn;

            $this->actingAs($this->admin())->post('/admin/kelompok/'.$kind.'/'.$groups[0]->id.'/pindah', [
                'target_id' => $groups[1]->id, 'student_ids' => [$student->id],
            ])->assertSessionHasNoErrors()->assertSessionHas('success');

            $this->assertSame($groups[1]->id, $student->fresh()->$column);
            $this->assertSame($otherGroupId, $student->fresh()->$otherGroupColumn);
            $this->assertSame($groups[0]->id, $students[1]->fresh()->$column);
            $this->assertSame($password, $student->user->fresh()->password);
            $this->assertSame($enrollment, Enrollment::findOrFail($enrollment['id'])->getAttributes());
            $this->assertSame($journalBefore, $journal->fresh()->getAttributes());
            $this->assertDatabaseHas('placements', ['student_id' => $student->id, $column => $groups[1]->id, 'starts_on' => today()->addDay()->toDateString(), 'ends_on' => null]);
            $this->assertDatabaseHas('audits', ['action' => 'Pindah santri', 'subject' => $kind.':'.$groups[0]->id]);
        }
    }

    public function test_repeated_moves_on_the_same_day_reuse_the_pending_placement(): void
    {
        $student = Student::firstOrFail();
        $source = $student->class_id;
        $target = SchoolClass::where('id', '!=', $source)->firstOrFail();
        $originalCount = $student->placements()->count();
        $this->actingAs($this->admin())->post('/admin/kelompok/class/'.$source.'/pindah', ['target_id' => $target->id, 'student_ids' => [$student->id]])->assertSessionHasNoErrors();
        $this->post('/admin/kelompok/class/'.$target->id.'/pindah', ['target_id' => $source, 'student_ids' => [$student->id]])->assertSessionHasNoErrors();
        $this->assertSame($source, $student->fresh()->class_id);
        $this->assertSame($originalCount + 1, $student->placements()->count());
        $this->assertSame(1, $student->placements()->whereNull('ends_on')->count());
        $this->assertSame($source, $student->placements()->whereNull('ends_on')->firstOrFail()->class_id);
    }

    public function test_new_journals_follow_the_destination_while_old_journals_keep_the_original_group(): void
    {
        $student = Student::firstOrFail();
        $source = SchoolClass::findOrFail($student->class_id);
        $target = SchoolClass::where('id', '!=', $source->id)->firstOrFail();
        $oldJournal = Journal::where('student_id', $student->id)->whereDate('date', today())->firstOrFail();
        $this->actingAs($this->admin())->post('/admin/kelompok/class/'.$source->id.'/pindah', ['target_id' => $target->id, 'student_ids' => [$student->id]])->assertSessionHasNoErrors();
        $this->travel(1)->days();
        app(JournalService::class)->materialize();
        $newJournal = Journal::where('student_id', $student->id)->whereDate('date', today())->firstOrFail();
        $this->assertSame($target->id, $newJournal->placement->class_id);
        $this->assertSame($source->id, $oldJournal->fresh()->placement->class_id);
        $this->actingAs(User::findOrFail($target->teacher_id))->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$newJournal->id)->assertOk();
        $this->get('/laporan/'.$oldJournal->id)->assertForbidden();
        $this->actingAs(User::findOrFail($source->teacher_id))->withSession(['role' => 'wali_kelas'])->get('/laporan/'.$oldJournal->id)->assertOk();
        $this->get('/laporan/'.$newJournal->id)->assertForbidden();
    }

    public function test_invalid_destinations_and_members_are_rejected_without_moving_anyone(): void
    {
        $this->actingAs($this->admin());
        $student = Student::firstOrFail();
        $source = $student->class_id;
        $target = SchoolClass::where('id', '!=', $source)->firstOrFail();
        $otherStudent = Student::where('class_id', $target->id)->firstOrFail();
        foreach ([
            ['target_id' => $source, 'student_ids' => [$student->id]],
            ['target_id' => 999999, 'student_ids' => [$student->id]],
            ['target_id' => $target->id, 'student_ids' => []],
            ['target_id' => $target->id, 'student_ids' => [$student->id, $otherStudent->id]],
            ['target_id' => $target->id, 'student_ids' => [$student->id, $student->id]],
        ] as $data) {
            $this->post('/admin/kelompok/class/'.$source.'/pindah', $data)->assertSessionHasErrors();
            $this->assertSame($source, $student->fresh()->class_id);
        }
    }

    public function test_non_admin_cannot_delete_groups_or_transfer_students(): void
    {
        $group = SchoolClass::create(['name' => 'Tidak boleh dihapus']);
        $student = Student::firstOrFail();
        $this->actingAs(User::where('username', 'ridwan')->firstOrFail())->delete('/admin/kelompok/class/'.$group->id)->assertForbidden();
        $this->post('/admin/kelompok/class/'.$student->class_id.'/pindah', ['target_id' => $group->id, 'student_ids' => [$student->id]])->assertForbidden();
        $this->assertModelExists($group);
        $this->assertNotSame($group->id, $student->fresh()->class_id);

    }
}
