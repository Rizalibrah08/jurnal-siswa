<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>
@page { margin: 30px 32px; } body { font-family: DejaVu Sans, sans-serif; font-size: 10px; color: #193128; } h1 { font-size: 20px; margin: 5px 0; } h2 { font-size: 14px; margin: 20px 0 8px; } .brand { color: #13834d; font-weight: bold; } .muted { color:#63766c; } table { width:100%; border-collapse:collapse; margin:10px 0; table-layout:fixed; } th,td { border:1px solid #dce7df; padding:7px; text-align:left; word-wrap:break-word; vertical-align:top; } th { background:#eaf5ed; } .notes { line-height:1.65; } .day { page-break-before:always; } .day:first-of-type { page-break-before:auto; } tr { page-break-inside:avoid; } footer { position:fixed; bottom:-15px; font-size:8px; color:#63766c; }
</style></head><body>
<div class="brand">MBS KAMPUNG SAWAH</div><h1>{{ $daily ? 'Laporan harian santri' : 'Rekap kegiatan santri' }}</h1><p class="muted">Jurnal kegiatan di rumah · Dicetak {{ now()->format('d/m/Y H:i') }} WIB</p>
@foreach($journals->groupBy('student_id') as $group)
<h2>{{ $group->first()->student->name }} · {{ $group->first()->student->nis }}</h2>
@foreach($group as $j)
<h2>{{ $j->date->translatedFormat('l, d F Y') }}</h2>
<p>{{ $j->placement->schoolClass->name }} · Halaqoh {{ $j->placement->halaqah->name }} · {{ $j->period->name }}</p>
<p>{{ $j->complete() ? 'Lengkap' : 'Tidak lengkap' }} · {{ $j->label() }}</p>
<table><thead><tr><th>Kelompok</th><th>Kegiatan</th><th>Jawaban</th></tr></thead><tbody>
@foreach($j->activities() as $a)<tr><td>{{ $a->category }}</td><td>{{ $a->name }}</td><td>{{ $j->exempts($a) ? 'Haid' : (!array_key_exists($a->id,$j->answers ?? []) ? 'Belum diisi' : ($j->answers[$a->id] ? 'Terlaksana' : 'Belum terlaksana')) }}</td></tr>@endforeach
</tbody></table>
<div class="notes"><strong>Testimoni wali:</strong> {{ $j->testimony ?: 'Belum diisi' }}<br><strong>Saran:</strong> {{ $j->suggestion ?: 'Belum diisi' }}@if($j->correction_note)<br><strong>Catatan musyrif:</strong> {{ $j->correction_note }}@endif</div>
@endforeach @endforeach
<footer>Jurnal Santri — MBS Kampung Sawah</footer></body></html>
