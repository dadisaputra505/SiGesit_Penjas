import React, { useMemo, useState } from 'react';
import { LayoutGrid, Package, Plus, Search, Shuffle, Trash2, Users, UsersRound, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FASE_LIST, GROUP_METHODS } from '../../lib/constants';
import {
  buildGroupBuckets,
  calcIMT,
  groupGenderStats,
  parseDec,
  todayIso,
  uid,
} from '../../lib/calculations';
import { downloadExcel, parseExcelFile } from '../../lib/excel';
import { printReports } from '../../lib/printEngine';
import type { ClassRoom, Gender, SarprasItem, Student } from '../../types';
import { ActionToolbar, ClassSelect, EmptyState, Field, SectionHeader, SubTabs } from '../ui/Primitives';
import { ModalFrame } from '../Shell';

export function MasterView() {
  const {
    db,
    updateDb,
    masterTab,
    setMasterTab,
    visibleClasses,
    classId,
    setClassId,
    studentsByClass,
    className,
    activeTeacher,
    activeMapel,
    tpId,
    groupSetId,
    setGroupSetId,
    openClassIn,
    toast,
    askConfirm,
  } = useApp();

  const [search, setSearch] = useState('');
  const [grpName, setGrpName] = useState('');
  const [grpMethod, setGrpMethod] = useState('gender_mix');
  const [grpCount, setGrpCount] = useState(2);

  const [studentModal, setStudentModal] = useState<{ open: boolean; editing: Student | null }>({ open: false, editing: null });
  const [classModal, setClassModal] = useState<{ open: boolean; editing: ClassRoom | null }>({ open: false, editing: null });
  const [sarprasModal, setSarprasModal] = useState<{ open: boolean; editing: SarprasItem | null }>({ open: false, editing: null });

  const students = useMemo(() => studentsByClass(classId), [studentsByClass, classId]);
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => s.nama.toLowerCase().includes(q) || s.nisn.toLowerCase().includes(q));
  }, [students, search]);

  const classGroupSets = useMemo(() => db.groups.filter((g) => g.classId === classId), [db.groups, classId]);
  const activeGroupSet = useMemo(() => classGroupSets.find((g) => g.id === groupSetId) || null, [classGroupSets, groupSetId]);

  const tabs = (
    <SubTabs
      active={masterTab}
      onChange={(id) => setMasterTab(id as any)}
      options={[
        { id: 'siswa', label: 'Siswa & IMT', icon: Users },
        { id: 'kelas', label: 'Kelas (Fase A–F)', icon: LayoutGrid },
        { id: 'kelompok', label: 'Kelompok Tugas', icon: UsersRound },
        { id: 'sarpras', label: 'Inventaris Sarpras', icon: Package },
      ]}
    />
  );

  // --- Excel handlers ---
  const handleImportSiswa = async (file: File) => {
    if (!classId) return toast('Pilih kelas terlebih dahulu.', 'warning');
    try {
      const { data } = await parseExcelFile(file);
      const added: Student[] = [];
      data.forEach((r) => {
        const nama = (r.nama || r.nama_siswa || r.nama_lengkap || '').trim();
        if (!nama) return;
        const jk: Gender = String(r.jk || r.lp || r.jenis_kelamin || 'L').trim().toUpperCase().startsWith('P') ? 'P' : 'L';
        const tb = parseDec(r.tb || r.tinggi);
        const bb = parseDec(r.bb || r.berat);
        added.push({
          id: uid('st'),
          classId,
          nisn: (r.nisn || '-').trim(),
          nama,
          jk,
          tb: Number.isFinite(tb) ? tb : '',
          bb: Number.isFinite(bb) ? bb : '',
          medis: (r.medis || r.catatan_medis || '-').trim(),
        });
      });
      if (!added.length) return toast('Tidak ada baris siswa valid di file Excel.', 'warning');
      updateDb((prev) => ({ ...prev, students: [...prev.students, ...added] }));
      toast(`${added.length} siswa berhasil diimpor dari Excel.`, 'success');
    } catch {
      toast('Gagal membaca file Excel (.xlsx/.xls). Pastikan format file valid.', 'warning');
    }
  };

  const handleImportKelas = async (file: File) => {
    try {
      const { data } = await parseExcelFile(file);
      let count = 0;
      updateDb((prev) => {
        const nextClasses = [...prev.classes];
        data.forEach((r) => {
          const nama = (r.nama_kelas || r.nama || r.kelas || '').trim();
          if (!nama || nextClasses.some((c) => c.nama.toLowerCase() === nama.toLowerCase())) return;
          const faseRaw = String(r.fase || 'E').toUpperCase().replace('FASE', '').trim();
          nextClasses.push({
            id: uid('cls'),
            nama,
            fase: FASE_LIST.includes(faseRaw) ? faseRaw : 'E',
            waliKelas: (r.wali_kelas || r.wali || '').trim(),
          });
          count++;
        });
        return { ...prev, classes: nextClasses };
      });
      if (!count) return toast('Tidak ada kelas baru valid di file Excel.', 'warning');
      toast(`${count} kelas baru berhasil diimpor dari Excel.`, 'success');
    } catch {
      toast('Gagal membaca file Excel (.xlsx/.xls). Pastikan format file valid.', 'warning');
    }
  };

  const handleImportSarpras = async (file: File) => {
    try {
      const { data } = await parseExcelFile(file);
      const added: SarprasItem[] = [];
      data.forEach((r) => {
        const nama = (r.nama || r.nama_alat || '').trim();
        if (!nama) return;
        added.push({
          id: uid('sp'),
          nama,
          kategori: (r.kategori || 'Umum').trim(),
          jumlah: parseInt(r.jumlah, 10) || 0,
          baik: parseInt(r.baik, 10) || 0,
          rusak: parseInt(r.rusak, 10) || 0,
          ket: (r.keterangan || r.ket || '').trim(),
        });
      });
      if (!added.length) return toast('Tidak ada baris sarpras valid di file Excel.', 'warning');
      updateDb((prev) => ({ ...prev, sarpras: [...prev.sarpras, ...added] }));
      toast(`${added.length} alat sarpras berhasil diimpor dari Excel.`, 'success');
    } catch {
      toast('Gagal membaca file Excel (.xlsx/.xls). Pastikan format file valid.', 'warning');
    }
  };

  const handleGenerateGroups = (overrideMethod?: string, overrideCount?: number) => {
    if (!students.length) return toast('Belum ada siswa di kelas ini.', 'warning');
    const method = overrideMethod || grpMethod;
    const count = overrideCount || grpCount;
    const buckets = buildGroupBuckets(db, classId, method, count, activeMapel);
    if (!buckets.length) return toast('Tidak ada siswa yang sesuai dengan metode pembagian ini.', 'warning');
    const name = grpName.trim() || `Kelompok ${GROUP_METHODS[method]?.label || 'Baru'}`;
    const newSet = {
      id: uid('gs'),
      classId,
      tpId: tpId || '',
      name,
      method,
      createdAt: todayIso(),
      items: buckets,
    };
    updateDb((prev) => ({ ...prev, groups: [newSet, ...prev.groups] }));
    setGroupSetId(newSet.id);
    setGrpName('');
    toast(`Set kelompok "${name}" berhasil dibuat.`, 'success');
  };

  // --- SUBTAB: KELAS ---
  if (masterTab === 'kelas') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title="Data Kelas & Rombongan Belajar"
              description={`Menampilkan ${visibleClasses.length} dari ${db.classes.length} kelas sesuai guru aktif (${activeTeacher.nama}).`}
              actions={
                <ActionToolbar
                  extra={
                    <button
                      type="button"
                      onClick={() => setClassModal({ open: true, editing: null })}
                      className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Kelas</span>
                    </button>
                  }
                  onExport={() =>
                    downloadExcel(
                      'daftar_kelas.xlsx',
                      ['nama_kelas', 'fase', 'wali_kelas', 'jumlah_siswa'],
                      visibleClasses.map((c) => [c.nama, c.fase, c.waliKelas, studentsByClass(c.id).length]),
                      'Daftar Kelas',
                    )
                  }
                  onImport={handleImportKelas}
                  onPrint={() => printReports.kelas(db, activeTeacher, visibleClasses, activeMapel)}
                />
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Nama Kelas</th>
                  <th className="px-4 py-3 text-center">Fase</th>
                  <th className="px-4 py-3 text-left">Wali Kelas</th>
                  <th className="px-4 py-3 text-right">Siswa</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleClasses.length > 0 ? (
                  visibleClasses.map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{c.nama}</td>
                      <td className="px-4 py-3 text-center text-[var(--text-secondary)]">Fase {c.fase}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{c.waliKelas || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                        {studentsByClass(c.id).length}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openClassIn(c.id, 'master', 'siswa')}
                          className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                        >
                          Buka
                        </button>
                        <button
                          type="button"
                          onClick={() => setClassModal({ open: true, editing: c })}
                          className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm(
                              'Hapus Kelas',
                              `Menghapus kelas ${c.nama} akan menghapus seluruh siswa di dalamnya. Lanjutkan?`,
                              () => {
                                const sids = new Set(db.students.filter((s) => s.classId === c.id).map((s) => s.id));
                                updateDb((prev) => ({
                                  ...prev,
                                  classes: prev.classes.filter((x) => x.id !== c.id),
                                  students: prev.students.filter((x) => x.classId !== c.id),
                                  schedules: prev.schedules.filter((x) => x.classId !== c.id),
                                  groups: prev.groups.filter((x) => x.classId !== c.id),
                                  attendanceSessions: prev.attendanceSessions.filter((x) => x.classId !== c.id),
                                  grades: {
                                    keterampilan: prev.grades.keterampilan.filter((g) => !sids.has(g.studentId)),
                                    kebugaran: prev.grades.kebugaran.filter((g) => !sids.has(g.studentId)),
                                    pengetahuan: prev.grades.pengetahuan.filter((g) => !sids.has(g.studentId)),
                                    sikap: prev.grades.sikap.filter((g) => !sids.has(g.studentId)),
                                    remedial: prev.grades.remedial.filter((g) => !sids.has(g.studentId)),
                                  },
                                }));
                                toast('Kelas dan data terkait berhasil dihapus.', 'info');
                              },
                              'Hapus',
                            )
                          }
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState title="Belum ada kelas yang tercatat." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {classModal.open && (
          <ClassFormModal
            editing={classModal.editing}
            onClose={() => setClassModal({ open: false, editing: null })}
            onSave={(data) => {
              if (classModal.editing) {
                updateDb((prev) => ({
                  ...prev,
                  classes: prev.classes.map((c) => (c.id === classModal.editing!.id ? { ...c, ...data } : c)),
                }));
                toast('Data kelas diperbarui.', 'success');
              } else {
                const newId = uid('cls');
                updateDb((prev) => ({
                  ...prev,
                  classes: [...prev.classes, { id: newId, ...data }],
                }));
                setClassId(newId);
                toast('Kelas baru berhasil ditambahkan.', 'success');
              }
              setClassModal({ open: false, editing: null });
            }}
          />
        )}
      </div>
    );
  }

  // --- SUBTAB: KELOMPOK TUGAS ---
  if (masterTab === 'kelompok') {
    const countL = students.filter((s) => s.jk === 'L').length;
    const countP = students.filter((s) => s.jk === 'P').length;
    const assigned = new Set(activeGroupSet ? activeGroupSet.items.flatMap((it) => it.memberIds) : []);
    const unassigned = students.filter((s) => !assigned.has(s.id));

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card p-5 space-y-4">
          <SectionHeader
            title="Generator Kelompok Tugas"
            description={`Kelas ${className(classId)} · ${countL} Putra (L) · ${countP} Putri (P) · Total ${students.length} siswa`}
            actions={<ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Field label="Nama Set Kelompok">
              <input
                type="text"
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder="Mis. Kelompok Basket"
                className="field-input"
              />
            </Field>
            <Field label="Metode Pembagian">
              <select value={grpMethod} onChange={(e) => setGrpMethod(e.target.value)} className="field-input">
                {Object.entries(GROUP_METHODS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah Kelompok">
              <input
                type="number"
                min={1}
                max={12}
                value={grpCount}
                onChange={(e) => setGrpCount(Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 2)))}
                className="field-input font-mono tabular-nums"
              />
            </Field>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => handleGenerateGroups()}
                className="flex-1 h-[38px] btn-primary px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Generate</span>
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
            <span>{GROUP_METHODS[grpMethod]?.desc}</span>
            <button
              type="button"
              onClick={() => handleGenerateGroups('gender_sep', 2)}
              className="font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
            >
              Bagi cepat: Putra vs Putri
            </button>
          </div>
        </div>

        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih Set Kelompok"
                value={groupSetId}
                onChange={(e) => setGroupSetId(e.target.value)}
                className="field-inline px-3 py-1.5 font-semibold"
              >
                {classGroupSets.length > 0 ? (
                  classGroupSets.map((gs) => (
                    <option key={gs.id} value={gs.id}>
                      {gs.name} ({gs.items.length} klp)
                    </option>
                  ))
                ) : (
                  <option value="">Belum ada set kelompok</option>
                )}
              </select>
              {activeGroupSet && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateDb((prev) => ({
                        ...prev,
                        groups: prev.groups.map((g) =>
                          g.id === activeGroupSet.id
                            ? { ...g, items: [...g.items, { id: uid('grp'), name: `Kelompok ${g.items.length + 1}`, memberIds: [] }] }
                            : g,
                        ),
                      }))
                    }
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    + Kelompok
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm('Hapus Set Kelompok', `Hapus "${activeGroupSet.name}"?`, () => {
                        updateDb((prev) => ({ ...prev, groups: prev.groups.filter((g) => g.id !== activeGroupSet.id) }));
                        toast('Set kelompok dihapus.', 'info');
                      }, 'Hapus')
                    }
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline px-2 cursor-pointer"
                  >
                    Hapus Set
                  </button>
                </>
              )}
            </div>
            <ActionToolbar
              onExport={() => {
                if (!activeGroupSet) return toast('Belum ada set kelompok.', 'warning');
                const rows: unknown[][] = [];
                activeGroupSet.items.forEach((it) => {
                  it.memberIds.forEach((mid) => {
                    const st = db.students.find((s) => s.id === mid);
                    if (st) rows.push([it.name, st.nisn, st.nama, st.jk]);
                  });
                });
                downloadExcel(`kelompok_${activeGroupSet.name}.xlsx`, ['kelompok', 'nisn', 'nama', 'jk'], rows, 'Kelompok');
              }}
              onPrint={() => {
                if (!activeGroupSet) return toast('Belum ada set kelompok untuk dicetak.', 'warning');
                printReports.kelompok(db, activeTeacher, activeGroupSet.id, activeMapel);
              }}
            />
          </div>

          {activeGroupSet ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeGroupSet.items.map((it) => {
                const gs = groupGenderStats(db.students, it.memberIds);
                return (
                  <div key={it.id} className="surface-subtle p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        aria-label="Nama kelompok"
                        value={it.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDb((prev) => ({
                            ...prev,
                            groups: prev.groups.map((g) =>
                              g.id === activeGroupSet.id
                                ? { ...g, items: g.items.map((x) => (x.id === it.id ? { ...x, name: val } : x)) }
                                : g,
                            ),
                          }));
                        }}
                        className="font-bold text-sm text-[var(--text-primary)] bg-transparent border-b border-transparent focus:border-[var(--accent-ink)] outline-none flex-1 min-w-0 py-0.5"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateDb((prev) => ({
                            ...prev,
                            groups: prev.groups.map((g) =>
                              g.id === activeGroupSet.id ? { ...g, items: g.items.filter((x) => x.id !== it.id) } : g,
                            ),
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                        aria-label={`Hapus ${it.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {gs.kind} · {gs.l}L / {gs.p}P
                    </div>
                    <div className="divide-y divide-[var(--border)]">
                      {it.memberIds.length > 0 ? (
                        it.memberIds.map((mid) => {
                          const st = db.students.find((s) => s.id === mid);
                          if (!st) return null;
                          return (
                            <div key={mid} className="py-2 flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[var(--text-primary)] truncate">
                                {st.nama}{' '}
                                <span className={st.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}>
                                  ({st.jk})
                                </span>
                              </span>
                              <select
                                aria-label={`Pindahkan ${st.nama}`}
                                value={it.id}
                                onChange={(e) => {
                                  const toId = e.target.value;
                                  updateDb((prev) => ({
                                    ...prev,
                                    groups: prev.groups.map((g) => {
                                      if (g.id !== activeGroupSet.id) return g;
                                      return {
                                        ...g,
                                        items: g.items.map((grp) => {
                                          if (grp.id === it.id && toId !== it.id) {
                                            return { ...grp, memberIds: grp.memberIds.filter((m) => m !== mid) };
                                          }
                                          if (grp.id === toId && !grp.memberIds.includes(mid)) {
                                            return { ...grp, memberIds: [...grp.memberIds, mid] };
                                          }
                                          return grp;
                                        }),
                                      };
                                    }),
                                  }));
                                }}
                                className="field-inline px-2 py-0.5 text-[11px] max-w-[125px]"
                              >
                                {activeGroupSet.items.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name}
                                  </option>
                                ))}
                                <option value="__remove__">Keluarkan</option>
                              </select>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-3 text-xs text-[var(--text-muted)] italic">Belum ada anggota.</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Belum ada set kelompok untuk kelas ini. Gunakan generator di atas untuk membuat kelompok." />
          )}

          {activeGroupSet && unassigned.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                Belum masuk kelompok ({unassigned.length}):
              </span>
              {unassigned.map((st) => (
                <div key={st.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)]">
                  <span>{st.nama} ({st.jk})</span>
                  <select
                    aria-label={`Masukkan ${st.nama} ke kelompok`}
                    defaultValue=""
                    onChange={(e) => {
                      const toId = e.target.value;
                      if (!toId) return;
                      updateDb((prev) => ({
                        ...prev,
                        groups: prev.groups.map((g) =>
                          g.id === activeGroupSet.id
                            ? {
                                ...g,
                                items: g.items.map((grp) =>
                                  grp.id === toId ? { ...grp, memberIds: [...grp.memberIds, st.id] } : grp,
                                ),
                              }
                            : g,
                        ),
                      }));
                    }}
                    className="bg-transparent font-semibold text-[var(--accent-ink)] outline-none cursor-pointer"
                  >
                    <option value="">+ Pilih</option>
                    {activeGroupSet.items.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- SUBTAB: SARPRAS ---
  if (masterTab === 'sarpras') {
    const total = db.sarpras.reduce((a, b) => a + b.jumlah, 0);
    const baik = db.sarpras.reduce((a, b) => a + b.baik, 0);
    const rusak = db.sarpras.reduce((a, b) => a + b.rusak, 0);

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title="Inventaris Sarana & Prasarana"
              description={`Total ${total} unit · ${baik} baik · ${rusak} rusak`}
              actions={
                <ActionToolbar
                  extra={
                    <button
                      type="button"
                      onClick={() => setSarprasModal({ open: true, editing: null })}
                      className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Alat</span>
                    </button>
                  }
                  onExport={() =>
                    downloadExcel(
                      'inventaris_sarpras.xlsx',
                      ['nama', 'kategori', 'jumlah', 'baik', 'rusak', 'keterangan'],
                      db.sarpras.map((s) => [s.nama, s.kategori, s.jumlah, s.baik, s.rusak, s.ket]),
                      'Sarpras',
                    )
                  }
                  onImport={handleImportSarpras}
                  onPrint={() => printReports.sarpras(db, activeTeacher, activeMapel)}
                />
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Nama Alat</th>
                  <th className="px-4 py-3 text-left">Kategori</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3 text-right">Baik</th>
                  <th className="px-4 py-3 text-right">Rusak</th>
                  <th className="px-4 py-3 text-left">Keterangan</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {db.sarpras.map((sp) => (
                  <tr key={sp.id}>
                    <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{sp.nama}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{sp.kategori}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">{sp.jumlah}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">{sp.baik}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">{sp.rusak}</td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{sp.ket || '-'}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setSarprasModal({ open: true, editing: sp })}
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm('Hapus Alat', `Hapus ${sp.nama} dari inventaris?`, () => {
                            updateDb((prev) => ({ ...prev, sarpras: prev.sarpras.filter((x) => x.id !== sp.id) }));
                            toast('Alat dihapus.', 'info');
                          }, 'Hapus')
                        }
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {sarprasModal.open && (
          <SarprasFormModal
            editing={sarprasModal.editing}
            onClose={() => setSarprasModal({ open: false, editing: null })}
            onSave={(data) => {
              if (sarprasModal.editing) {
                updateDb((prev) => ({
                  ...prev,
                  sarpras: prev.sarpras.map((x) => (x.id === sarprasModal.editing!.id ? { ...x, ...data } : x)),
                }));
              } else {
                updateDb((prev) => ({ ...prev, sarpras: [...prev.sarpras, { id: uid('sp'), ...data }] }));
              }
              setSarprasModal({ open: false, editing: null });
              toast('Data sarpras disimpan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- SUBTAB: SISWA & IMT (DEFAULT) ---
  return (
    <div className="space-y-5">
      {tabs}
      <div className="surface-card overflow-hidden">
        <div className="p-5 border-b border-[var(--border)] space-y-4">
          <SectionHeader
            title={`Data Peserta Didik & IMT · Kelas ${className(classId)}`}
            description={`${students.length} siswa tercatat`}
            actions={
              <ActionToolbar
                extra={
                  <button
                    type="button"
                    onClick={() => {
                      if (!visibleClasses.length) return toast('Tambahkan kelas terlebih dahulu.', 'warning');
                      setStudentModal({ open: true, editing: null });
                    }}
                    className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Siswa</span>
                  </button>
                }
                onExport={() =>
                  downloadExcel(
                    `siswa_${className(classId)}.xlsx`,
                    ['nisn', 'nama', 'jk', 'tb', 'bb', 'imt', 'kategori_imt', 'medis'],
                    students.map((s) => {
                      const imt = calcIMT(s.tb, s.bb);
                      return [s.nisn, s.nama, s.jk, s.tb, s.bb, imt.val, imt.label, s.medis];
                    }),
                    'Siswa',
                  )
                }
                onImport={handleImportSiswa}
                onPrint={() => {
                  if (!classId) return toast('Pilih kelas terlebih dahulu.', 'warning');
                  printReports.siswa(db, activeTeacher, classId, activeMapel);
                }}
              />
            }
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau NISN..."
                aria-label="Cari siswa"
                className="field-inline w-full pl-8 pr-8 py-1.5"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-5 py-3 text-left">NISN</th>
                <th className="px-4 py-3 text-left">Nama Lengkap</th>
                <th className="px-4 py-3 text-center">L/P</th>
                <th className="px-4 py-3 text-right">TB / BB</th>
                <th className="px-4 py-3 text-left">IMT</th>
                <th className="px-4 py-3 text-left">Catatan Medis</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length > 0 ? (
                filteredStudents.map((s) => {
                  const imt = calcIMT(s.tb, s.bb);
                  const hasMed = s.medis && s.medis.trim() && s.medis.trim() !== '-';
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-mono tabular-nums text-[var(--text-muted)]">{s.nisn}</td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)] whitespace-nowrap">{s.nama}</td>
                      <td className={`px-4 py-3 text-center font-semibold ${s.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}`}>
                        {s.jk}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[var(--text-secondary)]">
                        {s.tb || '-'} cm / {s.bb || '-'} kg
                      </td>
                      <td className={`px-4 py-3 font-medium whitespace-nowrap ${imt.tone}`}>
                        <span className="font-mono tabular-nums font-semibold">{imt.val}</span> · {imt.label}
                      </td>
                      <td className="px-4 py-3">
                        {hasMed ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">{s.medis}</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">-</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setStudentModal({ open: true, editing: s })}
                          className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Hapus Siswa', `Hapus data ${s.nama} beserta seluruh nilai terkait?`, () => {
                              updateDb((prev) => ({
                                ...prev,
                                students: prev.students.filter((x) => x.id !== s.id),
                                groups: prev.groups.map((gs) => ({
                                  ...gs,
                                  items: gs.items.map((it) => ({
                                    ...it,
                                    memberIds: it.memberIds.filter((m) => m !== s.id),
                                  })),
                                })),
                                grades: {
                                  keterampilan: prev.grades.keterampilan.filter((g) => g.studentId !== s.id),
                                  kebugaran: prev.grades.kebugaran.filter((g) => g.studentId !== s.id),
                                  pengetahuan: prev.grades.pengetahuan.filter((g) => g.studentId !== s.id),
                                  sikap: prev.grades.sikap.filter((g) => g.studentId !== s.id),
                                  remedial: prev.grades.remedial.filter((g) => g.studentId !== s.id),
                                },
                              }));
                              toast(`Siswa ${s.nama} dihapus.`, 'info');
                            }, 'Hapus')
                          }
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <EmptyState title={search ? 'Tidak ada siswa yang cocok dengan pencarian.' : 'Belum ada siswa di kelas ini.'} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {studentModal.open && (
        <StudentFormModal
          classes={visibleClasses}
          defaultClassId={classId}
          editing={studentModal.editing}
          onClose={() => setStudentModal({ open: false, editing: null })}
          onSave={(data) => {
            if (studentModal.editing) {
              updateDb((prev) => ({
                ...prev,
                students: prev.students.map((s) => (s.id === studentModal.editing!.id ? { ...s, ...data } : s)),
              }));
              toast('Data siswa diperbarui.', 'success');
            } else {
              updateDb((prev) => ({
                ...prev,
                students: [...prev.students, { id: uid('st'), ...data }],
              }));
              toast(`Siswa ${data.nama} ditambahkan.`, 'success');
            }
            setStudentModal({ open: false, editing: null });
          }}
        />
      )}
    </div>
  );
}

function StudentFormModal({
  classes,
  defaultClassId,
  editing,
  onClose,
  onSave,
}: {
  classes: ClassRoom[];
  defaultClassId: string;
  editing: Student | null;
  onClose: () => void;
  onSave: (data: Omit<Student, 'id'>) => void;
}) {
  const [cId, setCId] = useState(editing?.classId || defaultClassId);
  const [nisn, setNisn] = useState(editing?.nisn || '');
  const [nama, setNama] = useState(editing?.nama || '');
  const [jk, setJk] = useState<Gender>(editing?.jk || 'L');
  const [tb, setTb] = useState(editing?.tb === '' || editing?.tb === undefined ? '' : String(editing.tb));
  const [bb, setBb] = useState(editing?.bb === '' || editing?.bb === undefined ? '' : String(editing.bb));
  const [medis, setMedis] = useState(editing?.medis || '-');

  return (
    <ModalFrame title={editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!nama.trim()) return;
          const tbN = parseDec(tb);
          const bbN = parseDec(bb);
          onSave({
            classId: cId,
            nisn: nisn.trim() || '-',
            nama: nama.trim(),
            jk,
            tb: Number.isFinite(tbN) ? tbN : '',
            bb: Number.isFinite(bbN) ? bbN : '',
            medis: medis.trim() || '-',
          });
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Kelas">
            <select value={cId} onChange={(e) => setCId(e.target.value)} className="field-input">
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="NISN">
            <input type="text" value={nisn} onChange={(e) => setNisn(e.target.value)} placeholder="0084512005" className="field-input font-mono" />
          </Field>
          <Field label="Nama Lengkap" className="sm:col-span-2">
            <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama lengkap siswa" className="field-input" autoFocus />
          </Field>
          <Field label="Jenis Kelamin">
            <select value={jk} onChange={(e) => setJk(e.target.value as Gender)} className="field-input">
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="TB (cm)">
              <input type="number" step="0.1" value={tb} onChange={(e) => setTb(e.target.value)} className="field-input font-mono" />
            </Field>
            <Field label="BB (kg)">
              <input type="number" step="0.1" value={bb} onChange={(e) => setBb(e.target.value)} className="field-input font-mono" />
            </Field>
          </div>
          <Field label="Catatan Medis" className="sm:col-span-2">
            <input type="text" value={medis} onChange={(e) => setMedis(e.target.value)} placeholder="Mis. Asma ringan, atau -" className="field-input" />
          </Field>
        </div>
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

function ClassFormModal({
  editing,
  onClose,
  onSave,
}: {
  editing: ClassRoom | null;
  onClose: () => void;
  onSave: (data: Omit<ClassRoom, 'id'>) => void;
}) {
  const [nama, setNama] = useState(editing?.nama || '');
  const [fase, setFase] = useState(editing?.fase || 'E');
  const [waliKelas, setWaliKelas] = useState(editing?.waliKelas || '');
  return (
    <ModalFrame title={editing ? 'Edit Kelas' : 'Tambah Kelas Baru'} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!nama.trim()) return;
          onSave({ nama: nama.trim(), fase, waliKelas: waliKelas.trim() });
        }}
        className="space-y-4"
      >
        <Field label="Nama Kelas">
          <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Mis. X TKJ 1" className="field-input" autoFocus />
        </Field>
        <Field label="Fase Kurikulum Merdeka">
          <select value={fase} onChange={(e) => setFase(e.target.value)} className="field-input">
            {FASE_LIST.map((f) => (
              <option key={f} value={f}>
                Fase {f}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Wali Kelas">
          <input type="text" value={waliKelas} onChange={(e) => setWaliKelas(e.target.value)} placeholder="Nama wali kelas" className="field-input" />
        </Field>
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

function SarprasFormModal({
  editing,
  onClose,
  onSave,
}: {
  editing: SarprasItem | null;
  onClose: () => void;
  onSave: (data: Omit<SarprasItem, 'id'>) => void;
}) {
  const [nama, setNama] = useState(editing?.nama || '');
  const [kategori, setKategori] = useState(editing?.kategori || 'Bola Besar');
  const [jumlah, setJumlah] = useState(String(editing?.jumlah ?? 1));
  const [baik, setBaik] = useState(String(editing?.baik ?? 1));
  const [rusak, setRusak] = useState(String(editing?.rusak ?? 0));
  const [ket, setKet] = useState(editing?.ket || '');
  return (
    <ModalFrame title={editing ? 'Edit Sarpras' : 'Tambah Alat / Sarpras'} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!nama.trim()) return;
          onSave({
            nama: nama.trim(),
            kategori: kategori.trim() || 'Umum',
            jumlah: Math.max(0, parseInt(jumlah, 10) || 0),
            baik: Math.max(0, parseInt(baik, 10) || 0),
            rusak: Math.max(0, parseInt(rusak, 10) || 0),
            ket: ket.trim(),
          });
        }}
        className="space-y-4"
      >
        <Field label="Nama Alat">
          <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} className="field-input" autoFocus />
        </Field>
        <Field label="Kategori">
          <input type="text" value={kategori} onChange={(e) => setKategori(e.target.value)} className="field-input" />
        </Field>
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Jumlah">
            <input type="number" min={0} value={jumlah} onChange={(e) => setJumlah(e.target.value)} className="field-input font-mono" />
          </Field>
          <Field label="Baik">
            <input type="number" min={0} value={baik} onChange={(e) => setBaik(e.target.value)} className="field-input font-mono" />
          </Field>
          <Field label="Rusak">
            <input type="number" min={0} value={rusak} onChange={(e) => setRusak(e.target.value)} className="field-input font-mono" />
          </Field>
        </div>
        <Field label="Keterangan">
          <input type="text" value={ket} onChange={(e) => setKet(e.target.value)} className="field-input" />
        </Field>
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
