import type { AiDocument, Database, KebugaranGrade, PengetahuanGrade, SchoolInfo, Teacher } from '../types';
import { defaultLogoDataUri } from './constants';
import {
  calcIMT,
  calcTKJI,
  fmtDate,
  fmtShortDate,
  getAllKeterampilanBanks,
  getAttendanceStats,
  getKeterampilanCriteria,
  getPengetahuanColumns,
  getSikapFormItems,
  getStudentSummary,
  groupGenderStats,
  kktpVal,
  sortedSessionsForClass,
  visibleTpsForMapel,
} from './calculations';

function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
}

export function buildKopSuratHtml(school: SchoolInfo, isPreview = false): string {
  const fallback = defaultLogoDataUri();
  const logoSrc = school.logo && school.logo.startsWith('data:image/') ? school.logo : fallback;
  const inner = `<div style="border-bottom:3px double #000000; padding-bottom:10px;">
    <div style="display:flex; align-items:center; justify-content:space-between; gap:14px;">
      <div style="width:64px; flex-shrink:0; text-align:center;">
        <img src="${esc(logoSrc)}" alt="Logo Sekolah" style="width:56px; height:56px; object-fit:contain; display:inline-block;" />
      </div>
      <div style="flex:1; text-align:center; line-height:1.3;">
        ${school.instansi ? `<div style="font-size:${isPreview ? '10px' : '11pt'}; font-weight:700; text-transform:uppercase; letter-spacing:0.35px;">${esc(school.instansi)}</div>` : ''}
        ${school.cabangDinas ? `<div style="font-size:${isPreview ? '9.5px' : '10.5pt'}; font-weight:700; text-transform:uppercase; letter-spacing:0.25px;">${esc(school.cabangDinas)}</div>` : ''}
        <div style="font-size:${isPreview ? '13.5px' : '14.5pt'}; font-weight:900; text-transform:uppercase; margin:2px 0;">${esc(school.nama || 'NAMA SEKOLAH')}</div>
        ${school.alamat ? `<div style="font-size:${isPreview ? '9.5px' : '9.5pt'};">${esc(school.alamat)}</div>` : ''}
      </div>
      <div style="width:64px; flex-shrink:0;"></div>
    </div>
  </div>`;
  return isPreview ? `<div class="kop-paper" style="padding:20px 22px 24px;">${inner}</div>` : `<div style="margin-bottom:12px;">${inner}</div>`;
}

function signBlockHtml(school: SchoolInfo, teacher: Teacher): string {
  return `<div class="no-break" style="margin-top:26px; display:flex; justify-content:space-between; font-size:10pt; color:#000000;">
    <div style="width:44%; text-align:center;">
      <div>Mengetahui,</div>
      <div>Kepala Sekolah</div>
      <div style="height:56px;"></div>
      <div style="font-weight:700; text-decoration:underline;">${esc(school.kepsekNama || '-')}</div>
      <div>NIP. ${esc(school.kepsekNip || '-')}</div>
    </div>
    <div style="width:44%; text-align:center;">
      <div>${esc(school.kota || '-')}, ${esc(fmtDate(school.tanggalCetak))}</div>
      <div>Guru Mata Pelajaran</div>
      <div style="height:56px;"></div>
      <div style="font-weight:700; text-decoration:underline;">${esc(teacher.nama || '-')}</div>
      <div>NIP. ${esc(teacher.nip || '-')}</div>
    </div>
  </div>`;
}

function metaHeader(db: Database, title: string, activeMapel: string, extra = ''): string {
  const mLabel = activeMapel === 'ALL' ? 'Semua Mapel' : activeMapel;
  return `<div style="text-align:center; margin-bottom:10px;">
    <div style="font-size:12pt; font-weight:700; text-transform:uppercase;">${esc(title)}</div>
    <div style="font-size:9.5pt;">Mapel ${esc(mLabel)} • Tahun Ajaran ${esc(db.settings.tahunAjaran)} • Semester ${esc(db.settings.semester)}${extra ? ' • ' + esc(extra) : ''}</div>
  </div>`;
}

