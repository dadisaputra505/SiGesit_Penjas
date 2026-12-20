import type {
  AiDocument,
  Database,
  KebugaranGrade,
  KeterampilanGrade,
  PengetahuanGrade,
  RemedialGrade,
  SchoolInfo,
  SikapGrade,
  Teacher,
} from '../types';
import { defaultLogoDataUri } from './constants';
import {
  calcAttendanceStatsFromSessions,
  calcIMT,
  calcTKJI,
  fmtDate,
  fmtShortDate,
  getAllKeterampilanBanks,
  getClassSummaries,
  getKeterampilanCriteria,
  getPengetahuanColumns,
  getSikapFormItems,
  groupGenderStats,
  kktpVal,
  sortedSessionsForClass,
  visibleTpsForMapel,
} from './calculations';

const ESC_MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, (m) => ESC_MAP[m]);
}

let cachedDefaultLogo = '';
function getDefaultLogo(): string {
  if (!cachedDefaultLogo) cachedDefaultLogo = defaultLogoDataUri();
  return cachedDefaultLogo;
}

function resolveLogoSrc(school: SchoolInfo): string {
  return school.logo && school.logo.startsWith('data:image/') ? school.logo : getDefaultLogo();
}

export function buildKopSuratHtml(school: SchoolInfo, isPreview = false): string {
  const logoSrc = resolveLogoSrc(school).replace(/"/g, '&quot;');
  const inner = `<div style="border-bottom:3px double #000000; padding-bottom:10px;">
    <div style="display:flex; align-items:center; justify-content:space-between; gap:14px;">
      <div style="width:64px; flex-shrink:0; text-align:center;">
        <img src="${logoSrc}" alt="Logo Sekolah" decoding="sync" style="width:56px; height:56px; object-fit:contain; display:inline-block;" />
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
  return `<div class="no-break" style="margin-top:24px; display:flex; justify-content:space-between; font-size:10pt; color:#000000;">
    <div style="width:44%; text-align:center;">
      <div>Mengetahui,</div>
      <div>Kepala Sekolah</div>
      <div style="height:52px;"></div>
      <div style="font-weight:700; text-decoration:underline;">${esc(school.kepsekNama || '-')}</div>
      <div>NIP. ${esc(school.kepsekNip || '-')}</div>
    </div>
    <div style="width:44%; text-align:center;">
      <div>${esc(school.kota || '-')}, ${esc(fmtDate(school.tanggalCetak))}</div>
      <div>Guru Mata Pelajaran</div>
      <div style="height:52px;"></div>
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

function getOrCreatePrintFrame(): HTMLIFrameElement {
  let frame = document.getElementById('print-frame') as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = 'print-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    // Offscreen without display:none so Firefox/Safari print iframe contents cleanly.
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
  }
  return frame;
}

function buildStandalonePrintDoc(sheetHtml: string, landscape: boolean): string {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Cetak Dokumen</title><style>
@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 11mm; }
html, body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: "Times New Roman", Times, serif; }
.print-sheet { width: 100%; color: #000000; }
.print-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5pt; }
.print-table thead { display: table-header-group; }
.print-table th, .print-table td { border: 1px solid #111827; padding: 4px 6px; color: #000000; vertical-align: middle; }
.print-table th { background: #e5e7eb; font-weight: 700; text-align: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.print-table tr { break-inside: avoid; page-break-inside: avoid; }
.no-break { break-inside: avoid; page-break-inside: avoid; }
</style></head><body>${sheetHtml}</body></html>`;
}

function fallbackMainWindowPrint(sheetHtml: string, landscape: boolean): void {
  let pg = document.getElementById('print-page-style') as HTMLStyleElement | null;
  if (!pg) {
    pg = document.createElement('style');
    pg.id = 'print-page-style';
    document.head.appendChild(pg);
  }
  pg.textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 11mm; }`;
  const root = document.getElementById('print-root');
  if (!root) return;
  root.innerHTML = sheetHtml;

  const cleanup = () => {
    root.innerHTML = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  requestAnimationFrame(() => window.print());
}

function printWhenReady(win: Window, doc: Document): void {
  let printed = false;
  const runPrint = () => {
    if (printed) return;
    printed = true;
    const cleanup = () => {
      try {
        doc.body.innerHTML = '';
      } catch {
        // Ignore cross-origin cleanup failures.
      }
      win.removeEventListener('afterprint', cleanup);
    };
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
  };

  const img = doc.querySelector('img');
  if (!img || (img.complete && img.naturalWidth > 0)) {
    requestAnimationFrame(runPrint);
    return;
  }

  // Cap waiting so a slow or invalid logo never stalls the print dialog.
  const timer = window.setTimeout(runPrint, 80);
  const done = () => {
    window.clearTimeout(timer);
    requestAnimationFrame(runPrint);
  };
  if (typeof img.decode === 'function') {
    img.decode().then(done, done);
  } else {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }
}

export function triggerPrint(
  db: Database,
  teacher: Teacher,
  bodyHtml: string,
  landscape = false,
): void {
  const sheetHtml = `<div class="print-sheet">${buildKopSuratHtml(db.school, false)}${bodyHtml}${signBlockHtml(db.school, teacher)}</div>`;
  try {
    const frame = getOrCreatePrintFrame();
    const win = frame.contentWindow;
    const doc = frame.contentDocument || win?.document;
    if (!win || !doc) {
      fallbackMainWindowPrint(sheetHtml, landscape);
      return;
    }
    doc.open();
    doc.write(buildStandalonePrintDoc(sheetHtml, landscape));
    doc.close();
    printWhenReady(win, doc);
  } catch {
    fallbackMainWindowPrint(sheetHtml, landscape);
  }
}

function getSortedStudentsForClass(db: Database, classId: string) {
  return db.students
    .filter((s) => s.classId === classId)
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export const printReports = {
  kelas(db: Database, teacher: Teacher, classes: Database['classes'], mapel: string) {
    const countMap = new Map<string, number>();
    for (const s of db.students) {
      countMap.set(s.classId, (countMap.get(s.classId) || 0) + 1);
    }
    const rows = classes
      .map(
        (c, i) =>
          `<tr><td style="text-align:center">${i + 1}</td><td>${esc(c.nama)}</td><td style="text-align:center">Fase ${esc(c.fase)}</td><td>${esc(c.waliKelas || '-')}</td><td style="text-align:center">${countMap.get(c.id) || 0}</td></tr>`,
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
    const list = getSortedStudentsForClass(db, classId);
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
    const studentMap = new Map(db.students.map((s) => [s.id, s]));
    const rows = set.items
      .map((it, i) => {
        const st = groupGenderStats(db.students, it.memberIds);
        const names = it.memberIds
          .map((mid) => {
            const s = studentMap.get(mid);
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
    const list = getSortedStudentsForClass(db, classId);
    const rows = list
      .map((st, i) => {
        const stat = calcAttendanceStatsFromSessions(sessions, st.id);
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
    const emptyCells = '<td></td>'.repeat(12);
    const list = getSortedStudentsForClass(db, classId);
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
    const gradeMap = new Map<string, KeterampilanGrade>();
    for (const g of db.grades.keterampilan) {
      if (g.tpId === tpId && g.rubricKey === rubricKey && !gradeMap.has(g.studentId)) {
        gradeMap.set(g.studentId, g);
      }
    }
    const list = getSortedStudentsForClass(db, classId);
    const rows = list
      .map((s, i) => {
        const g = gradeMap.get(s.id);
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
    const gradeMap = new Map<string, KebugaranGrade>();
    for (const g of db.grades.kebugaran) {
      if (!gradeMap.has(g.studentId)) gradeMap.set(g.studentId, g);
    }
    const list = getSortedStudentsForClass(db, classId);
    const rows = list
      .map((s, i) => {
        const r: Partial<KebugaranGrade> = gradeMap.get(s.id) || {};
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
    const gradeMap = new Map<string, PengetahuanGrade>();
    for (const g of db.grades.pengetahuan) {
      if ((g.mapel || 'Penjas') === effMapel && !gradeMap.has(g.studentId)) {
        gradeMap.set(g.studentId, g);
      }
    }
    const list = getSortedStudentsForClass(db, classId);
    const rows = list
      .map((s, i) => {
        const r: Partial<PengetahuanGrade> = gradeMap.get(s.id) || {};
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
    const gradeMap = new Map<string, SikapGrade>();
    for (const g of db.grades.sikap) {
      if (g.tpId === tpId && (g.formKey || 'default') === formKey && !gradeMap.has(g.studentId)) {
        gradeMap.set(g.studentId, g);
      }
    }
    const list = getSortedStudentsForClass(db, classId);
    const rows = list
      .map((s, i) => {
        const g = gradeMap.get(s.id);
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
    const list = getSortedStudentsForClass(db, classId);
    const summaries = getClassSummaries(db, list, classId, effMapel);
    const remMap = new Map<string, RemedialGrade>();
    for (const r of db.grades.remedial) {
      if ((r.mapel || 'Penjas') === effMapel && !remMap.has(r.studentId)) {
        remMap.set(r.studentId, r);
      }
    }
    const rows = list
      .map((student) => {
        const sum = summaries.get(String(student.id))!;
        const originVal =
          rule === 'akhir' ? sum.rawAkhir : rule === 'keterampilan' ? sum.ket : rule === 'kebugaran' ? sum.kebugaran : rule === 'pengetahuan' ? sum.pengetahuan : sum.sikap;
        return { student, originVal, rem: remMap.get(student.id) };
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
    const list = getSortedStudentsForClass(db, classId);
    const summaries = getClassSummaries(db, list, classId, mapel);
    const rows = list
      .map((s, i) => {
        const sum = summaries.get(String(s.id))!;
        return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(s.nama)}</td><td style="text-align:center">${s.jk}</td><td style="text-align:center">${sum.ket ?? '-'}</td><td style="text-align:center">${sum.kebugaran ?? '-'}</td><td style="text-align:center">${sum.pengetahuan ?? '-'}</td><td style="text-align:center">${sum.sikap ?? '-'}</td><td style="text-align:center">${sum.kehadiran === null ? '-' : sum.kehadiran + '%'}</td><td style="text-align:center"><strong>${sum.akhir ?? '-'}${sum.remApplied ? ' (R)' : ''}</strong></td><td style="text-align:center"><strong>${sum.predikat}</strong></td><td style="text-align:center">${sum.status}</td><td style="font-size:8.5pt">${esc(sum.deskripsi)}</td></tr>`;
      })
      .join('');
    triggerPrint(
      db,
      teacher,
      `${metaHeader(db, 'Leger Nilai Akhir (Rapor)', mapel, `Kelas ${clsName} • KKTP ${kktpVal(db)}`)}<table class="print-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>L/P</th><th>Ket</th><th>Keb</th><th>Peng</th><th>Skp</th><th>Hadir</th><th>Akhir</th><th>Pred</th><th>Status</th><th>Deskripsi Rapor</th></tr></thead><tbody>${rows}</tbody></table>`,
      true,
    );
  },
};
