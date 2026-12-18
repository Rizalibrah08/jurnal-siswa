<?php

namespace Tests\Feature;

use App\Models\Journal;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class PhotoCompressionTest extends TestCase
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

    public static function photoSizes(): array
    {
        return [
            'landscape' => ['jpg', 3200, 2400, 1600, 1200],
            'portrait' => ['jpg', 2400, 3200, 1200, 1600],
            'odd dimensions preserve proportions' => ['jpg', 2001, 1001, 1600, 800],
            'small photo is not enlarged' => ['jpg', 640, 480, 640, 480],
            'PNG becomes JPEG' => ['png', 2000, 1000, 1600, 800],
            'WebP becomes JPEG' => ['webp', 2000, 1000, 1600, 800],
        ];
    }

    #[DataProvider('photoSizes')]
    public function test_new_upload_is_compressed_and_remains_viewable(string $extension, int $width, int $height, int $expectedWidth, int $expectedHeight): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $activity = $journal->activities()->firstWhere('category', 'Murojaah');
        $journal->update(['answers' => [$activity->id => true]]);
        $photo = UploadedFile::fake()->image('foto.'.$extension, $width, $height);
        $originalSize = filesize($photo->getRealPath());
        Storage::disk('local')->put('photos/historical.jpg', 'unchanged historical photo');

        $this->actingAs($journal->student->user)
            ->post('/jurnal/'.$journal->id.'/foto', ['version' => 0, 'photo' => $photo])
            ->assertOk()->assertJsonPath('has_photo', true);

        $bytes = Storage::disk('local')->get($journal->fresh()->photo_path);
        $info = getimagesizefromstring($bytes);
        $this->assertSame($expectedWidth, $info[0]);
        $this->assertSame($expectedHeight, $info[1]);
        $this->assertSame('image/jpeg', $info['mime']);
        $decoded = imagecreatefromstring($bytes);
        $this->assertInstanceOf(\GdImage::class, $decoded);
        ob_start();
        imagejpeg($decoded, null, 75);
        $this->assertSame(hash('sha256', $bytes), hash('sha256', ob_get_clean()));
        if ($extension === 'jpg' && $width > 1600) {
            $this->assertLessThan($originalSize, strlen($bytes));
        }
        $this->assertCount(2, Storage::disk('local')->allFiles('photos'));
        $this->assertSame('unchanged historical photo', Storage::disk('local')->get('photos/historical.jpg'));

        $this->get('/jurnal/'.$journal->id.'/foto')->assertOk()->assertHeader('content-type', 'image/jpeg');
    }

    public function test_transparent_upload_has_a_white_background_instead_of_black(): void
    {
        $journal = Journal::whereDate('date', today())->firstOrFail();
        $activity = $journal->activities()->firstWhere('category', 'Murojaah');
        $journal->update(['answers' => [$activity->id => true]]);
        $image = imagecreatetruecolor(20, 20);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
        ob_start();
        imagepng($image);
        $photo = UploadedFile::fake()->createWithContent('transparent.png', ob_get_clean());

        $this->actingAs($journal->student->user)
            ->post('/jurnal/'.$journal->id.'/foto', ['version' => 0, 'photo' => $photo])->assertOk();

        $decoded = imagecreatefromstring(Storage::disk('local')->get($journal->fresh()->photo_path));
        $color = imagecolorsforindex($decoded, imagecolorat($decoded, 10, 10));
        $this->assertSame(255, $color['red']);
        $this->assertSame(255, $color['green']);
        $this->assertSame(255, $color['blue']);
    }
}
