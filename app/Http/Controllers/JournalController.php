<?php

namespace App\Http\Controllers;

use App\Models\Audit;
use App\Models\Halaqah;
use App\Models\Journal;
use App\Models\Notice;
use App\Models\Period;
use App\Models\Placement;
use App\Models\SchoolClass;
use App\Services\JournalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class JournalController extends Controller
{
    public function __construct(private JournalService $service) {}

    public function index(Request $request)
    {
        $role = session('role', $request->user()->roles[0]);
        $canReview = in_array($role, ['admin', 'musyrif', 'wali_kelas'], true);
        $reviewQueue = $request->is('laporan') && $request->filled('queue');
        if ($reviewQueue) {
            abort_unless($canReview, 403);
            $request->validate(['queue' => 'required|string|in:review']);
            $request->merge(['status' => 'pending']);
        }
        if ($request->is('jurnal') && ! $request->user()->hasRole('wali')) {
            return redirect('/laporan');
        }
        $this->service->materialize();
        $staffDashboard = $request->is('beranda') && session('role', $request->user()->roles[0]) !== 'wali';
        $query = $this->service->visible($request->user());
        foreach (['period_id', 'student_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->integer($filter));
            }
        }
        if ($request->filled('class_id')) {
            $query->whereHas('placement', fn ($q) => $q->where('class_id', $request->integer('class_id')));
        }
        if ($request->filled('halaqah_id')) {
            $query->whereHas('placement', fn ($q) => $q->where('halaqah_id', $request->integer('halaqah_id')));
        }
        if ($request->filled('date') && ! $staffDashboard) {
            $query->whereDate('date', $request->date);
        }
        $reviewQueueCount = $request->is('laporan') && $canReview
            ? (clone $query)->where('status', 'pending')->count()
            : null;
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        $dashboardSummary = null;
        if ($staffDashboard) {
            $validated = $request->validate([
                'range' => 'sometimes|string|in:daily,weekly,monthly',
                'date' => 'sometimes|required|date_format:Y-m-d|before_or_equal:'.today()->toDateString(),
            ]);
            $range = $validated['range'] ?? 'daily';
            $anchor = Carbon::parse($validated['date'] ?? today()->toDateString());
            $start = match ($range) {
                'weekly' => $anchor->copy()->startOfWeek(1),
                'monthly' => $anchor->copy()->startOfMonth(),
                default => $anchor->copy(),
            };
            $end = match ($range) {
                'weekly' => $anchor->copy()->endOfWeek(7)->min(today()),
                'monthly' => $anchor->copy()->endOfMonth()->min(today()),
                default => $anchor->copy(),
            };
            $query->whereBetween('date', [$start->toDateString(), $end->toDateString()]);
            $summaryJournals = (clone $query)->setEagerLoads([])->with('period.activities')->get();
            $totals = $this->service->summarize($summaryJournals);
            $dashboardSummary = [
                'range' => $range, 'anchor_date' => $anchor->toDateString(), 'start_date' => $start->toDateString(), 'end_date' => $end->toDateString(),
                'date_label' => $range === 'daily' ? $end->translatedFormat('l, d F Y') : $start->translatedFormat('d M Y').' – '.$end->translatedFormat('d M Y'),
                'total' => $totals['total'], 'complete' => $totals['complete'], 'sent' => $totals['sent'],
                'students' => $summaryJournals->pluck('student_id')->unique()->count(),
                'haid' => $summaryJournals->where('is_haid', true)->count(),
            ];
        }
        $teacherReport = $request->is('laporan') && session('role', $request->user()->roles[0]) === 'wali_kelas';
        $summary = null;
        $teacherSummary = null;
        if ($request->is('laporan')) {
            $reportQuery = (clone $query)->setEagerLoads([])->with('period.activities');
            if ($teacherReport) {
                $reportQuery->with(['student', 'placement.schoolClass', 'placement.halaqah']);
            }
            $reportJournals = $reportQuery->get();
            $summary = $this->service->summarize($reportJournals);
            $teacherSummary = $teacherReport ? $this->service->summarizeStudents($reportJournals) : null;
        }
        if ($reviewQueue) {
            $query->orderByRaw('COALESCE(submitted_at, created_at)')->orderBy('date')->orderBy('id');
        } else {
            $query->orderByDesc('date')->orderBy('student_id');
        }
        $page = $query->paginate($request->is('beranda') ? 100 : 30)->withQueryString();
        $journals = $teacherReport && ! $reviewQueue && ! $request->filled('student_id') ? collect() : $page->getCollection()->map(fn ($j) => $this->service->payload($j));
        $all = $this->service->visible($request->user());
        $placements = Placement::whereIn('id', (clone $all)->select('journals.placement_id'));

        return Inertia::render($request->is('beranda') ? 'Dashboard' : ($request->is('jurnal') ? 'JournalList' : ($teacherReport ? 'TeacherReports' : 'Reports')), [
            'dashboard_summary' => $dashboardSummary,
            'teacher_summary' => $teacherSummary,
            'review_queue_count' => $reviewQueueCount,
            'summary' => $summary,
            'journals' => $journals, 'pagination' => ['links' => $page->linkCollection(), 'total' => $page->total(), 'from' => $page->firstItem(), 'to' => $page->lastItem()],
            'periods' => Period::whereIn('id', (clone $all)->select('journals.period_id'))->orderByDesc('start_date')->get(),
            'student' => $request->user()->hasRole('wali') ? $request->user()->student?->load('schoolClass', 'halaqah') : null,
            'classes' => SchoolClass::whereIn('id', (clone $placements)->select('class_id'))->get(['id', 'name']),
            'halaqahs' => Halaqah::whereIn('id', (clone $placements)->select('halaqah_id'))->get(['id', 'name']), 'filters' => $request->only('period_id', 'class_id', 'halaqah_id', 'date', 'status', 'student_id', 'queue'),
        ]);
    }

    public function show(Request $request, Journal $journal)
    {
        $this->service->authorize($journal, $request->user());

        return Inertia::render($request->user()->hasRole('wali') && $journal->editable() ? 'Journal' : 'ReportDetail', ['journal' => $this->service->payload($journal)]);
    }

    public function report(Request $request, Journal $journal)
    {
        $this->service->authorize($journal, $request->user());

        return Inertia::render('ReportDetail', ['journal' => $this->service->payload($journal)]);
    }

    private function owner(Request $request, Journal $journal): void
    {
        abort_unless($request->user()->hasRole('wali') && $journal->student->user_id === $request->user()->id, 403);
    }

    public function save(Request $request, Journal $journal)
    {
        $this->owner($request, $journal);
        $data = $request->validate(['is_haid' => 'sometimes|required|boolean', 'version' => 'required|integer|min:0', 'answers' => 'sometimes|array|max:100', 'answers.*' => 'nullable|boolean', 'testimony' => 'sometimes|nullable|string|max:5000', 'suggestion' => 'sometimes|nullable|string|max:5000']);

        return response()->json($this->service->payload($this->service->save($journal, $data)));
    }

    public function availability(Request $request, Journal $journal): JsonResponse
    {
        $this->owner($request, $journal);

        return response()->json(['activities' => $this->service->activityAvailability($journal)])->header('Cache-Control', 'private, no-store');
    }

    public function send(Request $request, Journal $journal)
    {
        $this->owner($request, $journal);
        $request->validate(['version' => 'required|integer|min:0']);
        $updated = DB::transaction(function () use ($journal, $request) {
            $j = Journal::lockForUpdate()->findOrFail($journal->id);
            $this->service->writable($j, $request->integer('version'));
            if ($j->activities()->contains(fn ($activity) => ! $j->exempts($activity) && ! $activity->availableFor($j))) {
                throw ValidationException::withMessages(['answers' => 'Masih ada kegiatan yang belum waktunya diisi. Kirim laporan setelah seluruh kegiatan dibuka.']);
            }
            if (! $j->complete()) {
                throw ValidationException::withMessages($j->missingFields());
            }
            if ($j->status !== 'pending') {
                $j->status = 'pending';
                $j->submitted_at = now();
                $j->reviewed_at = null;
                $j->auto_reviewed_at = null;
                $j->reviewer_id = null;
                $j->version++;
                $j->save();
                Audit::record('Kirim laporan', 'jurnal:'.$j->id);
            }

            return $j;
        });

        return response()->json($this->service->payload($updated));
    }

    public function photo(Request $request, Journal $journal)
    {
        $this->owner($request, $journal);
        $request->validate(['version' => 'required|integer|min:0', 'photo' => 'required|file|mimes:jpg,jpeg,png,webp|max:5120']);
        $file = $request->file('photo');
        $info = @getimagesize($file->getRealPath());
        if (! $info || $info[0] * $info[1] > 30000000) {
            throw ValidationException::withMessages(['photo' => 'Gambar tidak valid atau resolusinya terlalu besar.']);
        }
        abort_unless(extension_loaded('gd'), 503, 'Pemroses gambar belum tersedia pada server.');
        $image = @imagecreatefromstring(file_get_contents($file->getRealPath()));
        if (! $image) {
            throw ValidationException::withMessages(['photo' => 'Foto tidak dapat dibaca.']);
        }
        $scale = min(1, 1600 / max($info[0], $info[1]));
        $width = max(1, (int) round($info[0] * $scale));
        $height = max(1, (int) round($info[1] * $scale));
        $compressed = imagecreatetruecolor($width, $height);
        if (! $compressed) {
            abort(503, 'Foto belum dapat diproses. Coba unggah kembali.');
        }
        imagefill($compressed, 0, 0, imagecolorallocate($compressed, 255, 255, 255));
        if (! imagecopyresampled($compressed, $image, 0, 0, 0, 0, $width, $height, $info[0], $info[1])) {
            abort(503, 'Foto belum dapat diproses. Coba unggah kembali.');
        }
        // Re-encode pixels to strip EXIF and location metadata before storing privately.
        ob_start();
        try {
            $encoded = imagejpeg($compressed, null, 75);
            $bytes = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        unset($image, $compressed);
        if (! $encoded || ! is_string($bytes) || $bytes === '') {
            abort(503, 'Foto belum dapat diproses. Coba unggah kembali.');
        }
        $path = 'photos/'.Str::uuid().'.jpg';
        try {
            $updated = DB::transaction(function () use ($journal, $request, $path, $bytes) {
                $j = Journal::lockForUpdate()->findOrFail($journal->id);
                $this->service->writable($j, $request->integer('version'));
                abort_unless($j->needsPhoto(), 422, 'Foto hanya diperlukan jika ada murojaah terlaksana.');
                if (! Storage::disk('local')->put($path, $bytes)) {
                    abort(503, 'Foto belum tersimpan. Coba unggah kembali.');
                }
                $old = $j->photo_path;
                $j->photo_path = $path;
                $j->photo_evidence = true;
                $j->photo_purged_at = null;
                if ($j->status === 'reviewed') {
                    $j->status = 'pending';
                    $j->reviewed_at = null;
                    $j->auto_reviewed_at = null;
                    $j->reviewer_id = null;
                }
                $j->version++;
                $j->save();
                Audit::record('Ganti foto', 'jurnal:'.$j->id);
                if ($old) {
                    DB::afterCommit(fn () => Storage::disk('local')->delete($old));
                }

                return $j;
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }

        return response()->json($this->service->payload($updated));
    }

    public function viewPhoto(Request $request, Journal $journal)
    {
        $this->service->authorize($journal, $request->user());
        abort_unless($journal->photo_path && Storage::disk('local')->exists($journal->photo_path), 404);

        return response()->file(Storage::disk('local')->path($journal->photo_path), ['Cache-Control' => 'private, no-store', 'Content-Type' => 'image/jpeg']);
    }

    public function review(Request $request, Journal $journal)
    {
        $this->service->authorize($journal, $request->user());
        abort_unless(in_array(session('role', $request->user()->roles[0]), ['admin', 'musyrif', 'wali_kelas'], true), 403);
        $data = $request->validate(['version' => 'required|integer', 'decision' => 'required|in:reviewed,correction', 'note' => 'required_if:decision,correction|nullable|string|max:2000']);
        DB::transaction(function () use ($journal, $data) {
            $j = Journal::lockForUpdate()->findOrFail($journal->id);
            abort_if($j->version !== (int) $data['version'], 409, 'Laporan berubah. Muat ulang sebelum meninjau.');
            abort_unless($j->status === 'pending', 422, 'Hanya laporan menunggu tinjauan yang dapat diperiksa.');
            $j->update(['status' => $data['decision'], 'reviewer_id' => auth()->id(), 'reviewed_at' => now(), 'auto_reviewed_at' => null, 'correction_note' => $data['decision'] === 'correction' ? $data['note'] : null, 'version' => $j->version + 1]);
            if ($data['decision'] === 'correction') {
                Notice::create(['user_id' => $j->student->user_id, 'key' => 'correction:'.$j->id.':'.$j->version, 'message' => 'Perbaiki jurnal '.$j->date->translatedFormat('d F Y').': '.$data['note'], 'url' => '/jurnal/'.$j->id]);
            }
            Audit::record('Tinjau laporan', 'jurnal:'.$j->id, $data);
        });

        return back()->with('success', 'Hasil tinjauan tersimpan.');
    }

    public function reopen(Request $request, Journal $journal)
    {
        abort_unless($request->user()->hasRole('admin'), 403);
        $data = $request->validate(['until' => 'required|date|after:now', 'reason' => 'required|string|max:2000']);
        DB::transaction(function () use ($journal, $data) {
            $j = Journal::lockForUpdate()->findOrFail($journal->id);
            $j->update(['reopened_until' => $data['until'], 'version' => $j->version + 1]);
            Notice::create(['user_id' => $j->student->user_id, 'key' => 'reopen:'.$j->id.':'.$j->version, 'message' => 'Jurnal dibuka kembali sampai '.$data['until'].'. '.$data['reason'], 'url' => '/jurnal/'.$j->id]);
            Audit::record('Buka kembali jurnal', 'jurnal:'.$j->id, $data);
        });

        return back()->with('success', 'Jurnal dibuka kembali sesuai tenggat baru.');
    }
}