export function triggerPrint(
  db: Database,
  teacher: Teacher,
  bodyHtml: string,
  landscape = false,
): void {
  let pg = document.getElementById('print-page-style') as HTMLStyleElement | null;
  if (!pg) {
    pg = document.createElement('style');
    pg.id = 'print-page-style';
    document.head.appendChild(pg);
  }
  pg.textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 11mm; }`;
  const root = document.getElementById('print-root');
  if (!root) return;
  root.innerHTML = `<div class="print-sheet">${buildKopSuratHtml(db.school, false)}${bodyHtml}${signBlockHtml(db.school, teacher)}</div>`;
  setTimeout(() => {
    window.print();
  }, 120);
}

export const printReports = {
  kelas(db: Database, teacher: Teacher, classes: Database['classes'], mapel: string) {
    const rows = classes
      .map(
        (c, i) =>
          `<tr><td style="text-align:center">${i + 1}</td><td>${esc(c.nama)}</td><td style="text-align:center">Fase ${esc(c.fase)}</td><td>${esc(c.waliKelas || '-')}</td><td style="text-align:center">${db.students.filter((s) => s.classId === c.id).length}</td></tr>`,
      )
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Kelas & Rombongan Belajar', mapel)}<table class="print-table"><thead><tr><th>No</th><th>Nama Kelas</th><th>Fase</th><th>Wali Kelas</th><th>Jumlah Siswa</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  siswa(db: Database, teacher: Teacher, classId: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const imt = calcIMT(s.tb, s.bb);
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nisn)}</td><td>${esc(s.nama)}</td><td style="text-align:center">${s.jk}</td><td style="text-align:center">${s.tb || '-'}</td><td style="text-align:center">${s.bb || '-'}</td><td style="text-align:center">${imt.val} (${imt.label})</td><td>${esc(s.medis || '-')}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Data Peserta Didik & Indeks Massa Tubuh', mapel, 'Kelas ' + clsName)}<table class="print-table"><thead><tr><th>No</th><th>NISN</th><th>Nama Siswa</th><th>L/P</th><th>TB (cm)</th><th>BB (kg)</th><th>IMT</th><th>Catatan Medis</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  kelompok(db: Database, teacher: Teacher, groupSetId: string, mapel: string) {
    const set = db.groups.find((g) => g.id === groupSetId);
    if (!set) return;
    const clsName = db.classes.find((c) => c.id === set.classId)?.nama || '-';
    const rows = set.items
      .map((it, i) => {
        const st = groupGenderStats(db.students, it.memberIds);
        const names = it.memberIds
          .map((mid) => {
            const s = db.students.find((x) => x.id === mid);
            return s ? `${esc(s.nama)} (${s.jk})` : '';
          })
          .filter(Boolean)
          .join(', ');
        return `<tr><td style="text-align:center">${i + 1}</td><td><strong>${esc(it.name)}</strong></td><td style="text-align:center">${st.kind} (${st.l}L/${st.p}P)</td><td>${names || '-'}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Kelompok Tugas', mapel, `Kelas ${clsName} • ${set.name}`)}<table class="print-table"><thead><tr><th style="width:36px">No</th><th style="width:150px">Nama Kelompok</th><th style="width:110px">Gender</th><th>Anggota</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  sarpras(db: Database, teacher: Teacher, mapel: string) {
    const rows = db.sarpras
      .map(
        (sp, i) =>
          `<tr><td style="text-align:center">${i + 1}</td><td>${esc(sp.nama)}</td><td>${esc(sp.kategori)}</td><td style="text-align:center">${sp.jumlah}</td><td style="text-align:center">${sp.baik}</td><td style="text-align:center">${sp.rusak}</td><td>${esc(sp.ket || '-')}</td></tr>`,
      )
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Inventaris Sarana dan Prasarana Penjas', mapel)}<table class="print-table"><thead><tr><th>No</th><th>Nama Alat</th><th>Kategori</th><th>Jumlah</th><th>Baik</th><th>Rusak</th><th>Keterangan</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  tp(db: Database, teacher: Teacher, mapel: string) {
    const rows = visibleTpsForMapel(db, mapel)
      .map(
        (t, i) =>
          `<tr><td style="text-align:center">${i + 1}</td><td style="text-align:center"><strong>${esc(t.kode)}</strong><br><span style="font-size:8pt">${esc(t.mapel || 'Penjas')}</span></td><td style="text-align:center">${esc(t.fase)}</td><td>${esc(t.elemen)}</td><td style="white-space:pre-line; vertical-align:top;">${esc(t.cp || '-')}</td><td style="white-space:pre-line; vertical-align:top;">${esc(t.tp || '-')}</td><td style="white-space:pre-line; vertical-align:top;">${esc(t.atp || '-')}</td><td style="text-align:center">${t.kktp}</td></tr>`,
      )
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar CP, TP, ATP & KKTP', mapel, 'Keputusan Kepala BKPDM No. 020 Tahun 2026')}<table class="print-table"><thead><tr><th>No</th><th>Kode</th><th>Fase</th><th>Elemen</th><th>Capaian Pembelajaran (CP)</th><th>Tujuan Pembelajaran (TP)</th><th>Alur Tujuan Pembelajaran (ATP)</th><th>KKTP</th></tr></thead><tbody>${rows}</tbody></table>`,
      true,
    );
  },

  aiDoc(db: Database, teacher: Teacher, doc: AiDocument, mapel: string) {
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, doc.title, mapel, `Fase ${doc.fase || 'F'} • ${doc.source}`)}<div style="white-space:pre-wrap; font-size:10pt; line-height:1.55; border:1px solid #d1d5db; padding:12px;">${esc(doc.content)}</div>`,
    );
  },

  absenRekap(db: Database, teacher: Teacher, classId: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const sessions = sortedSessionsForClass(db, classId, mapel);
    const cols = sessions.map((s) => `<th>P${s.meetingNo}<br><span style="font-size:7.5pt;font-weight:400">${fmtShortDate(s.date)}</span></th>`).join('');
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((st, i) => {
        const stat = getAttendanceStats(db, st.id, classId, mapel);
        const cells = sessions.map((s) => `<td style="text-align:center">${esc(s.records?.[st.id] || '-')}</td>`).join('');
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(st.nama)}</td><td style="text-align:center">${st.jk}</td>${cells}<td style="text-align:center">${stat.counts.H}</td><td style="text-align:center">${stat.counts.BS}</td><td style="text-align:center">${stat.counts.CD}</td><td style="text-align:center">${stat.counts.S}</td><td style="text-align:center">${stat.counts.I}</td><td style="text-align:center">${stat.counts.A}</td><td style="text-align:center"><strong>${stat.pct === null ? '-' : stat.pct + '%'}</strong></td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Matriks Rekap Kehadiran Peserta Didik', mapel, 'Kelas ' + clsName)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>L/P</th>${cols}<th>H</th><th>BS</th><th>CD</th><th>S</th><th>I</th><th>A</th><th>%</th></tr></thead><tbody>${rows}</tbody></table><div style="font-size:8pt;margin-top:6px;">Keterangan: H=Hadir (1), BS=Tanpa Baju OR (1), CD=Cedera (1), S=Sakit (0,5), I=Izin (0,5), A=Alpa (0)</div>`,
      true,
    );
  },

  absenBlanko(db: Database, teacher: Teacher, classId: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const cols = Array.from({ length: 12 }, (_, i) => `<th style="width:28px">P${i + 1}</th>`).join('');
    const emptyCells = Array.from({ length: 12 }, () => '<td></td>').join('');
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((st, i) => `<tr><td style="text-align:center">${i + 1}</td><td>${esc(st.nisn)}</td><td>${esc(st.nama)}</td><td style="text-align:center">${st.jk}</td>${emptyCells}</tr>`)
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Blanko Daftar Hadir Peserta Didik', mapel, 'Kelas ' + clsName)}<table class="print-table"><thead><tr><th style="width:32px">No</th><th style="width:90px">NISN</th><th>Nama Siswa</th><th style="width:36px">L/P</th>${cols}</tr></thead><tbody>${rows}</tbody></table>`,
      true,
    );
  },

  keterampilan(db: Database, teacher: Teacher, classId: string, tpId: string, rubricKey: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const bank = getAllKeterampilanBanks(db)[rubricKey] || { label: rubricKey };
    const crits = getKeterampilanCriteria(db, rubricKey);
    const tp = db.tps.find((t) => t.id === tpId);
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const g = db.grades.keterampilan.find((x) => x.studentId === s.id && x.tpId === tpId && x.rubricKey === rubricKey);
        const cells = crits.map((_, idx) => `<td style="text-align:center">${g?.criteria?.[idx] ?? '-'}</td>`).join('');
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td><td style="text-align:center">${s.jk}</td>${cells}<td style="text-align:center"><strong>${g?.score ?? '-'}</strong></td><td>${esc(g?.note || '-')}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Nilai Keterampilan (Praktik)', mapel, `Kelas ${clsName} • ${bank.label}${tp ? ' • ' + tp.kode : ''}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>L/P</th>${crits.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Nilai</th><th>Catatan</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  kebugaran(db: Database, teacher: Teacher, classId: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const r: Partial<KebugaranGrade> = db.grades.kebugaran.find((x) => x.studentId === s.id) || {};
        const calc = calcTKJI(s.jk, r);
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td><td style="text-align:center">${s.jk}</td><td style="text-align:center">${esc(r.lari60 || '-')}</td><td style="text-align:center">${esc(r.gantung || '-')}</td><td style="text-align:center">${esc(r.baring || '-')}</td><td style="text-align:center">${esc(r.loncat || '-')}</td><td style="text-align:center">${esc(r.lariJauh || '-')}</td><td style="text-align:center"><strong>${calc.score ?? '-'}</strong></td><td style="text-align:center">${esc(calc.category)}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Hasil Tes Kebugaran Jasmani (TKJI)', mapel, 'Kelas ' + clsName)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>L/P</th><th>Lari 60m</th><th>Pull Up / Gantung</th><th>Sit Up</th><th>Loncat</th><th>Lari Jauh</th><th>Skor</th><th>Kategori</th></tr></thead><tbody>${rows}</tbody></table>`,
      true,
    );
  },

  pengetahuan(db: Database, teacher: Teacher, classId: string, effMapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const cols = getPengetahuanColumns(db);
    const kktp = kktpVal(db);
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const r: Partial<PengetahuanGrade> = db.grades.pengetahuan.find((x) => x.studentId === s.id && (x.mapel || 'Penjas') === effMapel) || {};
        const vals = cols.map((c) => r[c.key]);
        const nums = vals.map((v) => (v === '' || v === undefined ? NaN : Number(v))).filter(Number.isFinite);
        const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null;
        const stat = avg === null ? '-' : avg >= kktp ? 'Tuntas' : 'Remidi';
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td>${vals.map((v) => `<td style="text-align:center">${v ?? '-'}</td>`).join('')}<td style="text-align:center"><strong>${avg ?? '-'}</strong></td><td style="text-align:center">${stat}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Nilai Pengetahuan', effMapel, `Kelas ${clsName} • KKTP ${kktp}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}<th>Rata-rata</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  sikap(db: Database, teacher: Teacher, classId: string, tpId: string, formKey: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const items = getSikapFormItems(db, formKey);
    const tp = db.tps.find((t) => t.id === tpId);
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const g = db.grades.sikap.find((x) => x.studentId === s.id && x.tpId === tpId && (x.formKey || 'default') === formKey);
        const cells = items.map((_, idx) => `<td style="text-align:center">${g?.criteria?.[idx] ?? '-'}</td>`).join('');
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td>${cells}<td style="text-align:center"><strong>${g?.score ?? '-'}</strong></td><td>${esc(g?.note || '-')}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Nilai Sikap & Sportivitas', mapel, `Kelas ${clsName}${tp ? ' • ' + tp.kode : ''}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th>${items.map((it) => `<th>${esc(it)}</th>`).join('')}<th>Nilai</th><th>Catatan</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  remedial(db: Database, teacher: Teacher, classId: string, effMapel: string, rule: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const kktp = kktpVal(db);
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((student) => {
        const sum = getStudentSummary(db, student.id, classId, effMapel);
        const originVal =
          rule === 'akhir' ? sum.rawAkhir : rule === 'keterampilan' ? sum.ket : rule === 'kebugaran' ? sum.kebugaran : rule === 'pengetahuan' ? sum.pengetahuan : sum.sikap;
        const rem = db.grades.remedial.find((r) => r.studentId === student.id && (r.mapel || 'Penjas') === effMapel);
        return { student, originVal, rem };
      })
      .filter((x) => x.originVal !== null && x.originVal < kktp)
      .map((x, i) => {
        const rVal = x.rem && x.rem.score !== '' ? Number(x.rem.score) : null;
        const st = rVal !== null && rVal >= kktp ? 'Tuntas (Remidi)' : 'Belum Tuntas';
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(x.student.nama)}</td><td style="text-align:center">${x.originVal ?? '-'}</td><td style="text-align:center">${kktp}</td><td style="text-align:center"><strong>${rVal ?? '-'}</strong></td><td style="text-align:center">${st}</td><td>${esc(x.rem?.note || '-')}</td></tr>`;
      })
      .join('') || `<tr><td colspan="7" style="text-align:center;">Semua siswa telah mencapai KKTP.</td></tr>`;
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Daftar Program Remedial Peserta Didik', effMapel, `Kelas ${clsName} • KKTP ${kktp}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Nilai Awal</th><th>KKTP</th><th>Perbaikan</th><th>Status</th><th>Catatan</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  },

  leger(db: Database, teacher: Teacher, classId: string, mapel: string) {
    const clsName = db.classes.find((c) => c.id === classId)?.nama || '-';
    const list = db.students.filter((s) => s.classId === classId).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rows = list
      .map((s, i) => {
        const sum = getStudentSummary(db, s.id, classId, mapel);
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td><td style="text-align:center">${s.jk}</td><td style="text-align:center">${sum.ket ?? '-'}</td><td style="text-align:center">${sum.kebugaran ?? '-'}</td><td style="text-align:center">${sum.pengetahuan ?? '-'}</td><td style="text-align:center">${sum.sikap ?? '-'}</td><td style="text-align:center">${sum.kehadiran === null ? '-' : sum.kehadiran + '%'}</td><td style="text-align:center">${sum.customAvg ?? '-'}</td><td style="text-align:center"><strong>${sum.akhir ?? '-'}${sum.remApplied ? ' (R)' : ''}</strong></td><td style="text-align:center"><strong>${sum.predikat}</strong></td><td style="text-align:center">${sum.status}</td><td style="font-size:8.5pt">${esc(sum.deskripsi)}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Leger Nilai Akhir (Rapor)', mapel, `Kelas ${clsName} • KKTP ${kktpVal(db)}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>L/P</th><th>Ket</th><th>Keb</th><th>Peng</th><th>Skp</th><th>Hadir</th><th>Kustom</th><th>Akhir</th><th>Pred</th><th>Status</th><th>Deskripsi Rapor</th></tr></thead><tbody>${rows}</tbody></table>`,
      true,
    );
  },
};
