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
use Illuminate\Http\Request;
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
        if ($request->is('jurnal') && ! $request->user()->hasRole('wali')) {
            return redirect('/laporan');
        }
        $this->service->materialize();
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
        if ($request->filled('date')) {
            $query->whereDate('date', $request->date);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->is('beranda') && ! $request->user()->hasRole('wali')) {
            $query->whereDate('date', today());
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
        $page = $query->orderByDesc('date')->orderBy('student_id')->paginate($request->is('beranda') ? 100 : 30)->withQueryString();
        $journals = $teacherReport && ! $request->filled('student_id') ? collect() : $page->getCollection()->map(fn ($j) => $this->service->payload($j));
        $all = $this->service->visible($request->user());
        $placements = Placement::whereIn('id', (clone $all)->select('journals.placement_id'));

        return Inertia::render($request->is('beranda') ? 'Dashboard' : ($request->is('jurnal') ? 'JournalList' : ($teacherReport ? 'TeacherReports' : 'Reports')), [
            'teacher_summary' => $teacherSummary,
            'summary' => $summary,
            'journals' => $journals, 'pagination' => ['links' => $page->linkCollection(), 'total' => $page->total(), 'from' => $page->firstItem(), 'to' => $page->lastItem()],
            'periods' => Period::whereIn('id', (clone $all)->select('journals.period_id'))->orderByDesc('start_date')->get(),
            'student' => $request->user()->hasRole('wali') ? $request->user()->student?->load('schoolClass', 'halaqah') : null,
            'classes' => SchoolClass::whereIn('id', (clone $placements)->select('class_id'))->get(['id', 'name']),
            'halaqahs' => Halaqah::whereIn('id', (clone $placements)->select('halaqah_id'))->get(['id', 'name']), 'filters' => $request->only('period_id', 'class_id', 'halaqah_id', 'date', 'status', 'student_id'),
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
        $data = $request->validate(['version' => 'required|integer|min:0', 'answers' => 'sometimes|array|max:100', 'answers.*' => 'boolean', 'testimony' => 'sometimes|nullable|string|max:5000', 'suggestion' => 'sometimes|nullable|string|max:5000']);

        return response()->json($this->service->payload($this->service->save($journal, $data)));
    }

    public function send(Request $request, Journal $journal)
    {
        $this->owner($request, $journal);
        $request->validate(['version' => 'required|integer|min:0']);
        $updated = DB::transaction(function () use ($journal, $request) {
            $j = Journal::lockForUpdate()->findOrFail($journal->id);
            $this->service->writable($j, $request->integer('version'));
            if (! $j->complete()) {
                throw ValidationException::withMessages($j->missingFields());
            }
            if ($j->status !== 'pending') {
                $j->status = 'pending';
                $j->submitted_at = now();
                $j->reviewed_at = null;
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
        // Re-encode pixels to strip EXIF and location metadata before storing privately.
        ob_start();
        imagejpeg($image, null, 85);
        $bytes = ob_get_clean();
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
        abort_unless(session('role', $request->user()->roles[0]) === 'musyrif', 403);
        $data = $request->validate(['version' => 'required|integer', 'decision' => 'required|in:reviewed,correction', 'note' => 'required_if:decision,correction|nullable|string|max:2000']);
        DB::transaction(function () use ($journal, $data) {
            $j = Journal::lockForUpdate()->findOrFail($journal->id);
            abort_if($j->version !== (int) $data['version'], 409, 'Laporan berubah. Muat ulang sebelum meninjau.');
            abort_unless($j->status === 'pending', 422, 'Hanya laporan menunggu tinjauan yang dapat diperiksa.');
            $j->update(['status' => $data['decision'], 'reviewer_id' => auth()->id(), 'reviewed_at' => now(), 'correction_note' => $data['decision'] === 'correction' ? $data['note'] : null, 'version' => $j->version + 1]);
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
