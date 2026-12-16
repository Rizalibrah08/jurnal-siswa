<?php

namespace Tests\Feature;

use App\Models\SchoolSetting;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SchoolLogoTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        Storage::fake('local');
    }

    public function test_admin_can_upload_logo_and_guests_can_see_it_on_login(): void
    {
        $admin = User::whereJsonContains('roles', 'admin')->first();
        $this->actingAs($admin)->post('/admin/logo', ['logo' => UploadedFile::fake()->image('sekolah.png', 120, 120)])
            ->assertRedirect()->assertSessionHas('success');
        $setting = SchoolSetting::firstOrFail();
        Storage::disk('local')->assertExists($setting->logo_path);
        $this->post('/keluar');
        $this->get('/masuk')->assertInertia(fn ($page) => $page->where('school.logo_url', SchoolSetting::logoUrl()));
        $this->get('/logo-sekolah')->assertOk()->assertHeader('content-type', 'image/png');
    }

    public function test_only_admin_can_modify_school_logo(): void
    {
        $this->post('/admin/logo', ['logo' => UploadedFile::fake()->image('logo.png')])->assertRedirect('/masuk');
        $this->actingAs(Student::first()->user)->post('/admin/logo', ['logo' => UploadedFile::fake()->image('logo.png')])->assertForbidden();
        $this->delete('/admin/logo')->assertForbidden();
    }

    public function test_invalid_upload_preserves_existing_logo(): void
    {
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first());
        $this->post('/admin/logo', ['logo' => UploadedFile::fake()->image('valid.png')])->assertRedirect();
        $old = SchoolSetting::firstOrFail()->logo_path;
        $this->post('/admin/logo', ['logo' => UploadedFile::fake()->create('bad.svg', 1, 'image/svg+xml')])->assertSessionHasErrors('logo');
        $this->post('/admin/logo', ['logo' => UploadedFile::fake()->image('large.png')->size(2049)])->assertSessionHasErrors('logo');
        $this->assertSame($old, SchoolSetting::firstOrFail()->logo_path);
        Storage::disk('local')->assertExists($old);
    }

    public function test_admin_can_restore_default_logo(): void
    {
        $this->actingAs(User::whereJsonContains('roles', 'admin')->first());
        $this->post('/admin/logo', ['logo' => UploadedFile::fake()->image('valid.png')]);
        $old = SchoolSetting::firstOrFail()->logo_path;
        $this->delete('/admin/logo')->assertRedirect();
        $this->assertNull(SchoolSetting::logoUrl());
        Storage::disk('local')->assertMissing($old);
        $this->get('/logo-sekolah')->assertNotFound();
    }
}
