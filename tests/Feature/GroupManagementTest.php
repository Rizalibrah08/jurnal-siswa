<?php

namespace Tests\Feature;

use App\Models\Halaqah;
use App\Models\Journal;
use App\Models\SchoolClass;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GroupManagementTest extends TestCase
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

    private function admin(): User
    {
        return User::where('username', 'admin')->firstOrFail();
    }

    public function test_admin_can_rename_classes_and_halaqahs_without_changing_members_or_assignments(): void
    {
        $this->actingAs($this->admin());
        $guardian = User::whereJsonContains('roles', 'wali')->firstOrFail();
        $guardianPassword = $guardian->password;
        foreach (['class' => SchoolClass::firstOrFail(), 'halaqah' => Halaqah::firstOrFail()] as $kind => $group) {
            $assignment = $kind === 'class' ? 'teacher_id' : 'musyrif_id';
            $originalStaff = $group->$assignment;
            $name = $group->name.' Baru';
            $this->put('/admin/kelompok/'.$kind.'/'.$group->id, ['name' => $name])->assertSessionHasNoErrors();
            $this->assertSame($name, $group->fresh()->name);
            $this->assertSame($originalStaff, $group->fresh()->$assignment);
            $this->assertDatabaseHas('audits', ['subject' => $kind.':'.$group->id]);
            $this->put('/admin/kelompok/'.$kind.'/'.$group->id, ['name' => $name])->assertSessionHasNoErrors();
        }
        $this->assertSame($guardianPassword, $guardian->fresh()->password);
    }

    public function test_group_names_are_required_and_unique_within_the_same_kind(): void
    {
        $this->actingAs($this->admin());
        foreach (['class' => SchoolClass::class, 'halaqah' => Halaqah::class] as $kind => $model) {
            $groups = $model::orderBy('id')->get();
            foreach (['', $groups[1]->name] as $name) {
                $this->put('/admin/kelompok/'.$kind.'/'.$groups[0]->id, ['name' => $name])->assertSessionHasErrors('name');
            }
            $this->assertSame($groups[0]->name, $groups[0]->fresh()->name);
        }
    }

    public function test_halaqah_can_be_created_and_updated_with_two_distinct_active_musyrifs(): void
    {
        $first = User::where('username', 'ridwan')->firstOrFail();
        $second = User::where('username', 'hasan')->firstOrFail();
        $this->actingAs($this->admin())->post('/admin/kelompok', [
            'kind' => 'halaqah', 'name' => 'Halaqoh Bersama', 'staff_id' => $first->id, 'second_staff_id' => $second->id,
        ])->assertSessionHasNoErrors();
        $group = Halaqah::where('name', 'Halaqoh Bersama')->firstOrFail();
        $this->assertSame($first->id, $group->musyrif_id);
        $this->assertSame($second->id, $group->second_musyrif_id);
        $this->get('/admin/kelompok')->assertInertia(fn ($page) => $page->where('halaqahs', fn ($groups) => collect($groups)->contains(fn ($row) => data_get($row, 'id') === $group->id && data_get($row, 'second_musyrif.id') === $second->id)));
        $this->put('/admin/kelompok/halaqah/'.$group->id, ['name' => 'Halaqoh Berganti', 'staff_id' => $second->id, 'second_staff_id' => $first->id])->assertSessionHasNoErrors();
        $this->assertSame($second->id, $group->fresh()->musyrif_id);
        $this->assertSame($first->id, $group->fresh()->second_musyrif_id);
    }

    public function test_invalid_or_inactive_assignments_are_rejected_for_both_slots(): void
    {
        $first = User::where('username', 'ridwan')->firstOrFail();
        $teacher = User::where('username', 'nuraini')->firstOrFail();
        $inactive = User::factory()->create(['roles' => ['musyrif', 'wali_kelas'], 'active' => false]);
        $this->actingAs($this->admin());
        foreach ([
            ['staff_id' => $first->id, 'second_staff_id' => $first->id],
            ['staff_id' => $first->id, 'second_staff_id' => $teacher->id],
            ['staff_id' => $first->id, 'second_staff_id' => $inactive->id],
            ['staff_id' => null, 'second_staff_id' => $first->id],
            ['staff_id' => $inactive->id, 'second_staff_id' => null],
        ] as $assignment) {
            $this->post('/admin/kelompok', ['kind' => 'halaqah', 'name' => 'Tidak Valid', ...$assignment])->assertSessionHasErrors();
        }
        $this->post('/admin/kelompok', ['kind' => 'class', 'name' => 'Kelas Tidak Valid', 'staff_id' => $inactive->id])->assertSessionHasErrors('staff_id');
        $this->post('/admin/kelompok', ['kind' => 'class', 'name' => 'Kelas Tidak Valid', 'staff_id' => $teacher->id, 'second_staff_id' => $first->id])->assertSessionHasErrors('second_staff_id');
        $this->assertDatabaseMissing('halaqahs', ['name' => 'Tidak Valid']);
    }

    public function test_both_musyrifs_can_access_history_exports_photos_and_review_but_other_groups_remain_private(): void
    {
        $journal = Journal::whereDate('date', '<', today())->firstOrFail();
        $group = $journal->placement->halaqah;
        $first = User::findOrFail($group->musyrif_id);
        $second = User::factory()->create(['roles' => ['musyrif'], 'active' => true]);
        $other = Journal::whereHas('placement', fn ($query) => $query->where('halaqah_id', '!=', $group->id))->firstOrFail();
        $this->actingAs($this->admin())->put('/admin/kelompok/halaqah/'.$group->id, ['staff_id' => $first->id, 'second_staff_id' => $second->id])->assertSessionHasNoErrors();
        Storage::disk('local')->put('photos/shared-halaqah.jpg', 'private photo');
        $journal->update(['status' => 'pending', 'submitted_at' => now(), 'photo_path' => 'photos/shared-halaqah.jpg']);

        foreach ([$first, $second] as $musyrif) {
            $this->actingAs($musyrif)->withSession(['role' => 'musyrif'])->get('/laporan/'.$journal->id)->assertOk();
            $this->get('/beranda')->assertInertia(fn ($page) => $page->where('dashboard_summary.students', 6));
            $this->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 1));
            $this->get('/ekspor/xlsx?id='.$journal->id)->assertOk();
            $this->get('/jurnal/'.$journal->id.'/foto')->assertOk()->assertHeader('Cache-Control', 'no-store, private');
            $this->get('/laporan/'.$other->id)->assertForbidden();
            $this->get('/ekspor/xlsx?id='.$other->id)->assertNotFound();
        }
        $this->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertRedirect();
        $this->assertSame($second->id, $journal->fresh()->reviewer_id);
        $this->actingAs($first)->withSession(['role' => 'musyrif'])->post('/jurnal/'.$journal->id.'/tinjau', ['version' => 0, 'decision' => 'reviewed'])->assertStatus(409);
        $this->get('/laporan?queue=review')->assertInertia(fn ($page) => $page->where('review_queue_count', 0));
        $this->actingAs($this->admin())->put('/admin/kelompok/halaqah/'.$group->id, ['second_staff_id' => null])->assertSessionHasNoErrors();
        $this->actingAs($second)->withSession(['role' => 'musyrif'])->get('/laporan/'.$journal->id)->assertForbidden();
        $this->get('/jurnal/'.$journal->id.'/foto')->assertForbidden();
        $this->actingAs($first)->withSession(['role' => 'musyrif'])->get('/laporan/'.$journal->id)->assertOk();
    }

    public function test_secondary_musyrif_role_cannot_be_removed_while_assigned(): void
    {
        $second = User::factory()->create(['username' => 'second', 'roles' => ['musyrif'], 'active' => true]);
        $group = Halaqah::firstOrFail();
        $this->actingAs($this->admin())->put('/admin/kelompok/halaqah/'.$group->id, ['second_staff_id' => $second->id])->assertSessionHasNoErrors();
        $this->put('/admin/petugas/'.$second->id, ['name' => $second->name, 'username' => $second->username, 'roles' => ['wali_kelas']])->assertSessionHasErrors('roles');
        $this->assertSame(['musyrif'], $second->fresh()->roles);
    }

    public function test_non_admin_cannot_rename_groups_or_change_either_musyrif(): void
    {
        $group = Halaqah::firstOrFail();
        $this->actingAs(User::where('username', 'ridwan')->firstOrFail())->put('/admin/kelompok/halaqah/'.$group->id, ['name' => 'Tidak boleh', 'second_staff_id' => $this->admin()->id])->assertForbidden();
        $this->assertNotSame('Tidak boleh', $group->fresh()->name);
    }

    public function test_renaming_can_preserve_an_existing_inactive_assignment(): void
    {
        $group = Halaqah::firstOrFail();
        $staff = User::findOrFail($group->musyrif_id);
        $staff->update(['active' => false]);
        $this->actingAs($this->admin())->put('/admin/kelompok/halaqah/'.$group->id, [
            'name' => 'Nama Halaqoh Baru', 'staff_id' => $staff->id,
        ])->assertSessionHasNoErrors();
        $this->assertSame('Nama Halaqoh Baru', $group->fresh()->name);
        $this->assertSame($staff->id, $group->fresh()->musyrif_id);
    }

    public function test_invalid_updates_preserve_group_name_and_both_assignments(): void
    {
        $group = Halaqah::firstOrFail();
        $second = User::where('username', 'hasan')->firstOrFail();
        $this->actingAs($this->admin())->put('/admin/kelompok/halaqah/'.$group->id, ['second_staff_id' => $second->id])->assertSessionHasNoErrors();
        foreach ([['staff_id' => null], ['staff_id' => $second->id], ['second_staff_id' => User::where('username', 'nuraini')->value('id')]] as $assignment) {
            $this->put('/admin/kelompok/halaqah/'.$group->id, ['name' => 'Tidak disimpan', ...$assignment])->assertSessionHasErrors('second_staff_id');
        }
        $this->assertSame($group->name, $group->fresh()->name);
        $this->assertSame($group->musyrif_id, $group->fresh()->musyrif_id);
        $this->assertSame($second->id, $group->fresh()->second_musyrif_id);
    }
}
