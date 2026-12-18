<?php

namespace Tests\Feature;

use App\Models\Halaqah;
use App\Models\SchoolClass;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StaffEditTest extends TestCase
{
    use RefreshDatabase;

    private function staff(array $attributes = []): User
    {
        return User::factory()->create([...['username' => fake()->unique()->lexify('petugas_????????'), 'roles' => ['musyrif'], 'active' => true, 'must_change_password' => false], ...$attributes]);
    }

    public function test_admin_can_edit_staff_without_changing_password_or_assignments(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff();
        $password = $staff->password;
        $halaqah = Halaqah::create(['name' => 'Al Fatih', 'musyrif_id' => $staff->id]);

        $this->actingAs($admin)->from('/admin/petugas')->put('/admin/petugas/'.$staff->id, [
            'name' => 'Nama Baru', 'username' => 'petugas_baru', 'roles' => ['musyrif', 'wali_kelas'],
        ])->assertRedirect('/admin/petugas')->assertSessionHas('success');

        $this->assertSame('Nama Baru', $staff->fresh()->name);
        $this->assertSame('petugas_baru', $staff->fresh()->username);
        $this->assertSame(['musyrif', 'wali_kelas'], $staff->fresh()->roles);
        $this->assertSame($password, $staff->fresh()->password);
        $this->assertFalse($staff->fresh()->must_change_password);
        $this->assertSame($staff->id, $halaqah->fresh()->musyrif_id);
        $this->assertDatabaseHas('audits', ['user_id' => $admin->id, 'action' => 'Ubah petugas', 'subject' => 'akun:'.$staff->id]);
    }

    public function test_staff_can_keep_own_username_but_cannot_use_another_accounts_username(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff();
        $data = ['name' => 'Nama Baru', 'username' => $staff->username, 'roles' => $staff->roles];

        $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, $data)->assertSessionHasNoErrors();
        $this->assertSame('Nama Baru', $staff->fresh()->name);
        $this->put('/admin/petugas/'.$staff->id, [...$data, 'username' => $admin->username])->assertSessionHasErrors('username');
        $this->assertSame($data['username'], $staff->fresh()->username);
    }

    public function test_non_admin_and_guests_cannot_edit_staff(): void
    {
        $staff = $this->staff();
        $data = ['name' => 'Tidak boleh', 'username' => 'changed', 'roles' => ['admin']];
        $this->put('/admin/petugas/'.$staff->id, $data)->assertRedirect('/masuk');
        $this->actingAs($staff)->put('/admin/petugas/'.$staff->id, $data)->assertForbidden();
        $this->assertSame(['musyrif'], $staff->fresh()->roles);
    }

    public function test_guardian_accounts_cannot_be_edited_as_staff(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $guardian = $this->staff(['roles' => ['wali']]);
        $this->actingAs($admin)->put('/admin/petugas/'.$guardian->id, [
            'name' => 'Wali', 'username' => 'wali_baru', 'roles' => ['admin'],
        ])->assertForbidden();
        $this->assertSame(['wali'], $guardian->fresh()->roles);
    }

    public function test_invalid_staff_details_are_rejected_without_saving(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff();
        $originalName = $staff->name;
        foreach ([[], ['wali'], ['musyrif', 'musyrif']] as $roles) {
            $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, [
                'name' => '', 'username' => 'invalid username', 'roles' => $roles,
            ])->assertSessionHasErrors(['name', 'username', $roles === [] ? 'roles' : 'roles.0']);
        }
        $this->assertSame($originalName, $staff->fresh()->name);
    }

    public function test_admin_cannot_remove_their_own_admin_role(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $this->actingAs($admin)->put('/admin/petugas/'.$admin->id, [
            'name' => $admin->name, 'username' => $admin->username, 'roles' => ['musyrif'],
        ])->assertSessionHasErrors('roles');
        $this->assertSame(['admin'], $admin->fresh()->roles);
    }

    public function test_assigned_roles_cannot_be_removed_until_the_assignment_is_transferred(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff(['roles' => ['musyrif', 'wali_kelas']]);
        Halaqah::create(['name' => 'Al Fatih', 'musyrif_id' => $staff->id]);
        SchoolClass::create(['name' => 'Kelas 8A', 'teacher_id' => $staff->id]);

        foreach ([['musyrif'], ['wali_kelas']] as $roles) {
            $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, [
                'name' => $staff->name, 'username' => $staff->username, 'roles' => $roles,
            ])->assertSessionHasErrors('roles');
        }
        $this->assertSame(['musyrif', 'wali_kelas'], $staff->fresh()->roles);
    }

    public function test_changing_roles_invalidates_existing_staff_sessions(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff(['roles' => ['musyrif', 'wali_kelas']]);
        DB::table('sessions')->insert(['id' => 'staff-session', 'user_id' => $staff->id, 'payload' => '', 'last_activity' => time()]);

        $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, [
            'name' => $staff->name, 'username' => $staff->username, 'roles' => ['wali_kelas'],
        ])->assertSessionHasNoErrors();
        $this->assertSame(['wali_kelas'], $staff->fresh()->roles);
        $this->assertDatabaseMissing('sessions', ['id' => 'staff-session']);
    }

    public function test_admin_can_deactivate_and_reactivate_staff_and_deactivation_revokes_access(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $staff = $this->staff(['password' => 'PasswordSantri!2026']);
        $data = $staff->only('name', 'username', 'roles');
        DB::table('sessions')->insert(['id' => 'inactive-staff-session', 'user_id' => $staff->id, 'payload' => '', 'last_activity' => time()]);

        $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, [...$data, 'active' => false])->assertSessionHasNoErrors();
        $this->assertFalse($staff->fresh()->active);
        $this->assertDatabaseMissing('sessions', ['id' => 'inactive-staff-session']);
        $this->actingAs($staff->fresh())->get('/beranda')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->post('/masuk', ['username' => $staff->username, 'password' => 'PasswordSantri!2026'])->assertSessionHasErrors('password');

        $this->actingAs($admin)->put('/admin/petugas/'.$staff->id, [...$data, 'active' => true])->assertSessionHasNoErrors();
        $this->assertTrue($staff->fresh()->active);
        $this->app['auth']->forgetGuards();
        $this->post('/masuk', ['username' => $staff->username, 'password' => 'PasswordSantri!2026'])->assertRedirect('/beranda');
        $this->assertAuthenticatedAs($staff);
    }

    public function test_admin_cannot_deactivate_their_own_account(): void
    {
        $admin = $this->staff(['roles' => ['admin']]);
        $this->actingAs($admin)->put('/admin/petugas/'.$admin->id, [
            ...$admin->only('name', 'username', 'roles'), 'active' => false,
        ])->assertSessionHasErrors('active');
        $this->assertTrue($admin->fresh()->active);
    }
}
