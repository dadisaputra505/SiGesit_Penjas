import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Brain,
  Flame,
  FolderPlus,
  RefreshCcw,
  Shuffle,
  Smile,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_SIKAP_ITEMS,
  QUICK_GROUP_FILTERS,
  RUBRIC_BANKS,
  TKJI_NORMA_ROWS,
} from '../../lib/constants';
import {
  avgPengetahuan,
  calcTKJI,
  clamp,
  getAllKeterampilanBanks,
  getKeterampilanCriteria,
  getPengetahuanColumns,
  getSikapFormItems,
  getSikapForms,
  getStudentSummary,
  kktpVal,
  parseDec,
  shuffle,
  uid,
} from '../../lib/calculations';
import { downloadCSV } from '../../lib/storage';
import { printReports } from '../../lib/printEngine';
import type { KebugaranGrade, PengetahuanGrade } from '../../types';
import { ActionToolbar, ClassSelect, EmptyState, Field, SectionHeader, StatusText, SubTabs } from '../ui/Primitives';
import { ModalFrame } from '../Shell';

type FormCategory = 'keterampilan' | 'pengetahuan' | 'sikap';

export function PenilaianView() {
  const {
    db,
    updateDb,
    penilaianTab,
    setPenilaianTab,
    visibleClasses,
    visibleTps,
    classId,
    setClassId,
    tpId,
    setTpId,
    rubricKey,
    setRubricKey,
    sikapFormKey,
    setSikapFormKey,
    groupSetId,
    studentsByClass,
    className,
    activeTeacher,
    activeMapel,
    effectiveMapel,
    toast,
    askConfirm,
  } = useApp();

  const [showNorma, setShowNorma] = useState(false);
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [shuffleOrder, setShuffleOrder] = useState<string[]>([]);
  const [remedialRule, setRemedialRule] = useState('akhir');
  const [formModal, setFormModal] = useState<{ open: boolean; category: FormCategory; key: string }>({
    open: false,
    category: 'keterampilan',
    key: '',
  });

  const students = useMemo(() => studentsByClass(classId), [studentsByClass, classId]);
  const kktp = kktpVal(db);
  const w = db.settings.weights;

  const banks = useMemo(() => getAllKeterampilanBanks(db), [db]);
  const bankList = useMemo(() => Object.values(banks), [banks]);
  const curBank = banks[rubricKey] || bankList[0];
  const crits = useMemo(
    () => (curBank ? getKeterampilanCriteria(db, curBank.key) : ['Aspek 1', 'Aspek 2', 'Aspek 3', 'Aspek 4']),
    [db, curBank],
  );
  const activeGroupSet = useMemo(
    () => db.groups.find((g) => g.id === groupSetId && g.classId === classId) || null,
    [db.groups, groupSetId, classId],
  );

  const displayStudents = useMemo(() => {
    if (!groupFilter || groupFilter === 'ALL') return students;
    if (groupFilter === '__FILTER_L__') return students.filter((s) => s.jk === 'L');
    if (groupFilter === '__FILTER_P__') return students.filter((s) => s.jk === 'P');
    if (groupFilter === '__FILTER_REMIDI__') {
      return students.filter((s) => getStudentSummary(db, s.id, classId, activeMapel).status === 'Remidi');
    }
    if (groupFilter === '__FILTER_TUNTAS__') {
      return students.filter((s) => getStudentSummary(db, s.id, classId, activeMapel).status === 'Tuntas');
    }
    if (groupFilter === '__SORT_SCORE_DESC__') {
      return [...students].sort(
        (a, b) => (getStudentSummary(db, b.id, classId, activeMapel).akhir ?? -1) - (getStudentSummary(db, a.id, classId, activeMapel).akhir ?? -1),
      );
    }
    if (groupFilter === '__SORT_SCORE_ASC__') {
      return [...students].sort(
        (a, b) => (getStudentSummary(db, a.id, classId, activeMapel).akhir ?? 999) - (getStudentSummary(db, b.id, classId, activeMapel).akhir ?? 999),
      );
    }
    if (groupFilter === '__SHUFFLE_ALL__' || groupFilter === '__SHUFFLE_SCORE__') {
      const order = shuffleOrder.length ? shuffleOrder : students.map((s) => s.id);
      const map = new Map(students.map((s) => [s.id, s]));
      return order.map((id) => map.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    const grp = activeGroupSet?.items.find((it) => it.id === groupFilter);
    if (grp) {
      const ids = new Set(grp.memberIds);
      return students.filter((s) => ids.has(s.id));
    }
    return students;
  }, [students, groupFilter, shuffleOrder, db, classId, activeMapel, activeGroupSet]);

  const tabs = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SubTabs
        active={penilaianTab}
        onChange={(id) => setPenilaianTab(id as any)}
        options={[
          { id: 'keterampilan', label: 'Keterampilan', icon: Activity },
          { id: 'kebugaran', label: 'TKJI', icon: Flame },
          { id: 'pengetahuan', label: 'Pengetahuan', icon: Brain },
          { id: 'sikap', label: 'Sikap', icon: Smile },
          { id: 'bentuk', label: 'Bentuk Nilai', icon: FolderPlus },
          { id: 'remedial', label: 'Remedial', icon: RefreshCcw },
          { id: 'leger', label: 'Leger Rapor', icon: Award },
        ]}
      />
      <ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />
    </div>
  );

  // --- BENTUK PENILAIAN ---
  if (penilaianTab === 'bentuk') {
    const ketBanks = Object.values(getAllKeterampilanBanks(db));
    const pengCols = getPengetahuanColumns(db);
    const skForms = getSikapForms(db);
    const af = db.assessmentForms;
    const hasMod =
      af.deletedBuiltins.keterampilan.length > 0 ||
      af.deletedBuiltins.pengetahuan.length > 0 ||
      af.deletedBuiltins.sikap.length > 0 ||
      Object.keys(af.builtinOverrides.keterampilan).length > 0 ||
      Object.keys(af.builtinOverrides.pengetahuan).length > 0 ||
      Object.keys(af.builtinOverrides.sikap).length > 0;

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card p-5 space-y-3">
          <SectionHeader
            title="Kelola Bentuk Penilaian"
            description={`Semua bentuk yang ditambahkan langsung masuk rata-rata leger (Keterampilan ${w.keterampilan}% · Pengetahuan ${w.pengetahuan}% · Sikap ${w.sikap}%).`}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => setFormModal({ open: true, category: 'keterampilan', key: '' })}
                  className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  + Keterampilan
                </button>
                <button
                  type="button"
                  onClick={() => setFormModal({ open: true, category: 'pengetahuan', key: '' })}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  + Pengetahuan
                </button>
                <button
                  type="button"
                  onClick={() => setFormModal({ open: true, category: 'sikap', key: '' })}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  + Sikap
                </button>
                {hasMod && (
                  <button
                    type="button"
                    onClick={() => {
                      updateDb((prev) => ({
                        ...prev,
                        customRubrics: {},
                        customSikapItems: [...DEFAULT_SIKAP_ITEMS],
                        assessmentForms: {
                          ...prev.assessmentForms,
                          builtinOverrides: { keterampilan: {}, pengetahuan: {}, sikap: {} },
                          deletedBuiltins: { keterampilan: [], pengetahuan: [], sikap: [] },
                        },
                      }));
                      toast('Bentuk penilaian bawaan dipulihkan.', 'success');
                    }}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Pulihkan Bawaan
                  </button>
                )}
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Keterampilan */}
          <div className="surface-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Keterampilan ({ketBanks.length})</h3>
            <div className="divide-y divide-[var(--border)]">
              {ketBanks.map((b) => (
                <div key={b.key} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{b.label}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">{b.builtin ? 'Bawaan' : 'Kustom'}</span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">{b.criteria.join(' · ')}</div>
                  <div className="flex justify-end gap-3 text-xs font-semibold pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRubricKey(b.key);
                        setPenilaianTab('keterampilan');
                      }}
                      className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Nilai
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormModal({ open: true, category: 'keterampilan', key: b.key })}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (ketBanks.length <= 1) return toast('Minimal 1 bentuk keterampilan harus tersisa.', 'warning');
                        askConfirm('Hapus Bentuk', `Hapus rubrik "${b.label}"?`, () => {
                          updateDb((prev) => ({
                            ...prev,
                            assessmentForms: {
                              ...prev.assessmentForms,
                              keterampilan: b.builtin ? prev.assessmentForms.keterampilan : prev.assessmentForms.keterampilan.filter((x) => x.key !== b.key),
                              deletedBuiltins: b.builtin
                                ? { ...prev.assessmentForms.deletedBuiltins, keterampilan: [...prev.assessmentForms.deletedBuiltins.keterampilan, b.key] }
                                : prev.assessmentForms.deletedBuiltins,
                            },
                          }));
                        }, 'Hapus');
                      }}
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pengetahuan */}
          <div className="surface-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Pengetahuan ({pengCols.length})</h3>
            <div className="divide-y divide-[var(--border)]">
              {pengCols.map((c) => (
                <div key={c.key} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">{c.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{c.builtin ? 'Bawaan' : 'Kustom'}</div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => setPenilaianTab('pengetahuan')}
                      className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Nilai
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormModal({ open: true, category: 'pengetahuan', key: c.key })}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (pengCols.length <= 1) return toast('Minimal 1 kolom pengetahuan harus tersisa.', 'warning');
                        askConfirm('Hapus Kolom', `Hapus "${c.label}"?`, () => {
                          updateDb((prev) => ({
                            ...prev,
                            assessmentForms: {
                              ...prev.assessmentForms,
                              pengetahuan: c.builtin ? prev.assessmentForms.pengetahuan : prev.assessmentForms.pengetahuan.filter((x) => x.key !== c.key),
                              deletedBuiltins: c.builtin
                                ? { ...prev.assessmentForms.deletedBuiltins, pengetahuan: [...prev.assessmentForms.deletedBuiltins.pengetahuan, c.key] }
                                : prev.assessmentForms.deletedBuiltins,
                            },
                          }));
                        }, 'Hapus');
                      }}
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sikap */}
          <div className="surface-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Sikap ({skForms.length})</h3>
            <div className="divide-y divide-[var(--border)]">
              {skForms.map((f) => (
                <div key={f.key} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{f.label}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">{f.builtin ? 'Bawaan' : 'Kustom'}</span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">{f.items.join(' · ')}</div>
                  <div className="flex justify-end gap-3 text-xs font-semibold pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSikapFormKey(f.key);
                        setPenilaianTab('sikap');
                      }}
                      className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Nilai
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormModal({ open: true, category: 'sikap', key: f.key })}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (skForms.length <= 1) return toast('Minimal 1 bentuk sikap harus tersisa.', 'warning');
                        askConfirm('Hapus Bentuk', `Hapus "${f.label}"?`, () => {
                          updateDb((prev) => ({
                            ...prev,
                            assessmentForms: {
                              ...prev.assessmentForms,
                              sikap: f.builtin ? prev.assessmentForms.sikap : prev.assessmentForms.sikap.filter((x) => x.key !== f.key),
                              deletedBuiltins: f.builtin
                                ? { ...prev.assessmentForms.deletedBuiltins, sikap: [...prev.assessmentForms.deletedBuiltins.sikap, f.key] }
                                : prev.assessmentForms.deletedBuiltins,
                            },
                          }));
                        }, 'Hapus');
                      }}
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {formModal.open && (
          <AssessmentFormModal
            category={formModal.category}
            formKey={formModal.key}
            db={db}
            onClose={() => setFormModal({ open: false, category: 'keterampilan', key: '' })}
            onSave={(payload) => {
              updateDb((prev) => {
                const afNext = structuredClone(prev.assessmentForms);
                let nextRubrics = { ...prev.customRubrics };
                let nextSikapItems = [...prev.customSikapItems];
                if (payload.category === 'keterampilan') {
                  if (payload.key && RUBRIC_BANKS[payload.key]) {
                    afNext.builtinOverrides.keterampilan[payload.key] = { label: payload.label, criteria: payload.criteria };
                    nextRubrics[payload.key] = payload.criteria;
                  } else if (payload.key) {
                    afNext.keterampilan = afNext.keterampilan.map((x) =>
                      x.key === payload.key ? { ...x, label: payload.label, criteria: payload.criteria } : x,
                    );
                  } else {
                    const nk = uid('rk');
                    afNext.keterampilan.push({ key: nk, label: payload.label, criteria: payload.criteria });
                    setRubricKey(nk);
                  }
                } else if (payload.category === 'pengetahuan') {
                  if (payload.key && ['s1', 's2', 'uts', 'uas'].includes(payload.key)) {
                    afNext.builtinOverrides.pengetahuan[payload.key] = { label: payload.label };
                  } else if (payload.key) {
                    afNext.pengetahuan = afNext.pengetahuan.map((x) =>
                      x.key === payload.key ? { ...x, label: payload.label } : x,
                    );
                  } else {
                    afNext.pengetahuan.push({ key: uid('pgc'), label: payload.label });
                  }
                } else {
                  if (payload.key === 'default') {
                    afNext.builtinOverrides.sikap.default = { label: payload.label };
                    nextSikapItems = payload.items;
                  } else if (payload.key) {
                    afNext.sikap = afNext.sikap.map((x) =>
                      x.key === payload.key ? { ...x, label: payload.label, items: payload.items } : x,
                    );
                  } else {
                    const nk = uid('skf');
                    afNext.sikap.push({ key: nk, label: payload.label, items: payload.items });
                    setSikapFormKey(nk);
                  }
                }
                return { ...prev, assessmentForms: afNext, customRubrics: nextRubrics, customSikapItems: nextSikapItems };
              });
              setFormModal({ open: false, category: 'keterampilan', key: '' });
              toast('Bentuk penilaian disimpan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- KEBUGARAN (TKJI) ---
  if (penilaianTab === 'kebugaran') {
    const updateField = (sid: string, field: string, value: string) => {
      updateDb((prev) => {
        const idx = prev.grades.kebugaran.findIndex((x) => x.studentId === sid);
        if (idx >= 0) {
          const next = [...prev.grades.kebugaran];
          next[idx] = { ...next[idx], [field]: value };
          return { ...prev, grades: { ...prev.grades, kebugaran: next } };
        }
        return {
          ...prev,
          grades: {
            ...prev.grades,
            kebugaran: [...prev.grades.kebugaran, { id: uid('kb'), studentId: sid, classId, [field]: value }],
          },
        };
      });
    };

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)] space-y-4">
            <SectionHeader
              title="Tes Kebugaran Jasmani (TKJI)"
              description="Norma Putra (L) dan Putri (P) dihitung otomatis. Lari jauh mendukung format 4,25 atau 4:15."
              actions={
                <ActionToolbar
                  extra={
                    <button
                      type="button"
                      onClick={() => setShowNorma((v) => !v)}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {showNorma ? 'Tutup Norma' : 'Lihat Norma L/P'}
                    </button>
                  }
                  onExport={() =>
                    downloadCSV(
                      `kebugaran_tkji_${className(classId)}.csv`,
                      ['nama', 'jk', 'lari60', 'gantung_pullup', 'situp', 'loncat', 'lari_jauh', 'skor', 'kategori'],
                      students.map((s) => {
                        const r: Partial<KebugaranGrade> = db.grades.kebugaran.find((x) => x.studentId === s.id) || {};
                        const calc = calcTKJI(s.jk, r);
                        return [s.nama, s.jk, r.lari60 ?? '', r.gantung ?? '', r.baring ?? '', r.loncat ?? '', r.lariJauh ?? '', calc.score ?? '', calc.category];
                      }),
                    )
                  }
                  onPrint={() => printReports.kebugaran(db, activeTeacher, classId, activeMapel)}
                />
              }
            />
            {showNorma && (
              <div className="surface-subtle overflow-x-auto">
                <table className="data-table text-xs">
                  <thead>
                    <tr>
                      <th className="px-4 py-2.5 text-left">Item Tes</th>
                      <th className="px-4 py-2.5 text-center">Putra (L) — 5 | 4 | 3 | 2 | 1</th>
                      <th className="px-4 py-2.5 text-center">Putri (P) — 5 | 4 | 3 | 2 | 1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TKJI_NORMA_ROWS.map((r) => (
                      <tr key={r.test}>
                        <td className="px-4 py-2 font-semibold text-[var(--text-primary)]">{r.test}</td>
                        <td className="px-4 py-2 text-center font-mono">{r.L}</td>
                        <td className="px-4 py-2 text-center font-mono">{r.P}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Siswa</th>
                  <th className="px-2 py-3 text-center">L/P</th>
                  <th className="px-2 py-3 text-center">Lari 60m</th>
                  <th className="px-2 py-3 text-center">Pull Up / Gantung</th>
                  <th className="px-2 py-3 text-center">Sit Up</th>
                  <th className="px-2 py-3 text-center">Loncat (cm)</th>
                  <th className="px-2 py-3 text-center">Lari Jauh</th>
                  <th className="px-3 py-3 text-right">Skor</th>
                  <th className="px-5 py-3 text-left">Kategori</th>
                </tr>
              </thead>
              <tbody>
                {students.length > 0 ? (
                  students.map((s) => {
                    const r: Partial<KebugaranGrade> = db.grades.kebugaran.find((x) => x.studentId === s.id) || {};
                    const calc = calcTKJI(s.jk, r);
                    const cellInput = (field: 'lari60' | 'gantung' | 'baring' | 'loncat' | 'lariJauh', ph = '-') => (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${field} ${s.nama}`}
                        value={r[field] ?? ''}
                        onChange={(e) => updateField(s.id, field, e.target.value)}
                        placeholder={ph}
                        className="field-inline w-16 px-2 py-1 text-center font-mono"
                      />
                    );
                    return (
                      <tr key={s.id}>
                        <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">{s.nama}</td>
                        <td className={`px-2 py-2.5 text-center font-semibold ${s.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}`}>
                          {s.jk}
                        </td>
                        <td className="px-2 py-2 text-center">{cellInput('lari60')}</td>
                        <td className="px-2 py-2 text-center">{cellInput('gantung')}</td>
                        <td className="px-2 py-2 text-center">{cellInput('baring')}</td>
                        <td className="px-2 py-2 text-center">{cellInput('loncat')}</td>
                        <td className="px-2 py-2 text-center">{cellInput('lariJauh', '4:15')}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-[var(--text-primary)]">
                          {calc.score ?? '-'}
                        </td>
                        <td className={`px-5 py-2.5 text-xs font-semibold whitespace-nowrap ${calc.tone}`}>
                          {calc.category}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <EmptyState title="Belum ada siswa pada kelas ini." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- PENGETAHUAN ---
  if (penilaianTab === 'pengetahuan') {
    const cols = getPengetahuanColumns(db);
    const updateVal = (sid: string, colKey: string, raw: string) => {
      const n = parseDec(raw);
      const val = raw.trim() === '' ? '' : Number.isFinite(n) ? clamp(n, 0, 100) : '';
      updateDb((prev) => {
        const idx = prev.grades.pengetahuan.findIndex(
          (x) => x.studentId === sid && (x.mapel || 'Penjas') === effectiveMapel,
        );
        if (idx >= 0) {
          const next = [...prev.grades.pengetahuan];
          next[idx] = { ...next[idx], [colKey]: val };
          return { ...prev, grades: { ...prev.grades, pengetahuan: next } };
        }
        return {
          ...prev,
          grades: {
            ...prev.grades,
            pengetahuan: [...prev.grades.pengetahuan, { id: uid('pg'), studentId: sid, classId, mapel: effectiveMapel, [colKey]: val }],
          },
        };
      });
    };

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Penilaian Pengetahuan (${effectiveMapel})`}
              description={`KKTP ${kktp} · Rata-rata otomatis terhubung ke leger rapor.`}
              actions={
                <ActionToolbar
                  extra={
                    <button
                      type="button"
                      onClick={() => setFormModal({ open: true, category: 'pengetahuan', key: '' })}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      + Kolom
                    </button>
                  }
                  onExport={() =>
                    downloadCSV(
                      `pengetahuan_${className(classId)}.csv`,
                      ['nama', ...cols.map((c) => c.label), 'rata_rata'],
                      students.map((s) => {
                        const r: Partial<PengetahuanGrade> = db.grades.pengetahuan.find((x) => x.studentId === s.id && (x.mapel || 'Penjas') === effectiveMapel) || {};
                        return [s.nama, ...cols.map((c) => r[c.key] ?? ''), avgPengetahuan(db, r) ?? ''];
                      }),
                    )
                  }
                  onPrint={() => printReports.pengetahuan(db, activeTeacher, classId, effectiveMapel)}
                />
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Siswa</th>
                  {cols.map((c) => (
                    <th key={c.key} className="px-3 py-3 text-center">
                      {c.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Rata-rata</th>
                  <th className="px-5 py-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const r: Partial<PengetahuanGrade> = db.grades.pengetahuan.find((x) => x.studentId === s.id && (x.mapel || 'Penjas') === effectiveMapel) || {};
                  const avg = avgPengetahuan(db, r);
                  const ok = avg !== null && avg >= kktp;
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">{s.nama}</td>
                      {cols.map((c) => (
                        <td key={c.key} className="px-3 py-2 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`${c.label} ${s.nama}`}
                            value={r[c.key] ?? ''}
                            onChange={(e) => updateVal(s.id, c.key, e.target.value)}
                            placeholder="-"
                            className="field-inline w-16 px-2 py-1 text-center font-mono"
                          />
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[var(--text-primary)]">
                        {avg ?? '-'}
                      </td>
                      <td className="px-5 py-2.5">
                        <StatusText label={avg === null ? 'Kosong' : ok ? 'Tuntas' : 'Remidi'} tone={avg === null ? 'muted' : ok ? 'ok' : 'err'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- SIKAP ---
  if (penilaianTab === 'sikap') {
    const forms = getSikapForms(db);
    const items = getSikapFormItems(db, sikapFormKey);

    const setScore = (sid: string, idx: number, n: number) => {
      updateDb((prev) => {
        const gIdx = prev.grades.sikap.findIndex(
          (x) => x.studentId === sid && x.tpId === tpId && (x.formKey || 'default') === sikapFormKey,
        );
        const existing = gIdx >= 0 ? prev.grades.sikap[gIdx] : null;
        const criteria = existing ? [...existing.criteria] : items.map(() => null);
        criteria[idx] = criteria[idx] === n ? null : n;
        const filled = criteria.slice(0, items.length).filter((v): v is number => v !== null && Number.isFinite(v));
        const score = filled.length ? Math.round((filled.reduce((a, b) => a + b, 0) / (filled.length * 4)) * 100) : null;
        if (gIdx >= 0) {
          const next = [...prev.grades.sikap];
          next[gIdx] = { ...next[gIdx], criteria, score };
          return { ...prev, grades: { ...prev.grades, sikap: next } };
        }
        return {
          ...prev,
          grades: {
            ...prev.grades,
            sikap: [...prev.grades.sikap, { id: uid('sk'), studentId: sid, classId, tpId, formKey: sikapFormKey, criteria, score, note: '' }],
          },
        };
      });
    };

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)] space-y-3">
            <SectionHeader
              title="Penilaian Sikap & Sportivitas"
              description="Pilih skor 1–4 pada setiap aspek observasi."
              actions={
                <ActionToolbar
                  onExport={() =>
                    downloadCSV(
                      `sikap_${className(classId)}.csv`,
                      ['nama', ...items, 'nilai', 'catatan'],
                      students.map((s) => {
                        const g = db.grades.sikap.find((x) => x.studentId === s.id && x.tpId === tpId && (x.formKey || 'default') === sikapFormKey);
                        return [s.nama, ...items.map((_, i) => g?.criteria?.[i] ?? ''), g?.score ?? '', g?.note || ''];
                      }),
                    )
                  }
                  onPrint={() => printReports.sikap(db, activeTeacher, classId, tpId, sikapFormKey, activeMapel)}
                />
              }
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Instrumen Sikap"
                value={sikapFormKey}
                onChange={(e) => setSikapFormKey(e.target.value)}
                className="field-inline px-3 py-1.5 font-semibold"
              >
                {forms.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih TP"
                value={tpId}
                onChange={(e) => setTpId(e.target.value)}
                className="field-inline px-3 py-1.5 font-semibold"
              >
                {visibleTps.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.kode}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Siswa</th>
                  {items.map((it) => (
                    <th key={it} className="px-2 py-3 text-center">
                      {it}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Nilai</th>
                  <th className="px-5 py-3 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const g = db.grades.sikap.find((x) => x.studentId === s.id && x.tpId === tpId && (x.formKey || 'default') === sikapFormKey);
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">{s.nama}</td>
                      {items.map((_, idx) => {
                        const val = g?.criteria?.[idx] ?? null;
                        return (
                          <td key={idx} className="px-2 py-2 text-center whitespace-nowrap">
                            <div className="inline-flex gap-1">
                              {[1, 2, 3, 4].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  aria-pressed={val === n}
                                  onClick={() => setScore(s.id, idx, n)}
                                  className={`w-8 h-8 rounded-md border text-xs font-bold font-mono transition-colors cursor-pointer ${
                                    val === n
                                      ? 'bg-[var(--accent)] text-white border-transparent'
                                      : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent-ink)]'
                                  }`}
                                >
                                  {n}
                                </button>
                              ))}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                        {g?.score === null || g?.score === undefined ? (
                          <span className="text-[var(--text-muted)]">-</span>
                        ) : (
                          <span className={g.score >= kktp ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {g.score}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2">
                        <input
                          type="text"
                          aria-label={`Catatan sikap ${s.nama}`}
                          value={g?.note || ''}
                          onChange={(e) => {
                            const note = e.target.value;
                            updateDb((prev) => {
                              const idx = prev.grades.sikap.findIndex(
                                (x) => x.studentId === s.id && x.tpId === tpId && (x.formKey || 'default') === sikapFormKey,
                              );
                              if (idx >= 0) {
                                const next = [...prev.grades.sikap];
                                next[idx] = { ...next[idx], note };
                                return { ...prev, grades: { ...prev.grades, sikap: next } };
                              }
                              return {
                                ...prev,
                                grades: {
                                  ...prev.grades,
                                  sikap: [...prev.grades.sikap, { id: uid('sk'), studentId: s.id, classId, tpId, formKey: sikapFormKey, criteria: [], score: null, note }],
                                },
                              };
                            });
                          }}
                          placeholder="Catatan..."
                          className="field-inline w-36 px-2.5 py-1"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- REMEDIAL ---
  if (penilaianTab === 'remedial') {
    const targets = students
      .map((student) => {
        const sum = getStudentSummary(db, student.id, classId, activeMapel);
        const originVal =
          remedialRule === 'akhir'
            ? sum.rawAkhir
            : remedialRule === 'keterampilan'
              ? sum.ket
              : remedialRule === 'kebugaran'
                ? sum.kebugaran
                : remedialRule === 'pengetahuan'
                  ? sum.pengetahuan
                  : sum.sikap;
        const rem = db.grades.remedial.find((r) => r.studentId === student.id && (r.mapel || 'Penjas') === effectiveMapel);
        return { student, originVal, rem };
      })
      .filter((x) => x.originVal !== null && x.originVal < kktp);

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Program Remedial (< KKTP ${kktp})`}
              description="Nilai perbaikan otomatis diterapkan di leger rapor (ditandai R) jika lebih tinggi dari nilai awal."
              actions={
                <>
                  <select
                    aria-label="Filter Komponen Remedial"
                    value={remedialRule}
                    onChange={(e) => setRemedialRule(e.target.value)}
                    className="field-inline px-3 py-1.5 font-semibold"
                  >
                    <option value="akhir">Berdasarkan Nilai Akhir</option>
                    <option value="keterampilan">Keterampilan</option>
                    <option value="kebugaran">Kebugaran</option>
                    <option value="pengetahuan">Pengetahuan</option>
                    <option value="sikap">Sikap</option>
                  </select>
                  <ActionToolbar
                    onExport={() =>
                      downloadCSV(
                        `remedial_${className(classId)}.csv`,
                        ['nama', 'nilai_awal', 'kktp', 'perbaikan', 'catatan'],
                        targets.map((x) => [x.student.nama, x.originVal ?? '', kktp, x.rem?.score ?? '', x.rem?.note || '']),
                      )
                    }
                    onPrint={() => printReports.remedial(db, activeTeacher, classId, effectiveMapel, remedialRule)}
                  />
                </>
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Siswa</th>
                  <th className="px-3 py-3 text-right">Nilai Awal</th>
                  <th className="px-3 py-3 text-right">KKTP</th>
                  <th className="px-3 py-3 text-center">Perbaikan</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {targets.length > 0 ? (
                  targets.map(({ student, originVal, rem }) => {
                    const rVal = rem && rem.score !== '' ? Number(rem.score) : null;
                    const fixed = rVal !== null && rVal >= kktp;
                    return (
                      <tr key={student.id}>
                        <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{student.nama}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                          {originVal}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-muted)]">{kktp}</td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Nilai perbaikan ${student.nama}`}
                            value={rem?.score ?? ''}
                            onChange={(e) => {
                              const n = parseDec(e.target.value);
                              const val: number | '' = Number.isFinite(n) ? clamp(n, 0, 100) : '';
                              updateDb((prev) => {
                                const idx = prev.grades.remedial.findIndex(
                                  (r) => r.studentId === student.id && (r.mapel || 'Penjas') === effectiveMapel,
                                );
                                if (idx >= 0) {
                                  const next = [...prev.grades.remedial];
                                  next[idx] = { ...next[idx], score: val };
                                  return { ...prev, grades: { ...prev.grades, remedial: next } };
                                }
                                return {
                                  ...prev,
                                  grades: {
                                    ...prev.grades,
                                    remedial: [...prev.grades.remedial, { id: uid('rem'), studentId: student.id, classId, mapel: effectiveMapel, score: val, note: '' }],
                                  },
                                };
                              });
                            }}
                            placeholder="-"
                            className="field-inline w-20 px-2 py-1 text-center font-mono font-semibold"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <StatusText label={fixed ? 'Tuntas (Remidi)' : 'Belum Tuntas'} tone={fixed ? 'ok' : 'err'} />
                        </td>
                        <td className="px-5 py-2">
                          <input
                            type="text"
                            aria-label={`Catatan remedial ${student.nama}`}
                            value={rem?.note || ''}
                            onChange={(e) => {
                              const note = e.target.value;
                              updateDb((prev) => {
                                const idx = prev.grades.remedial.findIndex(
                                  (r) => r.studentId === student.id && (r.mapel || 'Penjas') === effectiveMapel,
                                );
                                if (idx >= 0) {
                                  const next = [...prev.grades.remedial];
                                  next[idx] = { ...next[idx], note };
                                  return { ...prev, grades: { ...prev.grades, remedial: next } };
                                }
                                return {
                                  ...prev,
                                  grades: {
                                    ...prev.grades,
                                    remedial: [...prev.grades.remedial, { id: uid('rem'), studentId: student.id, classId, mapel: effectiveMapel, score: '', note }],
                                  },
                                };
                              });
                            }}
                            placeholder="Tugas / latihan perbaikan..."
                            className="field-inline w-full min-w-[160px] px-2.5 py-1"
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState title="Seluruh siswa telah mencapai KKTP atau belum memiliki nilai di bawah batas." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- LEGER RAPOR ---
  if (penilaianTab === 'leger') {
    const summaries = students.map((s) => ({ s, sum: getStudentSummary(db, s.id, classId, activeMapel) }));
    const tuntasCnt = summaries.filter((x) => x.sum.status === 'Tuntas').length;
    const remidiCnt = summaries.filter((x) => x.sum.status === 'Remidi').length;

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Leger Nilai Akhir · Kelas ${className(classId)}`}
              description={`Bobot: Ket ${w.keterampilan}% · Keb ${w.kebugaran}% · Peng ${w.pengetahuan}% · Skp ${w.sikap}% · Hadir ${w.kehadiran}% · ${tuntasCnt} Tuntas · ${remidiCnt} Remidi`}
              actions={
                <ActionToolbar
                  onExport={() =>
                    downloadCSV(
                      `leger_rapor_${className(classId)}.csv`,
                      ['nisn', 'nama', 'jk', 'keterampilan', 'kebugaran', 'pengetahuan', 'sikap', 'kehadiran', 'kustom', 'nilai_akhir', 'predikat', 'status', 'deskripsi'],
                      summaries.map(({ s, sum }) => [
                        s.nisn,
                        s.nama,
                        s.jk,
                        sum.ket ?? '',
                        sum.kebugaran ?? '',
                        sum.pengetahuan ?? '',
                        sum.sikap ?? '',
                        sum.kehadiran ?? '',
                        sum.customAvg ?? '',
                        sum.akhir ?? '',
                        sum.predikat,
                        sum.status,
                        sum.deskripsi,
                      ]),
                    )
                  }
                  onPrint={() => printReports.leger(db, activeTeacher, classId, activeMapel)}
                />
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-center w-12">No</th>
                  <th className="px-4 py-3 text-left">Siswa</th>
                  <th className="px-2.5 py-3 text-right">Ket</th>
                  <th className="px-2.5 py-3 text-right">Keb</th>
                  <th className="px-2.5 py-3 text-right">Peng</th>
                  <th className="px-2.5 py-3 text-right">Skp</th>
                  <th className="px-2.5 py-3 text-right">Hadir</th>
                  <th className="px-2.5 py-3 text-right">Kustom</th>
                  <th className="px-3 py-3 text-right">Akhir</th>
                  <th className="px-2.5 py-3 text-center">Pred</th>
                  <th className="px-3 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Deskripsi Rapor</th>
                </tr>
              </thead>
              <tbody>
                {summaries.length > 0 ? (
                  summaries.map(({ s, sum }, i) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3 text-center font-mono text-[var(--text-muted)]">{i + 1}</td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {s.nama}{' '}
                        <span className={`font-normal text-xs ${s.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}`}>
                          ({s.jk})
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.ket ?? '-'}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.kebugaran ?? '-'}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.pengetahuan ?? '-'}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.sikap ?? '-'}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.kehadiran === null ? '-' : `${sum.kehadiran}%`}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums">{sum.customAvg ?? '-'}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-extrabold text-[var(--text-primary)]">
                        {sum.akhir ?? '-'}
                        {sum.remApplied && <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-400">R</span>}
                      </td>
                      <td className="px-2.5 py-3 text-center font-mono font-bold">{sum.predikat}</td>
                      <td className="px-3 py-3">
                        <StatusText
                          label={sum.status}
                          tone={sum.status === 'Tuntas' ? 'ok' : sum.status === 'Remidi' ? 'err' : 'muted'}
                        />
                      </td>
                      <td className="px-5 py-3 text-xs text-[var(--text-secondary)] min-w-[230px] leading-relaxed">
                        {sum.deskripsi}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={12}>
                      <EmptyState title="Belum ada siswa pada kelas ini." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- DEFAULT: KETERAMPILAN (PRAKTIK) ---

  const setKetScore = (sid: string, idx: number, n: number) => {
    if (!curBank) return;
    updateDb((prev) => {
      const gIdx = prev.grades.keterampilan.findIndex(
        (x) => x.studentId === sid && x.tpId === tpId && x.rubricKey === curBank.key,
      );
      const existing = gIdx >= 0 ? prev.grades.keterampilan[gIdx] : null;
      const criteria = existing ? [...existing.criteria] : [null, null, null, null];
      criteria[idx] = criteria[idx] === n ? null : n;
      const filled = criteria.filter((v): v is number => v !== null && Number.isFinite(v));
      const score = filled.length ? Math.round((filled.reduce((a, b) => a + b, 0) / (filled.length * 4)) * 100) : null;
      if (gIdx >= 0) {
        const next = [...prev.grades.keterampilan];
        next[gIdx] = { ...next[gIdx], criteria, score };
        return { ...prev, grades: { ...prev.grades, keterampilan: next } };
      }
      return {
        ...prev,
        grades: {
          ...prev.grades,
          keterampilan: [
            ...prev.grades.keterampilan,
            { id: uid('gk'), studentId: sid, classId, tpId, rubricKey: curBank.key, criteria, score, note: '' },
          ],
        },
      };
    });
  };

  return (
    <div className="space-y-5">
      {tabs}
      <div className="surface-card overflow-hidden">
        <div className="p-5 border-b border-[var(--border)] space-y-4">
          <SectionHeader
            title="Penilaian Keterampilan (Praktik Rubrik 1–4)"
            description={`Menampilkan ${displayStudents.length} dari ${students.length} siswa · KKTP ${kktp}`}
            actions={
              <ActionToolbar
                onExport={() => {
                  if (!curBank) return;
                  downloadCSV(
                    `keterampilan_${curBank.key}_${className(classId)}.csv`,
                    ['nama', 'jk', ...crits, 'nilai', 'catatan'],
                    students.map((s) => {
                      const g = db.grades.keterampilan.find((x) => x.studentId === s.id && x.tpId === tpId && x.rubricKey === curBank.key);
                      return [s.nama, s.jk, ...crits.map((_, i) => g?.criteria?.[i] ?? ''), g?.score ?? '', g?.note || ''];
                    }),
                  );
                }}
                onPrint={() => curBank && printReports.keterampilan(db, activeTeacher, classId, tpId, curBank.key, activeMapel)}
              />
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Rubrik Keterampilan"
              value={curBank?.key || ''}
              onChange={(e) => setRubricKey(e.target.value)}
              className="field-inline px-3 py-1.5 font-semibold"
            >
              {bankList.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Tujuan Pembelajaran"
              value={tpId}
              onChange={(e) => setTpId(e.target.value)}
              className="field-inline px-3 py-1.5 font-semibold"
            >
              {visibleTps.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.kode}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter atau Urutkan Siswa"
              value={groupFilter}
              onChange={(e) => {
                const v = e.target.value;
                setGroupFilter(v);
                if (v === '__SHUFFLE_ALL__' || v === '__SHUFFLE_SCORE__') {
                  setShuffleOrder(shuffle(students).map((s) => s.id));
                }
              }}
              className="field-inline px-3 py-1.5 font-semibold"
            >
              <option value="ALL">Semua Siswa (A–Z)</option>
              {activeGroupSet && (
                <optgroup label={`Kelompok: ${activeGroupSet.name}`}>
                  {activeGroupSet.items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.memberIds.length})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Filter & Urutan Cepat">
                {Object.entries(QUICK_GROUP_FILTERS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </optgroup>
            </select>
            {(groupFilter === '__SHUFFLE_ALL__' || groupFilter === '__SHUFFLE_SCORE__') && (
              <button
                type="button"
                onClick={() => setShuffleOrder(shuffle(students).map((s) => s.id))}
                className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Acak Ulang</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormModal({ open: true, category: 'keterampilan', key: curBank?.key || '' })}
              className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Edit Aspek
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-5 py-3 text-left">Siswa</th>
                {crits.map((c) => (
                  <th key={c} className="px-2 py-3 text-center">
                    {c}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Nilai</th>
                <th className="px-5 py-3 text-left">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {displayStudents.length > 0 ? (
                displayStudents.map((s) => {
                  const g = db.grades.keterampilan.find(
                    (x) => x.studentId === s.id && x.tpId === tpId && x.rubricKey === curBank?.key,
                  );
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {s.nama}{' '}
                        <span className={`font-normal text-xs ${s.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}`}>
                          ({s.jk})
                        </span>
                      </td>
                      {[0, 1, 2, 3].map((idx) => {
                        const val = g?.criteria?.[idx] ?? null;
                        return (
                          <td key={idx} className="px-2 py-2 text-center whitespace-nowrap">
                            <div className="inline-flex gap-1" role="group" aria-label={`${crits[idx]} ${s.nama}`}>
                              {[1, 2, 3, 4].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  aria-pressed={val === n}
                                  onClick={() => setKetScore(s.id, idx, n)}
                                  className={`w-8 h-8 rounded-md border text-xs font-bold font-mono transition-colors cursor-pointer ${
                                    val === n
                                      ? 'bg-[var(--accent)] text-white border-transparent'
                                      : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent-ink)]'
                                  }`}
                                >
                                  {n}
                                </button>
                              ))}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                        {g?.score === null || g?.score === undefined ? (
                          <span className="text-[var(--text-muted)]">-</span>
                        ) : (
                          <span className={g.score >= kktp ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {g.score}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2">
                        <input
                          type="text"
                          aria-label={`Catatan praktik ${s.nama}`}
                          value={g?.note || ''}
                          onChange={(e) => {
                            const note = e.target.value;
                            if (!curBank) return;
                            updateDb((prev) => {
                              const idx = prev.grades.keterampilan.findIndex(
                                (x) => x.studentId === s.id && x.tpId === tpId && x.rubricKey === curBank.key,
                              );
                              if (idx >= 0) {
                                const next = [...prev.grades.keterampilan];
                                next[idx] = { ...next[idx], note };
                                return { ...prev, grades: { ...prev.grades, keterampilan: next } };
                              }
                              return {
                                ...prev,
                                grades: {
                                  ...prev.grades,
                                  keterampilan: [
                                    ...prev.grades.keterampilan,
                                    { id: uid('gk'), studentId: s.id, classId, tpId, rubricKey: curBank.key, criteria: [null, null, null, null], score: null, note },
                                  ],
                                },
                              };
                            });
                          }}
                          placeholder="Catatan..."
                          className="field-inline w-36 px-2.5 py-1"
                        />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <EmptyState title="Tidak ada siswa yang sesuai dengan filter ini." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formModal.open && (
        <AssessmentFormModal
          category={formModal.category}
          formKey={formModal.key}
          db={db}
          onClose={() => setFormModal({ open: false, category: 'keterampilan', key: '' })}
          onSave={(payload) => {
            updateDb((prev) => {
              const afNext = structuredClone(prev.assessmentForms);
              const nextRubrics = { ...prev.customRubrics };
              if (payload.category === 'keterampilan') {
                if (payload.key && RUBRIC_BANKS[payload.key]) {
                  afNext.builtinOverrides.keterampilan[payload.key] = { label: payload.label, criteria: payload.criteria };
                  nextRubrics[payload.key] = payload.criteria;
                } else if (payload.key) {
                  afNext.keterampilan = afNext.keterampilan.map((x) =>
                    x.key === payload.key ? { ...x, label: payload.label, criteria: payload.criteria } : x,
                  );
                } else {
                  const nk = uid('rk');
                  afNext.keterampilan.push({ key: nk, label: payload.label, criteria: payload.criteria });
                  setRubricKey(nk);
                }
              }
              return { ...prev, assessmentForms: afNext, customRubrics: nextRubrics };
            });
            setFormModal({ open: false, category: 'keterampilan', key: '' });
            toast('Rubrik keterampilan disimpan.', 'success');
          }}
        />
      )}
    </div>
  );
}

function AssessmentFormModal({
  category,
  formKey,
  db,
  onClose,
  onSave,
}: {
  category: FormCategory;
  formKey: string;
  db: any;
  onClose: () => void;
  onSave: (
    payload:
      | { category: 'keterampilan'; key: string; label: string; criteria: string[] }
      | { category: 'pengetahuan'; key: string; label: string }
      | { category: 'sikap'; key: string; label: string; items: string[] },
  ) => void;
}) {
  const existingKet = category === 'keterampilan' && formKey ? getAllKeterampilanBanks(db)[formKey] : null;
  const existingPeng = category === 'pengetahuan' && formKey ? getPengetahuanColumns(db).find((c) => c.key === formKey) : null;
  const existingSikap = category === 'sikap' && formKey ? getSikapForms(db).find((f) => f.key === formKey) : null;

  const [label, setLabel] = useState(existingKet?.label || existingPeng?.label || existingSikap?.label || '');
  const [criteria, setCriteria] = useState<string[]>(existingKet?.criteria || ['Persiapan', 'Pelaksanaan', 'Hasil', 'Sikap']);
  const [itemsText, setItemsText] = useState((existingSikap?.items || ['Sportivitas', 'Disiplin', 'Kerja Sama']).join('\n'));

  const title =
    category === 'keterampilan'
      ? existingKet
        ? 'Edit Bentuk Keterampilan'
        : 'Tambah Bentuk Keterampilan'
      : category === 'pengetahuan'
        ? existingPeng
          ? 'Edit Kolom Pengetahuan'
          : 'Tambah Kolom Pengetahuan'
        : existingSikap
          ? 'Edit Bentuk Sikap'
          : 'Tambah Bentuk Sikap';

  return (
    <ModalFrame title={title} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          if (category === 'keterampilan') {
            onSave({ category, key: formKey, label: label.trim(), criteria: criteria.map((c, i) => c.trim() || `Aspek ${i + 1}`) });
          } else if (category === 'pengetahuan') {
            onSave({ category, key: formKey, label: label.trim() });
          } else {
            const items = itemsText.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8);
            if (!items.length) return;
            onSave({ category, key: formKey, label: label.trim(), items });
          }
        }}
        className="space-y-4"
      >
        <Field label="Nama Bentuk Penilaian">
          <input type="text" required value={label} onChange={(e) => setLabel(e.target.value)} className="field-input" autoFocus />
        </Field>
        {category === 'keterampilan' && (
          <div className="grid grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <Field key={i} label={`Aspek ${i + 1}`}>
                <input
                  type="text"
                  required
                  value={criteria[i] || ''}
                  onChange={(e) =>
                    setCriteria((prev) => prev.map((c, idx) => (idx === i ? e.target.value : c)))
                  }
                  className="field-input"
                />
              </Field>
            ))}
          </div>
        )}
        {category === 'sikap' && (
          <Field label="Daftar Aspek (1 baris per aspek)">
            <textarea rows={5} required value={itemsText} onChange={(e) => setItemsText(e.target.value)} className="field-input" />
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <button type="button" onClick={onClose} className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer">
            Batal
          </button>
          <button type="submit" className="btn-primary px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer">
            Simpan
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
