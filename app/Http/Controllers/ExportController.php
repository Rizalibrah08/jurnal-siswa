<?php

namespace App\Http\Controllers;

use App\Models\Audit;
use App\Services\JournalService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class ExportController extends Controller
{
    public function __construct(private JournalService $service) {}

    public function download(Request $request, string $format)
    {
        abort_unless(in_array($format, ['pdf', 'xlsx', 'zip']), 404);
        $role = session('role', $request->user()->roles[0]);
        abort_if($role === 'wali' && $format !== 'pdf', 403);
        abort_if($format === 'zip' && $role !== 'admin', 403);
        $this->service->materialize();
        $query = $this->service->visible($request->user());
        foreach (['period_id', 'student_id', 'id'] as $f) {
            if ($request->filled($f)) {
                $query->where($f, $request->integer($f));
            }
        }
        foreach (['class_id', 'halaqah_id'] as $f) {
            if ($request->filled($f)) {
                $query->whereHas('placement', fn ($q) => $q->where($f, $request->integer($f)));
            }
        }
        if ($request->filled('date')) {
            $query->whereDate('date', $request->date);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        $journals = $query->orderBy('student_id')->orderBy('date')->get();
        abort_if($journals->isEmpty(), 404, 'Tidak ada laporan sesuai filter.');
        Audit::record('Ekspor '.$format, 'laporan', ['count' => $journals->count(), 'filters' => $request->only('period_id', 'student_id', 'class_id', 'halaqah_id', 'date', 'id', 'status')]);
        if ($format === 'pdf') {
            return Pdf::loadView('report', ['journals' => $journals, 'daily' => $request->filled('id') || $request->filled('date')])->setPaper('a4')->download('laporan-santri.pdf');
        }
        $temp = tempnam(sys_get_temp_dir(), 'jurnal-');
        if ($format === 'zip') {
            $zip = new \ZipArchive;
            $zip->open($temp, \ZipArchive::OVERWRITE);
            foreach ($journals as $j) {
                if ($j->photo_path && Storage::disk('local')->exists($j->photo_path)) {
                    $zip->addFile(Storage::disk('local')->path($j->photo_path), 'santri-'.$j->student_id.'/'.$j->date->toDateString().'.jpg');
                }
            }
            $zip->addFromString('keterangan.txt', 'Foto yang masih berada dalam masa simpan. Foto yang telah dihapus tidak disertakan.');
            $zip->close();

            return response()->download($temp, 'foto-murojaah.zip')->deleteFileAfterSend();
        }
        $book = new Spreadsheet;
        $sheet = $book->getActiveSheet();
        $sheet->setTitle('Rekap Santri');
        $sheet->fromArray([['NIS', 'Santri', 'Kelas', 'Halaqoh', 'Periode', 'Tanggal', 'Kegiatan', 'Jawaban', 'Foto', 'Testimoni', 'Saran', 'Status tinjauan']]);
        $row = 2;
        foreach ($journals as $j) {
            foreach ($j->activities() as $a) {
                $answer = $j->answers[$a->id] ?? null;
                $values = [$j->student->nis, $j->student->name, $j->placement->schoolClass->name, $j->placement->halaqah->name, $j->period->name, $j->date->toDateString(), $a->name, $j->exempts($a) ? 'Haid' : ($answer === null ? 'Belum diisi' : ($answer ? 'Terlaksana' : 'Belum terlaksana')), $j->photo_path ? 'Ada' : ($j->photo_purged_at ? 'Dihapus sesuai retensi' : 'Belum ada'), $j->testimony, $j->suggestion, $j->label()];
                foreach ($values as $col => $value) {
                    $sheet->setCellValueExplicit([$col + 1, $row], (string) $value, DataType::TYPE_STRING);
                }
                $row++;
            }
        }
        $sheet->getStyle('A1:L1')->getFont()->setBold(true)->getColor()->setARGB('FFFFFFFF');
        $sheet->getStyle('A1:L1')->getFill()->setFillType('solid')->getStartColor()->setARGB('FF13834D');
        foreach (range('A', 'L') as $col) {
            $sheet->getColumnDimension($col)->setWidth(in_array($col, ['J', 'K']) ? 45 : 23);
        }
        $sheet->freezePane('A2');
        $sheet->setAutoFilter('A1:L'.($row - 1));
        (new Xlsx($book))->save($temp);

        return response()->download($temp, 'rekap-santri.xlsx')->deleteFileAfterSend();
    }
}
