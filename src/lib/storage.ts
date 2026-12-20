import type { AbsenCode, Database } from '../types';
import {
  DEFAULT_MAPEL_LIST,
  DEFAULT_PROFIL_DIMENSIONS,
  DEFAULT_SIKAP_ITEMS,
  DEFAULT_WEIGHTS,
  FASE_LIST,
  STORAGE_KEY,
  createSeedDatabase,
  hashPass,
} from './constants';
import { buildCSV, clamp, uid } from './calculations';

export function hydrateDatabase(raw: unknown): Database {
  const base = createSeedDatabase();
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const schoolIn = src.school && typeof src.school === 'object' ? src.school : {};
  const setIn = src.settings && typeof src.settings === 'object' ? src.settings : {};
  const wIn = setIn.weights && typeof setIn.weights === 'object' ? setIn.weights : {};
  const admIn = src.admin && typeof src.admin === 'object' ? src.admin : {};

  const normCriteria = (c: unknown): Array<number | null> => {
    const arr = Array.isArray(c) ? c : [];
    return arr.map((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = parseInt(String(v), 10);
      return n >= 1 && n <= 4 ? n : null;
    });
  };
  const normWeight = (v: unknown, def: number): number =>
    v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? clamp(Number(v), 0, 100) : def;
  const kktpN = setIn.kktp !== '' && setIn.kktp !== null && setIn.kktp !== undefined ? Number(setIn.kktp) : 75;

  let resolvedHash = base.admin.passwordHash;
  if (typeof admIn.passwordHash === 'string' && admIn.passwordHash.startsWith('h1$')) {
    resolvedHash = admIn.passwordHash;
  } else if (typeof admIn.password === 'string' && admIn.password) {
    resolvedHash = hashPass(admIn.password);
  }

  const out: Database = {
    admin: {
      email: typeof admIn.email === 'string' && admIn.email.trim() ? admIn.email.trim() : base.admin.email,
      passwordHash: resolvedHash,
    },
    school: {
      instansi: schoolIn.instansi !== undefined ? String(schoolIn.instansi) : base.school.instansi,
      cabangDinas: schoolIn.cabangDinas !== undefined ? String(schoolIn.cabangDinas) : base.school.cabangDinas,
      nama: schoolIn.nama !== undefined ? String(schoolIn.nama) : base.school.nama,
      alamat: schoolIn.alamat !== undefined ? String(schoolIn.alamat) : base.school.alamat,
      kota: schoolIn.kota !== undefined ? String(schoolIn.kota) : base.school.kota,
      tanggalCetak: schoolIn.tanggalCetak || base.school.tanggalCetak,
      kepsekNama: schoolIn.kepsekNama !== undefined ? String(schoolIn.kepsekNama) : base.school.kepsekNama,
      kepsekNip: schoolIn.kepsekNip !== undefined ? String(schoolIn.kepsekNip) : base.school.kepsekNip,
      logo: typeof schoolIn.logo === 'string' ? schoolIn.logo : '',
    },
    subjects: Array.isArray(src.subjects) && src.subjects.length ? src.subjects.map(String) : [...DEFAULT_MAPEL_LIST],
    customRubrics: src.customRubrics && typeof src.customRubrics === 'object' ? src.customRubrics : {},
    customSikapItems:
      Array.isArray(src.customSikapItems) && src.customSikapItems.length
        ? src.customSikapItems.map(String)
        : [...DEFAULT_SIKAP_ITEMS],
    assessmentForms: {
      keterampilan: Array.isArray(src.assessmentForms?.keterampilan)
        ? src.assessmentForms.keterampilan
            .filter((f: any) => f && f.key && f.label)
            .map((f: any) => ({
              key: String(f.key),
              label: String(f.label),
              criteria:
                Array.isArray(f.criteria) && f.criteria.length === 4
                  ? f.criteria.map(String)
                  : ['Aspek 1', 'Aspek 2', 'Aspek 3', 'Aspek 4'],
            }))
        : [],
      pengetahuan: Array.isArray(src.assessmentForms?.pengetahuan)
        ? src.assessmentForms.pengetahuan
            .filter((f: any) => f && f.key && f.label)
            .map((f: any) => ({ key: String(f.key), label: String(f.label) }))
        : [],
      sikap: Array.isArray(src.assessmentForms?.sikap)
        ? src.assessmentForms.sikap
            .filter((f: any) => f && f.key && f.label)
            .map((f: any) => ({
              key: String(f.key),
              label: String(f.label),
              items: Array.isArray(f.items) && f.items.length ? f.items.map(String) : ['Sportivitas', 'Disiplin'],
            }))
        : [],
      builtinOverrides: {
        keterampilan:
          src.assessmentForms?.builtinOverrides?.keterampilan &&
          typeof src.assessmentForms.builtinOverrides.keterampilan === 'object'
            ? { ...src.assessmentForms.builtinOverrides.keterampilan }
            : {},
        pengetahuan:
          src.assessmentForms?.builtinOverrides?.pengetahuan &&
          typeof src.assessmentForms.builtinOverrides.pengetahuan === 'object'
            ? { ...src.assessmentForms.builtinOverrides.pengetahuan }
            : {},
        sikap:
          src.assessmentForms?.builtinOverrides?.sikap &&
          typeof src.assessmentForms.builtinOverrides.sikap === 'object'
            ? { ...src.assessmentForms.builtinOverrides.sikap }
            : {},
      },
      deletedBuiltins: {
        keterampilan: Array.isArray(src.assessmentForms?.deletedBuiltins?.keterampilan)
          ? src.assessmentForms.deletedBuiltins.keterampilan.map(String)
          : [],
        pengetahuan: Array.isArray(src.assessmentForms?.deletedBuiltins?.pengetahuan)
          ? src.assessmentForms.deletedBuiltins.pengetahuan.map(String)
          : [],
        sikap: Array.isArray(src.assessmentForms?.deletedBuiltins?.sikap)
          ? src.assessmentForms.deletedBuiltins.sikap.map(String)
          : [],
      },
    },
    profilDimensions:
      Array.isArray(src.profilDimensions) && src.profilDimensions.length
        ? src.profilDimensions
            .filter((d: any) => d && d.nama)
            .map((d: any) => ({ id: String(d.id || uid('dim')), nama: String(d.nama), deskripsi: String(d.deskripsi || '') }))
        : DEFAULT_PROFIL_DIMENSIONS.map((d) => ({ ...d })),
    teachers:
      Array.isArray(src.teachers) && src.teachers.length
        ? src.teachers
            .filter((t: any) => t && typeof t === 'object' && t.id !== undefined && t.id !== null && String(t.id) !== '')
            .map((t: any) => ({
              id: String(t.id),
              nama: String(t.nama || 'Guru'),
              nip: String(t.nip || '-'),
              mapel: String(t.mapel || 'Penjas'),
              classIds: Array.isArray(t.classIds) ? t.classIds.map(String) : [],
              aktif: Boolean(t.aktif),
            }))
        : base.teachers,
    settings: {
      tahunAjaran: setIn.tahunAjaran || base.settings.tahunAjaran,
      semester: setIn.semester === 'Genap' ? 'Genap' : 'Ganjil',
      kktp: Number.isFinite(kktpN) ? clamp(Math.round(kktpN), 0, 100) : 75,
      weights: {
        keterampilan: normWeight(wIn.keterampilan, DEFAULT_WEIGHTS.keterampilan),
        kebugaran: normWeight(wIn.kebugaran, DEFAULT_WEIGHTS.kebugaran),
        pengetahuan: normWeight(wIn.pengetahuan, DEFAULT_WEIGHTS.pengetahuan),
        sikap: normWeight(wIn.sikap, DEFAULT_WEIGHTS.sikap),
        kehadiran: normWeight(wIn.kehadiran, DEFAULT_WEIGHTS.kehadiran),
      },
      lastBackupAt: setIn.lastBackupAt || base.settings.lastBackupAt,
    },
    schedules: Array.isArray(src.schedules)
      ? src.schedules
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            hari: String(x.hari || 'Senin'),
            jamMulai: String(x.jamMulai || '07:00'),
            jamSelesai: String(x.jamSelesai || '08:30'),
            classId: String(x.classId || ''),
            teacherId: x.teacherId ? String(x.teacherId) : undefined,
            mapel: x.mapel ? String(x.mapel) : undefined,
            catatan: String(x.catatan || ''),
          }))
      : base.schedules,
    classes: Array.isArray(src.classes)
      ? src.classes
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined && x.nama)
          .map((x: any) => ({
            id: String(x.id),
            nama: String(x.nama),
            fase: FASE_LIST.includes(String(x.fase || '').toUpperCase()) ? String(x.fase).toUpperCase() : 'E',
            waliKelas: String(x.waliKelas || ''),
          }))
      : base.classes,
    students: Array.isArray(src.students)
      ? src.students
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined && x.nama)
          .map((x: any) => ({
            id: String(x.id),
            classId: String(x.classId || ''),
            nisn: String(x.nisn || '-'),
            nama: String(x.nama),
            jk: x.jk === 'P' ? 'P' : 'L',
            tb: x.tb === '' || x.tb === null || x.tb === undefined ? '' : Number(x.tb),
            bb: x.bb === '' || x.bb === null || x.bb === undefined ? '' : Number(x.bb),
            medis: String(x.medis || '-'),
          }))
      : base.students,
    tps: Array.isArray(src.tps)
      ? src.tps
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            kode: String(x.kode || 'TP'),
            mapel: String(x.mapel || 'Penjas'),
            fase: FASE_LIST.includes(String(x.fase || '').toUpperCase()) ? String(x.fase).toUpperCase() : 'E',
            elemen: String(x.elemen || 'Umum'),
            cp: String(x.cp || ''),
            tp: String(x.tp || ''),
            atp: String(x.atp || ''),
            kktp: Number.isFinite(Number(x.kktp)) ? Number(x.kktp) : 75,
            profilIds: Array.isArray(x.profilIds) ? x.profilIds.map(String) : [],
          }))
      : base.tps,
    customMaterials: Array.isArray(src.customMaterials)
      ? src.customMaterials
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            mapel: String(x.mapel || 'Penjas'),
            fase: String(x.fase || 'F'),
            judul: String(x.judul || ''),
            tpKode: String(x.tpKode || ''),
            desc: String(x.desc || ''),
          }))
      : base.customMaterials,
    customPoints: Array.isArray(src.customPoints)
      ? src.customPoints
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            nama: String(x.nama || ''),
            mapel: String(x.mapel || 'Penjas'),
            bobot: Number(x.bobot) || 0,
          }))
      : base.customPoints,
    customPointScores: Array.isArray(src.customPointScores)
      ? src.customPointScores
          .filter((x: any) => x && typeof x === 'object' && x.studentId !== undefined && x.pointId !== undefined)
          .map((x: any) => ({
            id: String(x.id || uid('cps')),
            studentId: String(x.studentId),
            classId: String(x.classId || ''),
            pointId: String(x.pointId),
            score: x.score === '' || x.score === null || x.score === undefined ? '' : Number(x.score),
            note: String(x.note || ''),
          }))
      : [],
    aiDocs: Array.isArray(src.aiDocs)
      ? src.aiDocs.filter((x: any) => x && typeof x === 'object' && x.id !== undefined).map((x: any) => ({ ...x, id: String(x.id) }))
      : base.aiDocs,
    groups: Array.isArray(src.groups)
      ? src.groups
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined && Array.isArray(x.items))
          .map((x: any) => ({
            ...x,
            id: String(x.id),
            classId: String(x.classId || ''),
            tpId: String(x.tpId || ''),
            items: x.items
              .filter((it: any) => it && typeof it === 'object')
              .map((it: any) => ({
                id: String(it.id || uid('grp')),
                name: String(it.name || 'Kelompok'),
                memberIds: Array.isArray(it.memberIds) ? it.memberIds.map(String) : [],
              })),
          }))
      : base.groups,
    sarpras: Array.isArray(src.sarpras)
      ? src.sarpras
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            nama: String(x.nama || ''),
            kategori: String(x.kategori || 'Umum'),
            jumlah: Number(x.jumlah) || 0,
            baik: Number(x.baik) || 0,
            rusak: Number(x.rusak) || 0,
            ket: String(x.ket || ''),
          }))
      : base.sarpras,
    attendanceSessions: Array.isArray(src.attendanceSessions)
      ? src.attendanceSessions
          .filter((x: any) => x && typeof x === 'object' && x.id !== undefined)
          .map((x: any) => ({
            id: String(x.id),
            classId: String(x.classId || ''),
            mapel: x.mapel ? String(x.mapel) : undefined,
            tpId: String(x.tpId || ''),
            date: String(x.date || ''),
            meetingNo: Number(x.meetingNo) || 1,
            materi: String(x.materi || ''),
            kegiatan: String(x.kegiatan || ''),
            kendala: String(x.kendala || ''),
            records:
              x.records && typeof x.records === 'object' && !Array.isArray(x.records)
                ? (x.records as Record<string, AbsenCode>)
                : {},
          }))
      : base.attendanceSessions,
    grades: {
      keterampilan: Array.isArray(src.grades?.keterampilan)
        ? src.grades.keterampilan
            .filter((g: any) => g && typeof g === 'object' && g.studentId !== undefined)
            .map((g: any) => ({
              id: String(g.id || uid('gk')),
              studentId: String(g.studentId),
              classId: String(g.classId || ''),
              tpId: String(g.tpId || ''),
              rubricKey: String(g.rubricKey || 'voli'),
              criteria: normCriteria(g.criteria),
              score: g.score === null || g.score === undefined || g.score === '' ? null : Number(g.score),
              note: String(g.note || ''),
            }))
        : base.grades.keterampilan,
      kebugaran: Array.isArray(src.grades?.kebugaran)
        ? src.grades.kebugaran
            .filter((g: any) => g && typeof g === 'object' && g.studentId !== undefined)
            .map((g: any) => ({ ...g, id: String(g.id || uid('kb')), studentId: String(g.studentId), classId: String(g.classId || '') }))
        : base.grades.kebugaran,
      pengetahuan: Array.isArray(src.grades?.pengetahuan)
        ? src.grades.pengetahuan
            .filter((g: any) => g && typeof g === 'object' && g.studentId !== undefined)
            .map((g: any) => ({ ...g, id: String(g.id || uid('pg')), studentId: String(g.studentId), classId: String(g.classId || '') }))
        : base.grades.pengetahuan,
      sikap: Array.isArray(src.grades?.sikap)
        ? src.grades.sikap
            .filter((g: any) => g && typeof g === 'object' && g.studentId !== undefined)
            .map((g: any) => ({
              id: String(g.id || uid('sk')),
              studentId: String(g.studentId),
              classId: String(g.classId || ''),
              tpId: String(g.tpId || ''),
              formKey: String(g.formKey || 'default'),
              criteria: normCriteria(g.criteria),
              score: g.score === null || g.score === undefined || g.score === '' ? null : Number(g.score),
              note: String(g.note || ''),
            }))
        : base.grades.sikap,
      remedial: Array.isArray(src.grades?.remedial)
        ? src.grades.remedial
            .filter((g: any) => g && typeof g === 'object' && g.studentId !== undefined)
            .map((g: any) => ({
              id: String(g.id || uid('rem')),
              studentId: String(g.studentId),
              classId: String(g.classId || ''),
              mapel: g.mapel ? String(g.mapel) : undefined,
              score: g.score === null || g.score === undefined || g.score === '' ? '' : Number(g.score),
              note: String(g.note || ''),
            }))
        : base.grades.remedial,
    },
  };

  if (!out.teachers.length) out.teachers = base.teachers;
  if (!out.teachers.some((t) => t.aktif)) out.teachers[0].aktif = true;
  return out;
}

export function loadDatabase(): Database {
  let parsed: unknown = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('sigesit_Penjas_db_v5');
    if (raw) parsed = JSON.parse(raw);
    localStorage.removeItem('sigesit_Penjas_autobackup_v1');
  } catch (err) {
    console.warn('Gagal membaca localStorage:', err);
  }
  const db = hydrateDatabase(parsed);
  if (!parsed) saveDatabase(db);
  return db;
}

export function saveDatabase(db: Database): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch (err) {
    console.error('Gagal menyimpan localStorage:', err);
    return false;
  }
}

export function downloadFile(filename: string, content: string, mime: string): string {
  const safe = String(filename || 'data').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'data';
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return safe;
}

export function downloadCSV(filename: string, headers: string[], rows: unknown[][]): string {
  const fname = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  return downloadFile(fname, buildCSV(headers, rows), 'text/csv;charset=utf-8;');
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
