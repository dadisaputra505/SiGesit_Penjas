import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase, hashPass } from './constants';
import {
  buildGroupBuckets,
  calcIMT,
  calcTKJI,
  getAttendanceStats,
  getClassSummaries,
  getStudentSummary,
  groupGenderStats,
  parseCSV,
  parseMinutes,
} from './calculations';

test('hashPass produces deterministic salted hash', () => {
  const h1 = hashPass('admin123');
  const h2 = hashPass('admin123');
  const h3 = hashPass('wrong');
  assert.ok(h1.startsWith('h1$'));
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('calcIMT classifies body mass index accurately', () => {
  assert.equal(calcIMT('', '').val, '-');
  assert.equal(calcIMT(160, 45).label, 'Kurus');
  assert.equal(calcIMT(170, 62).label, 'Normal');
  assert.equal(calcIMT(165, 70).label, 'Gemuk');
  assert.equal(calcIMT(160, 75).label, 'Obesitas');
});

test('parseMinutes supports mm:ss and decimal strings', () => {
  assert.equal(parseMinutes('4:30'), 4.5);
  assert.equal(parseMinutes('4,25'), 4.25);
  assert.ok(Number.isNaN(parseMinutes('abc')));
});

test('calcTKJI respects gender norms and rejects negative inputs', () => {
  const boy = calcTKJI('L', { lari60: '7.1', gantung: '18', baring: '40', loncat: '68', lariJauh: '3:15' });
  assert.equal(boy.score, 100);
  assert.equal(boy.category, 'Baik Sekali');

  const girl = calcTKJI('P', { lari60: '8.3', gantung: '42', baring: '30', loncat: '52', lariJauh: '3:40' });
  assert.equal(girl.score, 100);

  const neg = calcTKJI('L', { lari60: '-5', gantung: '-2' });
  assert.equal(neg.score, null);
  assert.equal(neg.category, 'Belum diisi');
});

test('getAttendanceStats calculates weighted percentage (H/BS/CD=1, S/I=0.5, A=0)', () => {
  const db = createSeedDatabase();
  const salsabila = getAttendanceStats(db, 'st_mxur71t4_uvgw7', 'cls_mxur684j_42ug8', 'Penjas');
  assert.equal(salsabila.counts.H, 3);
  assert.equal(salsabila.pct, 100);

  const ahmad = getAttendanceStats(db, 'st_mxur9743_1m1mk', 'cls_mxur684j_42ug8', 'Penjas');
  assert.equal(ahmad.counts.A, 1);
  assert.equal(ahmad.counts.H, 1);
  assert.equal(ahmad.counts.I, 1);
  assert.equal(ahmad.pct, 50);
});

test('getStudentSummary computes weighted score and applies remedial when eligible', () => {
  const db = createSeedDatabase();
  const sum = getStudentSummary(db, 'st_mxur9743_1m1mk', 'cls_mxur684j_42ug8', 'Penjas');
  assert.equal(sum.status, 'Remidi');
  assert.ok(sum.rawAkhir !== null && sum.rawAkhir < 75);

  db.grades.remedial.push({
    id: 'rem_test',
    studentId: 'st_mxur9743_1m1mk',
    classId: 'cls_mxur684j_42ug8',
    mapel: 'Penjas',
    score: 78,
    note: 'Perbaikan praktik',
  });
  const after = getStudentSummary(db, 'st_mxur9743_1m1mk', 'cls_mxur684j_42ug8', 'Penjas');
  assert.equal(after.remApplied, true);
  assert.equal(after.akhir, 78);
  assert.equal(after.status, 'Tuntas');
  assert.equal(after.predikat, 'C');
});

test('buildGroupBuckets handles gender separation and balanced scoring', () => {
  const db = createSeedDatabase();
  const sep = buildGroupBuckets(db, 'cls_mxur684j_42ug8', 'gender_sep', 2, 'Penjas');
  assert.equal(sep.length, 2);
  const kinds = sep.map((b) => groupGenderStats(db.students, b.memberIds).kind);
  assert.ok(kinds.includes('Putra'));
  assert.ok(kinds.includes('Putri'));

  const onlyL = buildGroupBuckets(db, 'cls_mxur684j_42ug8', 'only_L', 2, 'Penjas');
  assert.equal(onlyL.length, 1);
  assert.equal(onlyL[0].memberIds.length, 1);
});

test('parseCSV handles BOM, quoted commas, and semicolons', () => {
  const csvComma = '\uFEFFnisn,nama,catatan\n"001","Budi, S.Pd.","Sehat"';
  const parsed = parseCSV(csvComma);
  assert.equal(parsed.data.length, 1);
  assert.equal(parsed.data[0].nama, 'Budi, S.Pd.');

  const csvSemi = 'nisn;nama;jk\n002;Ani;P';
  const parsed2 = parseCSV(csvSemi);
  assert.equal(parsed2.data[0].nama, 'Ani');
  assert.equal(parsed2.data[0].jk, 'P');
});

test('getClassSummaries matches getStudentSummary for every student', () => {
  const db = createSeedDatabase();
  const classId = 'cls_mxur684j_42ug8';
  const students = db.students.filter((s) => s.classId === classId);
  const batch = getClassSummaries(db, students, classId, 'Penjas');
  assert.equal(batch.size, students.length);
  for (const s of students) {
    assert.deepEqual(batch.get(s.id), getStudentSummary(db, s.id, classId, 'Penjas'));
  }
});
