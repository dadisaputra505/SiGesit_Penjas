import type {
  AbsenCode,
  AttendanceSession,
  Database,
  Gender,
  GroupBucket,
  KebugaranGrade,
  KeterampilanFormDef,
  PengetahuanFormDef,
  PengetahuanGrade,
  SikapFormDef,
  Student,
  TpItem,
} from '../types';
import {
  ABSEN_META,
  DEFAULT_MAPEL_LIST,
  DEFAULT_SIKAP_ITEMS,
  DEFAULT_WEIGHTS,
  RUBRIC_BANKS,
} from './constants';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function parseDec(v: unknown): number {
  if (v === '' || v === null || v === undefined) return NaN;
  const s = String(v).trim().replace(',', '.');
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

export function parseMinutes(v: unknown): number {
  if (v === '' || v === null || v === undefined) return NaN;
  const s = String(v).trim();
  if (s.includes(':')) {
    const m = s.match(/^(\d{1,2})\s*:\s*(\d{1,2})$/);
    if (!m) return NaN;
    const mins = parseInt(m[1], 10);
    const secs = parseInt(m[2], 10);
    return Number.isFinite(mins) && Number.isFinite(secs) && secs >= 0 && secs < 60
      ? mins + secs / 60
      : NaN;
  }
  return parseDec(s);
}

export function todayIso(): string {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

export function todayDayName(): string {
  return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date().getDay()];
}

export function fmtDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(String(iso).length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function fmtShortDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(String(iso).length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
}

export function kktpVal(db: Database): number {
  const n = Number(db?.settings?.kktp);
  return Number.isFinite(n) ? clamp(Math.round(n), 0, 100) : 75;
}

export interface ImtResult {
  val: number | '-';
  label: string;
  tone: string;
}

export function calcIMT(tbCm: unknown, bbKg: unknown): ImtResult {
  const tb = parseDec(tbCm);
  const bb = parseDec(bbKg);
  if (!Number.isFinite(tb) || !Number.isFinite(bb) || tb <= 0 || bb <= 0) {
    return { val: '-', label: 'Belum diisi', tone: 'text-slate-500 dark:text-slate-400' };
  }
  const m = tb / 100;
  const imt = round1(bb / (m * m));
  if (imt < 18.5) return { val: imt, label: 'Kurus', tone: 'text-sky-700 dark:text-sky-300' };
  if (imt < 25) return { val: imt, label: 'Normal', tone: 'text-emerald-700 dark:text-emerald-300' };
  if (imt < 27) return { val: imt, label: 'Gemuk', tone: 'text-amber-700 dark:text-amber-300' };
  return { val: imt, label: 'Obesitas', tone: 'text-rose-700 dark:text-rose-300' };
}

export function tkjiPt(val: number, bounds: [number, number, number, number], lowerIsBetter: boolean): number | null {
  if (!Number.isFinite(val)) return null;
  if (lowerIsBetter && val <= 0) return null;
  if (!lowerIsBetter && val < 0) return null;
  if (lowerIsBetter) {
    if (val <= bounds[0]) return 5;
    if (val <= bounds[1]) return 4;
    if (val <= bounds[2]) return 3;
    if (val <= bounds[3]) return 2;
    return 1;
  }
  if (val >= bounds[0]) return 5;
  if (val >= bounds[1]) return 4;
  if (val >= bounds[2]) return 3;
  if (val >= bounds[3]) return 2;
  return 1;
}

export interface TkjiResult {
  totalNorm: number | null;
  score: number | null;
  category: string;
  tone: string;
}

export function calcTKJI(jk: Gender, rec: Partial<KebugaranGrade> = {}): TkjiResult {
  const isP = jk === 'P';
  const l60 = parseDec(rec.lari60);
  const gan = parseDec(rec.gantung);
  const bar = parseDec(rec.baring);
  const lon = parseDec(rec.loncat);
  const lj = parseMinutes(rec.lariJauh);
  const pts = [
    isP ? tkjiPt(l60, [8.4, 9.8, 11.4, 13.4], true) : tkjiPt(l60, [7.2, 8.3, 9.6, 11.0], true),
    isP ? tkjiPt(gan, [40, 20, 8, 2], false) : tkjiPt(gan, [16, 11, 6, 2], false),
    isP ? tkjiPt(bar, [28, 20, 10, 3], false) : tkjiPt(bar, [38, 28, 19, 8], false),
    isP ? tkjiPt(lon, [50, 39, 30, 21], false) : tkjiPt(lon, [66, 53, 42, 31], false),
    isP ? tkjiPt(lj, [3.8, 4.9, 6.2, 7.6], true) : tkjiPt(lj, [3.3, 4.4, 5.6, 7.1], true),
  ].filter((x): x is number => x !== null);

  if (!pts.length) {
    return { totalNorm: null, score: null, category: 'Belum diisi', tone: 'text-slate-500 dark:text-slate-400' };
  }
  const total = pts.reduce((a, b) => a + b, 0);
  const score = Math.round((total / (pts.length * 5)) * 100);
  if (score >= 88) return { totalNorm: total, score, category: 'Baik Sekali', tone: 'text-emerald-700 dark:text-emerald-300' };
  if (score >= 72) return { totalNorm: total, score, category: 'Baik', tone: 'text-teal-700 dark:text-teal-300' };
  if (score >= 56) return { totalNorm: total, score, category: 'Sedang', tone: 'text-amber-700 dark:text-amber-300' };
  if (score >= 40) return { totalNorm: total, score, category: 'Kurang', tone: 'text-orange-700 dark:text-orange-300' };
  return { totalNorm: total, score, category: 'Kurang Sekali', tone: 'text-rose-700 dark:text-rose-300' };
}

export function getAllMapel(db: Database): string[] {
  const list = Array.isArray(db?.subjects) && db.subjects.length ? db.subjects : DEFAULT_MAPEL_LIST;
  return [...new Set(list.map((x) => String(x || '').trim()).filter(Boolean))];
}

export function getKeterampilanCriteria(db: Database, rbKey: string): string[] {
  const custom = db?.customRubrics?.[rbKey];
  if (Array.isArray(custom) && custom.length === 4 && custom.every((x) => String(x || '').trim())) {
    return custom;
  }
  const ovr = db?.assessmentForms?.builtinOverrides?.keterampilan?.[rbKey];
  if (ovr && Array.isArray(ovr.criteria) && ovr.criteria.length === 4) {
    return ovr.criteria;
  }
  const customForm = (db?.assessmentForms?.keterampilan || []).find((f) => String(f.key) === String(rbKey));
  if (customForm && Array.isArray(customForm.criteria) && customForm.criteria.length === 4) {
    return customForm.criteria;
  }
  return (RUBRIC_BANKS[rbKey] || RUBRIC_BANKS.voli).criteria;
}

export function getAllKeterampilanBanks(db: Database): Record<string, KeterampilanFormDef> {
  const out: Record<string, KeterampilanFormDef> = {};
  const af = db?.assessmentForms;
  const del = new Set(af?.deletedBuiltins?.keterampilan || []);
  const ovr = af?.builtinOverrides?.keterampilan || {};
  Object.entries(RUBRIC_BANKS).forEach(([k, v]) => {
    if (del.has(k)) return;
    out[k] = {
      key: k,
      label: ovr[k]?.label || v.label,
      criteria: getKeterampilanCriteria(db, k),
      builtin: true,
    };
  });
  (af?.keterampilan || []).forEach((f) => {
    if (f && f.key && f.label) {
      out[f.key] = {
        key: f.key,
        label: f.label,
        criteria: Array.isArray(f.criteria) && f.criteria.length === 4 ? f.criteria : ['Aspek 1', 'Aspek 2', 'Aspek 3', 'Aspek 4'],
        builtin: false,
      };
    }
  });
  return out;
}

export function getPengetahuanColumns(db: Database): PengetahuanFormDef[] {
  const af = db?.assessmentForms;
  const del = new Set(af?.deletedBuiltins?.pengetahuan || []);
  const ovr = af?.builtinOverrides?.pengetahuan || {};
  const base: PengetahuanFormDef[] = [
    { key: 's1', label: 'Sumatif 1', builtin: true },
    { key: 's2', label: 'Sumatif 2', builtin: true },
    { key: 'uts', label: 'UTS', builtin: true },
    { key: 'uas', label: 'UAS', builtin: true },
  ]
    .filter((c) => !del.has(c.key))
    .map((c) => ({ ...c, label: ovr[c.key]?.label || c.label }));
  const extras: PengetahuanFormDef[] = (af?.pengetahuan || [])
    .filter((f) => f && f.key && f.label)
    .map((f) => ({ key: String(f.key), label: String(f.label), builtin: false }));
  return [...base, ...extras];
}

export function getSikapItems(db: Database): string[] {
  return Array.isArray(db?.customSikapItems) && db.customSikapItems.length > 0
    ? db.customSikapItems
    : [...DEFAULT_SIKAP_ITEMS];
}

export function getSikapForms(db: Database): SikapFormDef[] {
  const af = db?.assessmentForms;
  const del = new Set(af?.deletedBuiltins?.sikap || []);
  const ovr = af?.builtinOverrides?.sikap || {};
  const base: SikapFormDef[] = del.has('default')
    ? []
    : [{ key: 'default', label: ovr.default?.label || 'Observasi Sikap (Default)', items: getSikapItems(db), builtin: true }];
  const extras: SikapFormDef[] = (af?.sikap || [])
    .filter((f) => f && f.key && f.label)
    .map((f) => ({
      key: String(f.key),
      label: String(f.label),
      items: Array.isArray(f.items) && f.items.length ? f.items : ['Sportivitas', 'Disiplin'],
      builtin: false,
    }));
  return [...base, ...extras];
}

export function getSikapFormItems(db: Database, formKey = 'default'): string[] {
  const form = getSikapForms(db).find((f) => String(f.key) === String(formKey));
  return form ? form.items : getSikapItems(db);
}

export function avgPengetahuan(db: Database, rec: Partial<PengetahuanGrade> = {}): number | null {
  const keys = getPengetahuanColumns(db).map((c) => c.key);
  const vals = keys
    .map((k) => {
      const raw = rec[k];
      return raw === '' || raw === null || raw === undefined ? NaN : parseDec(raw);
    })
    .filter(Number.isFinite);
  return vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

export function visibleTpsForMapel(db: Database, activeMapel: string): TpItem[] {
  const all = db?.tps || [];
  if (!activeMapel || activeMapel === 'ALL') return all;
  return all.filter((t) => String(t.mapel || 'Penjas') === String(activeMapel));
}

export function sortedSessionsForClass(db: Database, classId: string, activeMapel: string): AttendanceSession[] {
  const cid = String(classId);
  const isAll = !activeMapel || activeMapel === 'ALL';
  const targetMapel = String(activeMapel);
  const tpMap = isAll ? null : new Map((db.tps || []).map((t) => [String(t.id), t]));
  return (db.attendanceSessions || [])
    .filter((a) => {
      if (String(a.classId) !== cid) return false;
      if (isAll) return true;
      const tp = tpMap?.get(String(a.tpId));
      const sesMapel = a.mapel || tp?.mapel || 'Penjas';
      return String(sesMapel) === targetMapel;
    })
    .sort((a, b) => Number(a.meetingNo || 0) - Number(b.meetingNo || 0) || String(a.date || '').localeCompare(String(b.date || '')));
}

export interface AttendanceStats {
  counts: Record<AbsenCode, number>;
  recorded: number;
  totalSessions: number;
  pct: number | null;
}

export function calcAttendanceStatsFromSessions(
  sessions: AttendanceSession[],
  studentId: string,
): AttendanceStats {
  const sid = String(studentId);
  const counts: Record<AbsenCode, number> = { H: 0, BS: 0, CD: 0, S: 0, I: 0, A: 0 };
  let recorded = 0;
  let weighted = 0;
  for (let i = 0; i < sessions.length; i++) {
    const code = sessions[i].records?.[sid];
    if (code && ABSEN_META[code]) {
      counts[code]++;
      recorded++;
      weighted += ABSEN_META[code].weight;
    }
  }
  const pct = recorded > 0 ? round1((weighted / recorded) * 100) : null;
  return { counts, recorded, totalSessions: sessions.length, pct };
}

export function getAttendanceStats(
  db: Database,
  studentId: string,
  classId: string,
  activeMapel: string,
): AttendanceStats {
  const sessions = sortedSessionsForClass(db, classId, activeMapel);
  return calcAttendanceStatsFromSessions(sessions, studentId);
}

export interface StudentSummary {
  ket: number | null;
  kebugaran: number | null;
  pengetahuan: number | null;
  sikap: number | null;
  kehadiran: number | null;
  rawAkhir: number | null;
  akhir: number | null;
  remScore: number | null;
  remApplied: boolean;
  predikat: string;
  status: 'Tuntas' | 'Remidi' | 'Belum Ada Nilai';
  deskripsi: string;
}

function finalizeStudentSummary(
  db: Database,
  st: Student | undefined,
  ket: number | null,
  kebugaran: number | null,
  pengetahuan: number | null,
  sikap: number | null,
  kehadiran: number | null,
  remScore: number | null,
): StudentSummary {
  const w = db.settings.weights || DEFAULT_WEIGHTS;
  const pairs: Array<[number | null, number]> = [
    [ket, Number(w.keterampilan) || 0],
    [kebugaran, Number(w.kebugaran) || 0],
    [pengetahuan, Number(w.pengetahuan) || 0],
    [sikap, Number(w.sikap) || 0],
    [kehadiran, Number(w.kehadiran) || 0],
  ];
  const validPairs = pairs.filter((pair): pair is [number, number] => pair[0] !== null && pair[1] > 0);
  const wSum = validPairs.reduce((a, [, wt]) => a + wt, 0);
  const rawAkhir = wSum > 0 ? round1(validPairs.reduce((a, [v, wt]) => a + v * wt, 0) / wSum) : null;

  const kktp = kktpVal(db);
  let akhir = rawAkhir;
  const remApplied = remScore !== null && rawAkhir !== null && rawAkhir < kktp && remScore > rawAkhir;
  if (remApplied) akhir = round1(remScore);

  const tuntas = akhir !== null && akhir >= kktp;
  const status: StudentSummary['status'] = akhir === null ? 'Belum Ada Nilai' : tuntas ? 'Tuntas' : 'Remidi';
  let predikat = '-';
  if (akhir !== null) {
    if (!tuntas) predikat = 'D';
    else if (akhir >= 90) predikat = 'A';
    else if (akhir >= 80) predikat = 'B';
    else predikat = 'C';
  }

  const nama = st?.nama || 'Peserta didik';
  const comps = [
    { label: 'praktik keterampilan gerak', val: ket },
    { label: 'kebugaran jasmani', val: kebugaran },
    { label: 'pemahaman konsep', val: pengetahuan },
    { label: 'sikap sportivitas', val: sikap },
  ]
    .filter((c): c is { label: string; val: number } => c.val !== null)
    .sort((a, b) => b.val - a.val);

  let deskripsi =
    kehadiran !== null
      ? `${nama} menunjukkan partisipasi dengan kehadiran ${kehadiran}%.`
      : `${nama} belum memiliki nilai komponen.`;
  if (comps.length >= 2 && tuntas) {
    deskripsi = `${nama} sangat baik dalam ${comps[0].label} (${comps[0].val}) dan perlu penguatan pada ${comps[comps.length - 1].label} (${comps[comps.length - 1].val}).`;
  } else if (comps.length && akhir !== null && !tuntas) {
    deskripsi = `${nama} perlu pendampingan dan latihan terarah khususnya pada ${comps[comps.length - 1].label} (${comps[comps.length - 1].val}) untuk mencapai KKTP ${kktp}.`;
  }

  return {
    ket,
    kebugaran,
    pengetahuan,
    sikap,
    kehadiran,
    rawAkhir,
    akhir,
    remScore,
    remApplied,
    predikat,
    status,
    deskripsi,
  };
}

export function getStudentSummary(
  db: Database,
  studentId: string,
  classId: string,
  activeMapel: string,
): StudentSummary {
  const sid = String(studentId);
  const isAllMapel = !activeMapel || activeMapel === 'ALL';
  const visTps = visibleTpsForMapel(db, activeMapel);
  const visibleTpIds = new Set(visTps.map((t) => String(t.id)));

  const ktList = db.grades.keterampilan
    .filter(
      (g) =>
        String(g.studentId) === sid &&
        g.score !== null &&
        Number.isFinite(Number(g.score)) &&
        (isAllMapel || !g.tpId || visibleTpIds.has(String(g.tpId))),
    )
    .map((g) => Number(g.score));
  const ket = ktList.length ? round1(ktList.reduce((a, b) => a + b, 0) / ktList.length) : null;

  const st = db.students.find((s) => String(s.id) === sid);
  const kbObj = db.grades.kebugaran.find((g) => String(g.studentId) === sid);
  const kebugaran = kbObj ? calcTKJI(st?.jk || 'L', kbObj).score : null;

  const pgMatches = db.grades.pengetahuan.filter(
    (g) => String(g.studentId) === sid && (isAllMapel || String(g.mapel || 'Penjas') === String(activeMapel)),
  );
  const pgAvgs = pgMatches.map((rec) => avgPengetahuan(db, rec)).filter((v): v is number => v !== null);
  const pengetahuan = pgAvgs.length ? round1(pgAvgs.reduce((a, b) => a + b, 0) / pgAvgs.length) : null;

  const skList = db.grades.sikap
    .filter(
      (g) =>
        String(g.studentId) === sid &&
        g.score !== null &&
        Number.isFinite(Number(g.score)) &&
        (isAllMapel || !g.tpId || visibleTpIds.has(String(g.tpId))),
    )
    .map((g) => Number(g.score));
  const sikap = skList.length ? round1(skList.reduce((a, b) => a + b, 0) / skList.length) : null;

  const att = getAttendanceStats(db, sid, classId || st?.classId || '', activeMapel);
  const rem = db.grades.remedial.find(
    (r) => String(r.studentId) === sid && (isAllMapel || String(r.mapel || 'Penjas') === String(activeMapel)),
  );
  const remScore = rem && rem.score !== '' && Number.isFinite(Number(rem.score)) ? Number(rem.score) : null;

  return finalizeStudentSummary(db, st, ket, kebugaran, pengetahuan, sikap, att.pct, remScore);
}

/**
 * Batch O(N) summary computation for a whole class so reports/printing avoid
 * repeatedly filtering and sorting grade and attendance arrays per student.
 */
export function getClassSummaries(
  db: Database,
  students: Student[],
  classId: string,
  activeMapel: string,
): Map<string, StudentSummary> {
  const isAllMapel = !activeMapel || activeMapel === 'ALL';
  const targetMapel = String(activeMapel);
  const visibleTpIds = new Set(visibleTpsForMapel(db, activeMapel).map((t) => String(t.id)));
  const sessions = sortedSessionsForClass(db, classId, activeMapel);

  const ktMap = new Map<string, { sum: number; count: number }>();
  for (const g of db.grades.keterampilan) {
    if (g.score === null || !Number.isFinite(Number(g.score))) continue;
    if (!isAllMapel && g.tpId && !visibleTpIds.has(String(g.tpId))) continue;
    const sid = String(g.studentId);
    const cur = ktMap.get(sid);
    const val = Number(g.score);
    if (cur) {
      cur.sum += val;
      cur.count += 1;
    } else {
      ktMap.set(sid, { sum: val, count: 1 });
    }
  }

  const kbMap = new Map(db.grades.kebugaran.map((g) => [String(g.studentId), g]));

  const pgMap = new Map<string, { sum: number; count: number }>();
  for (const g of db.grades.pengetahuan) {
    if (!isAllMapel && String(g.mapel || 'Penjas') !== targetMapel) continue;
    const avg = avgPengetahuan(db, g);
    if (avg === null) continue;
    const sid = String(g.studentId);
    const cur = pgMap.get(sid);
    if (cur) {
      cur.sum += avg;
      cur.count += 1;
    } else {
      pgMap.set(sid, { sum: avg, count: 1 });
    }
  }

  const skMap = new Map<string, { sum: number; count: number }>();
  for (const g of db.grades.sikap) {
    if (g.score === null || !Number.isFinite(Number(g.score))) continue;
    if (!isAllMapel && g.tpId && !visibleTpIds.has(String(g.tpId))) continue;
    const sid = String(g.studentId);
    const cur = skMap.get(sid);
    const val = Number(g.score);
    if (cur) {
      cur.sum += val;
      cur.count += 1;
    } else {
      skMap.set(sid, { sum: val, count: 1 });
    }
  }

  const remMap = new Map<string, number>();
  for (const r of db.grades.remedial) {
    if (!isAllMapel && String(r.mapel || 'Penjas') !== targetMapel) continue;
    const sid = String(r.studentId);
    if (!remMap.has(sid) && r.score !== '' && Number.isFinite(Number(r.score))) {
      remMap.set(sid, Number(r.score));
    }
  }

  const result = new Map<string, StudentSummary>();
  for (const st of students) {
    const sid = String(st.id);
    const ktAgg = ktMap.get(sid);
    const ket = ktAgg ? round1(ktAgg.sum / ktAgg.count) : null;
    const kbObj = kbMap.get(sid);
    const kebugaran = kbObj ? calcTKJI(st.jk || 'L', kbObj).score : null;
    const pgAgg = pgMap.get(sid);
    const pengetahuan = pgAgg ? round1(pgAgg.sum / pgAgg.count) : null;
    const skAgg = skMap.get(sid);
    const sikap = skAgg ? round1(skAgg.sum / skAgg.count) : null;
    const att = calcAttendanceStatsFromSessions(sessions, sid);
    const remScore = remMap.has(sid) ? remMap.get(sid)! : null;
    result.set(sid, finalizeStudentSummary(db, st, ket, kebugaran, pengetahuan, sikap, att.pct, remScore));
  }
  return result;
}

export function groupGenderStats(students: Student[], memberIds: string[]) {
  let l = 0;
  let p = 0;
  memberIds.forEach((mid) => {
    const st = students.find((s) => String(s.id) === String(mid));
    if (!st) return;
    if (st.jk === 'P') p++;
    else l++;
  });
  const total = l + p;
  let kind: 'Kosong' | 'Putra' | 'Putri' | 'Campur' = 'Campur';
  if (total === 0) kind = 'Kosong';
  else if (l > 0 && p === 0) kind = 'Putra';
  else if (p > 0 && l === 0) kind = 'Putri';
  return { l, p, total, kind };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildGroupBuckets(
  db: Database,
  classId: string,
  method: string,
  rawCount: number,
  activeMapel: string,
): GroupBucket[] {
  const students = db.students
    .filter((s) => String(s.classId) === String(classId))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  if (!students.length) return [];

  const count = clamp(rawCount || 2, 1, 12);
  const getScore = (s: Student) => getStudentSummary(db, s.id, classId, activeMapel).akhir ?? 0;
  const makeBuckets = (n: number, prefix = 'Kelompok'): GroupBucket[] =>
    Array.from({ length: Math.max(1, n) }, (_, i) => ({
      id: uid('grp'),
      name: `${prefix} ${i + 1}`,
      memberIds: [],
    }));
  const snakeFill = (list: Student[], targetBuckets: GroupBucket[]) => {
    list.forEach((st, idx) => {
      const round = Math.floor(idx / targetBuckets.length);
      const pos = idx % targetBuckets.length;
      const bi = round % 2 === 0 ? pos : targetBuckets.length - 1 - pos;
      targetBuckets[bi].memberIds.push(String(st.id));
    });
  };

  if (method === 'only_L' || method === 'only_P') {
    const targetJk = method === 'only_L' ? 'L' : 'P';
    const pool = shuffle(students.filter((s) => s.jk === targetJk));
    if (!pool.length) return [];
    const buckets = makeBuckets(Math.min(count, pool.length), targetJk === 'L' ? 'Putra' : 'Putri');
    pool.forEach((st, i) => buckets[i % buckets.length].memberIds.push(String(st.id)));
    return buckets;
  }

  if (method === 'gender_sep' || method === 'gender_sep_bal') {
    const boys = students.filter((s) => s.jk === 'L');
    const girls = students.filter((s) => s.jk === 'P');
    const nB = boys.length ? Math.max(1, Math.round(count * (boys.length / students.length))) : 0;
    const nG = girls.length ? Math.max(1, count - nB) : 0;
    const bList = method === 'gender_sep_bal' ? [...boys].sort((a, b) => getScore(b) - getScore(a)) : shuffle(boys);
    const gList = method === 'gender_sep_bal' ? [...girls].sort((a, b) => getScore(b) - getScore(a)) : shuffle(girls);
    const bb = boys.length ? makeBuckets(Math.min(nB, boys.length), 'Putra') : [];
    const gb = girls.length ? makeBuckets(Math.min(nG, girls.length), 'Putri') : [];
    if (bb.length) snakeFill(bList, bb);
    if (gb.length) snakeFill(gList, gb);
    return [...bb, ...gb];
  }

  const buckets = makeBuckets(Math.min(count, students.length), method === 'group_by_score' ? 'Tingkat' : 'Kelompok');

  if (method === 'gender_mix') {
    const boys = shuffle(students.filter((s) => s.jk === 'L'));
    const girls = shuffle(students.filter((s) => s.jk === 'P'));
    boys.forEach((st, i) => buckets[i % buckets.length].memberIds.push(String(st.id)));
    girls.forEach((st, i) => buckets[buckets.length - 1 - (i % buckets.length)].memberIds.push(String(st.id)));
    return buckets;
  }

  if (method === 'balanced_score' || method === 'by_keterampilan' || method === 'by_kebugaran' || method === 'by_imt') {
    const metric = (s: Student) => {
      if (method === 'by_keterampilan') return getStudentSummary(db, s.id, classId, activeMapel).ket ?? 0;
      if (method === 'by_kebugaran') return getStudentSummary(db, s.id, classId, activeMapel).kebugaran ?? 0;
      if (method === 'by_imt') return parseDec(s.tb) || 0;
      return getScore(s);
    };
    const sorted = [...students].sort((a, b) => metric(b) - metric(a));
    snakeFill(sorted, buckets);
    return buckets;
  }

  if (method === 'random_by_score') {
    const sorted = [...students].sort((a, b) => getScore(b) - getScore(a));
    for (let i = 0; i < sorted.length; i += buckets.length) {
      const tier = shuffle(sorted.slice(i, i + buckets.length));
      tier.forEach((st, j) => buckets[j].memberIds.push(String(st.id)));
    }
    return buckets;
  }

  if (method === 'group_by_score') {
    const sorted = [...students].sort((a, b) => getScore(b) - getScore(a));
    const per = Math.ceil(sorted.length / buckets.length);
    sorted.forEach((st, i) => buckets[Math.min(buckets.length - 1, Math.floor(i / per))].memberIds.push(String(st.id)));
    return buckets;
  }

  if (method === 'score_remedial_mix') {
    const kktp = kktpVal(db);
    const tuntas = shuffle(students.filter((s) => getScore(s) >= kktp));
    const remidi = shuffle(students.filter((s) => getScore(s) < kktp));
    tuntas.forEach((st, i) => buckets[i % buckets.length].memberIds.push(String(st.id)));
    remidi.forEach((st, i) => buckets[i % buckets.length].memberIds.push(String(st.id)));
    return buckets;
  }

  if (method === 'by_absen_az') {
    const per = Math.ceil(students.length / buckets.length);
    students.forEach((st, i) => buckets[Math.min(buckets.length - 1, Math.floor(i / per))].memberIds.push(String(st.id)));
    return buckets;
  }

  shuffle(students).forEach((st, i) => buckets[i % buckets.length].memberIds.push(String(st.id)));
  return buckets;
}

export function parseCSVLine(line: string, sep: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === sep) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur.trim());
  return res;
}

export function parseCSV(text: string): { headers: string[]; data: Record<string, string>[] } {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((l) => l.trim().length > 0);
  if (!lines.length) return { headers: [], data: [] };
  const sample = lines[0].replace(/"[^"]*"/g, '');
  const sep = sample.split(';').length > sample.split(',').length ? ';' : ',';
  const headers = parseCSVLine(lines[0], sep).map((h) => h.trim().toLowerCase());
  const data = lines.slice(1).map((l) => {
    const vals = parseCSVLine(l, sep);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
  return { headers, data };
}

export function csvEscape(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function buildCSV(headers: string[], rows: unknown[][]): string {
  return '\uFEFF' + [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\r\n');
}

export function buildOfflineDocTemplate(params: {
  type: string;
  mapel: string;
  fase: string;
  elemen: string;
  topik: string;
  jp: string;
  notes: string;
  schoolName: string;
  teacherName: string;
  kktp: number;
}): { title: string; content: string } {
  const { type, mapel, fase, elemen, topik, jp, notes, schoolName, teacherName, kktp } = params;
  const labels: Record<string, string> = {
    modul: 'MODUL AJAR',
    cp: 'CP',
    tp: 'TP',
    atp: 'ATP',
    analisis: 'ANALISIS TP',
    kktp: 'KKTP',
  };
  const title = `${labels[type] || 'DOKUMEN'} ${mapel} — ${topik}`;
  const header = `${title.toUpperCase()}
Satuan Pendidikan : ${schoolName}
Guru Penyusun     : ${teacherName}
Mata Pelajaran    : ${mapel}
Fase / Elemen     : Fase ${fase} / ${elemen}
Topik / Materi    : ${topik}
Alokasi Waktu     : ${jp}
KKTP              : ${kktp}
==================================================

`;
  const bodies: Record<string, string> = {
    modul: `A. TUJUAN PEMBELAJARAN\nPeserta didik mampu memahami konsep dan mempraktikkan keterampilan ${topik} secara efektif, aman, kolaboratif, dan sportif.\n\nB. KEGIATAN PEMBELAJARAN (${jp})\n1. Pendahuluan (15 menit): Doa, presensi, cek kondisi medis siswa, apersepsi, dan pemanasan dinamis.\n2. Kegiatan Inti (60 menit): Eksplorasi teknik dasar ${topik}, latihan berpasangan/kelompok, modifikasi permainan, dan umpan balik.\n3. Penutup (15 menit): Pendinginan, refleksi pembelajaran, penguatan karakter, dan informasi pertemuan berikutnya.\n\nC. ASESMEN & DIFERENSIASI\n- Diagnostik: Observasi kesiapan gerak awal & catatan medis.\n- Formatif & Sumatif: Rubrik praktik skala 1–4, observasi sikap sportivitas, dan kuis pemahaman (KKTP ${kktp}).${notes ? `\n\nD. CATATAN KHUSUS\n${notes}` : ''}`,
    cp: `Pada akhir Fase ${fase}, peserta didik mampu mengevaluasi dan mempraktikkan keterampilan spesifik pada materi ${topik} (${mapel}) secara efektif, aman, dan sportif sesuai potensi masing-masing serta menumbuhkan karakter Profil Lulusan.`,
    tp: `1. TP.${fase}.1: Menjelaskan konsep dasar dan keselamatan pada materi ${topik}.\n2. TP.${fase}.2: Mempraktikkan variasi gerak/keterampilan ${topik} secara terstruktur dan modifikasi.\n3. TP.${fase}.3: Menunjukkan sportivitas, disiplin, dan kolaborasi selama pembelajaran ${topik}.`,
    atp: `Pertemuan 1: Pengenalan konsep, keselamatan, & teknik dasar ${topik}.\nPertemuan 2: Kombinasi keterampilan & latihan kelompok.\nPertemuan 3: Penerapan dalam praktik/permainan modifikasi.\nPertemuan 4: Asesmen sumatif, refleksi, remedial/pengayaan.`,
    analisis: `• Kompetensi Utama: Memahami, menerapkan, dan mengevaluasi materi ${topik}.\n• Konten Esensial: Konsep, teknik dasar, keselamatan, dan kolaborasi.\n• Diferensiasi: Penyesuaian intensitas/tempo untuk siswa pemula & berkebutuhan medis khusus.`,
    kktp: `Interval Kriteria Ketuntasan (KKTP ${kktp}):\n• 0–49  : Belum Berkembang (Remedial penuh & pendampingan)\n• 50–${Math.max(50, kktp - 1)} : Mulai Berkembang (Remedial pada indikator belum tuntas)\n• ${kktp}–85 : Cakap / Tuntas\n• 86–100: Sangat Mahir (Pengayaan & tutor sebaya)`,
  };
  return { title, content: header + (bodies[type] || bodies.modul) };
}
