import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Copy,
  Layers,
  ListChecks,
  Plus,
  Printer,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FASE_LIST } from '../../lib/constants';
import {
  buildOfflineDocTemplate,
  clamp,
  getAllMapel,
  kktpVal,
  parseCSV,
  parseDec,
  todayIso,
  uid,
} from '../../lib/calculations';
import { copyToClipboard, downloadCSV } from '../../lib/storage';
import { printReports } from '../../lib/printEngine';
import type { AiDocType, AiDocument, CustomMaterial, CustomPoint, ProfilDimension, TpItem } from '../../types';
import { ActionToolbar, ClassSelect, EmptyState, Field, SectionHeader, SubTabs } from '../ui/Primitives';
import { ModalFrame } from '../Shell';

export function PerangkatView() {
  const {
    db,
    updateDb,
    perangkatTab,
    setPerangkatTab,
    visibleClasses,
    classId,
    setClassId,
    studentsByClass,
    className,
    activeTeacher,
    activeMapel,
    effectiveMapel,
    toast,
    askConfirm,
  } = useApp();

  const mapelList = useMemo(() => getAllMapel(db), [db]);
  const [mapelFilter, setMapelFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Modals
  const [tpModal, setTpModal] = useState<{ open: boolean; editing: TpItem | null }>({ open: false, editing: null });
  const [mapelModal, setMapelModal] = useState<{ open: boolean; oldName: string | null }>({ open: false, oldName: null });
  const [profilModal, setProfilModal] = useState<{ open: boolean; editing: ProfilDimension | null }>({ open: false, editing: null });
  const [materiModal, setMateriModal] = useState<{ open: boolean; editing: CustomMaterial | null }>({ open: false, editing: null });
  const [pointModal, setPointModal] = useState<{ open: boolean; editing: CustomPoint | null }>({ open: false, editing: null });
  const [activePointId, setActivePointId] = useState<string>(db.customPoints[0]?.id || '');

  // AI Generator state
  const [aiMapel, setAiMapel] = useState(effectiveMapel);
  const [aiType, setAiType] = useState<AiDocType>('modul');
  const [aiFase, setAiFase] = useState('F');
  const [aiElemen, setAiElemen] = useState('Terampil Bergerak');
  const [aiTopik, setAiTopik] = useState('Bola Voli');
  const [aiJp, setAiJp] = useState('2 x 45 Menit (1 Pertemuan)');
  const [aiNotes, setAiNotes] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPreview, setAiPreview] = useState<AiDocument | null>(null);
  const [aiSaved, setAiSaved] = useState(false);
  const [viewDoc, setViewDoc] = useState<AiDocument | null>(null);

  const tabs = (
    <SubTabs
      active={perangkatTab}
      onChange={(id) => setPerangkatTab(id as any)}
      options={[
        { id: 'tp', label: 'CP, TP, ATP & KKTP', icon: BookOpen },
        { id: 'mapel', label: 'Mata Pelajaran', icon: BookMarked },
        { id: 'profil', label: 'Profil Lulusan', icon: Compass },
        { id: 'materi', label: 'Materi', icon: Layers },
        { id: 'poin', label: 'Poin Kustom', icon: ListChecks },
        { id: 'ai', label: 'Generator Dokumen', icon: Sparkles },
      ]}
    />
  );

  const filteredTps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tps.filter(
      (tp) =>
        (mapelFilter === 'ALL' || (tp.mapel || 'Penjas') === mapelFilter) &&
        (!q || `${tp.kode} ${tp.mapel} ${tp.fase} ${tp.elemen} ${tp.cp || ''} ${tp.tp} ${tp.atp || ''}`.toLowerCase().includes(q)),
    );
  }, [db.tps, mapelFilter, search]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.customMaterials.filter(
      (m) =>
        (mapelFilter === 'ALL' || (m.mapel || 'Penjas') === mapelFilter) &&
        (!q || `${m.judul} ${m.desc} ${m.mapel} ${m.tpKode}`.toLowerCase().includes(q)),
    );
  }, [db.customMaterials, mapelFilter, search]);

  const handleGenerateDoc = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    const params = {
      type: aiType,
      mapel: aiMapel || effectiveMapel,
      fase: aiFase,
      elemen: aiElemen.trim() || 'Terampil Bergerak',
      topik: aiTopik.trim() || 'Bola Voli',
      jp: aiJp.trim() || '2 x 45 Menit',
      notes: aiNotes.trim(),
      schoolName: db.school.nama,
      teacherName: activeTeacher.nama,
      kktp: kktpVal(db),
    };

    let fallbackNotice = 'Dokumen disusun dengan Template Kurikulum Merdeka.';
    try {
      const resp = await fetch('/api/generate-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.content) {
        setAiPreview({
          id: uid('doc'),
          title: data.title || `${aiType.toUpperCase()} ${params.mapel} — ${params.topik}`,
          fase: params.fase,
          elemen: params.elemen,
          topik: params.topik,
          type: aiType,
          source: data.source || 'AI Assistant',
          createdAt: todayIso(),
          content: data.content,
        });
        setAiSaved(false);
        toast(`Dokumen disusun (${data.source || 'Server'}).`, 'success');
        setAiBusy(false);
        return;
      }
      if (resp.status !== 503 && data?.error) {
        fallbackNotice = `Layanan AI gagal (${data.error}). Menampilkan Template Kurikulum Merdeka.`;
      }
    } catch {
      fallbackNotice = 'Server AI tidak terjangkau. Menampilkan Template Kurikulum Merdeka.';
    }

    const fallback = buildOfflineDocTemplate(params);
    setAiPreview({
      id: uid('doc'),
      title: fallback.title,
      fase: params.fase,
      elemen: params.elemen,
      topik: params.topik,
      type: aiType,
      source: 'Template Kurikulum Merdeka',
      createdAt: todayIso(),
      content: fallback.content,
    });
    setAiSaved(false);
    setAiBusy(false);
    toast(fallbackNotice, fallbackNotice.startsWith('Dokumen') ? 'success' : 'warning');
  };

  // --- MAPEL ---
  if (perangkatTab === 'mapel') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Daftar Mata Pelajaran (${mapelList.length})`}
              description="Perubahan nama mapel otomatis menyinkronkan CP/TP/ATP, Materi, Poin Kustom, dan Data Guru."
              actions={
                <button
                  type="button"
                  onClick={() => setMapelModal({ open: true, oldName: null })}
                  className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Mapel</span>
                </button>
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-center w-14">No</th>
                  <th className="px-4 py-3 text-left">Nama Mata Pelajaran</th>
                  <th className="px-4 py-3 text-right">TP</th>
                  <th className="px-4 py-3 text-right">Materi</th>
                  <th className="px-4 py-3 text-right">Poin Kustom</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {mapelList.map((m, i) => (
                  <tr key={m}>
                    <td className="px-5 py-3 text-center font-mono text-[var(--text-muted)]">{i + 1}</td>
                    <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{m}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {db.tps.filter((x) => (x.mapel || 'Penjas') === m).length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {db.customMaterials.filter((x) => (x.mapel || 'Penjas') === m).length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {db.customPoints.filter((x) => (x.mapel || 'Penjas') === m).length}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setMapelModal({ open: true, oldName: m })}
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={mapelList.length <= 1}
                        onClick={() =>
                          askConfirm('Hapus Mapel', `Hapus "${m}" dari daftar mata pelajaran?`, () => {
                            updateDb((prev) => ({
                              ...prev,
                              subjects: getAllMapel(prev).filter((x) => x !== m),
                            }));
                            toast('Mapel dihapus.', 'info');
                          }, 'Hapus')
                        }
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-40 cursor-pointer"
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
        {mapelModal.open && (
          <MapelFormModal
            oldName={mapelModal.oldName}
            onClose={() => setMapelModal({ open: false, oldName: null })}
            onSave={(newName) => {
              if (!mapelModal.oldName) {
                if (mapelList.some((x) => x.toLowerCase() === newName.toLowerCase())) {
                  return toast('Mata pelajaran sudah ada.', 'warning');
                }
                updateDb((prev) => ({ ...prev, subjects: [...getAllMapel(prev), newName] }));
                toast(`Mapel "${newName}" ditambahkan.`, 'success');
              } else {
                const old = mapelModal.oldName;
                updateDb((prev) => ({
                  ...prev,
                  subjects: getAllMapel(prev).map((x) => (x === old ? newName : x)),
                  tps: prev.tps.map((x) => (x.mapel === old ? { ...x, mapel: newName } : x)),
                  customMaterials: prev.customMaterials.map((x) => (x.mapel === old ? { ...x, mapel: newName } : x)),
                  customPoints: prev.customPoints.map((x) => (x.mapel === old ? { ...x, mapel: newName } : x)),
                  teachers: prev.teachers.map((x) => (x.mapel === old ? { ...x, mapel: newName } : x)),
                }));
                toast('Nama mata pelajaran diperbarui.', 'success');
              }
              setMapelModal({ open: false, oldName: null });
            }}
          />
        )}
      </div>
    );
  }

  // --- PROFIL LULUSAN ---
  if (perangkatTab === 'profil') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card p-5 space-y-5">
          <SectionHeader
            title="Dimensi Profil Lulusan (Deep Learning)"
            description="Terhubung langsung ke pilihan pada CP/TP/ATP dan penilaian sikap."
            actions={
              <button
                type="button"
                onClick={() => setProfilModal({ open: true, editing: null })}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Dimensi</span>
              </button>
            }
          />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {db.profilDimensions.map((d, idx) => (
              <div key={d.id} className="surface-subtle p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    <span className="font-mono text-xs text-[var(--text-muted)] mr-1.5">{String(idx + 1).padStart(2, '0')}.</span>
                    {d.nama}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{d.deskripsi || '-'}</p>
                </div>
                <div className="flex items-center justify-end gap-3 pt-2.5 border-t border-[var(--border)] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setProfilModal({ open: true, editing: d })}
                    className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm('Hapus Dimensi', `Hapus "${d.nama}"?`, () => {
                        updateDb((prev) => ({
                          ...prev,
                          profilDimensions: prev.profilDimensions.filter((x) => x.id !== d.id),
                        }));
                      }, 'Hapus')
                    }
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        {profilModal.open && (
          <ProfilFormModal
            editing={profilModal.editing}
            onClose={() => setProfilModal({ open: false, editing: null })}
            onSave={(data) => {
              if (profilModal.editing) {
                updateDb((prev) => ({
                  ...prev,
                  profilDimensions: prev.profilDimensions.map((x) => (x.id === profilModal.editing!.id ? { ...x, ...data } : x)),
                }));
              } else {
                updateDb((prev) => ({ ...prev, profilDimensions: [...prev.profilDimensions, { id: uid('dim'), ...data }] }));
              }
              setProfilModal({ open: false, editing: null });
              toast('Dimensi profil disimpan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- MATERI ---
  if (perangkatTab === 'materi') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)] space-y-4">
            <SectionHeader
              title="Materi Pelajaran Kustom"
              description="Kelola daftar materi lintas mata pelajaran dan tautkan dengan kode TP."
              actions={
                <button
                  type="button"
                  onClick={() => setMateriModal({ open: true, editing: null })}
                  className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Materi</span>
                </button>
              }
            />
            <div className="flex flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari judul materi atau kode TP..."
                  className="field-inline w-full pl-8 pr-3 py-1.5"
                />
              </div>
              <select
                aria-label="Filter Mapel"
                value={mapelFilter}
                onChange={(e) => setMapelFilter(e.target.value)}
                className="field-inline px-3 py-1.5 font-semibold"
              >
                <option value="ALL">Semua Mapel</option>
                {mapelList.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Mapel</th>
                  <th className="px-4 py-3 text-center">Fase</th>
                  <th className="px-4 py-3 text-left">Judul Materi</th>
                  <th className="px-4 py-3 text-center">Kode TP</th>
                  <th className="px-4 py-3 text-left">Pokok Bahasan</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredMaterials.length > 0 ? (
                  filteredMaterials.map((m) => (
                    <tr key={m.id}>
                      <td className="px-5 py-3 font-medium">{m.mapel}</td>
                      <td className="px-4 py-3 text-center font-mono">{m.fase}</td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{m.judul}</td>
                      <td className="px-4 py-3 text-center font-mono text-[var(--accent-ink)]">{m.tpKode || '-'}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{m.desc || '-'}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setMateriModal({ open: true, editing: m })}
                          className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Hapus Materi', `Hapus "${m.judul}"?`, () => {
                              updateDb((prev) => ({
                                ...prev,
                                customMaterials: prev.customMaterials.filter((x) => x.id !== m.id),
                              }));
                            }, 'Hapus')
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
                    <td colSpan={6}>
                      <EmptyState title="Belum ada materi kustom. Klik 'Tambah Materi' untuk menambahkan." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {materiModal.open && (
          <MateriFormModal
            mapelList={mapelList}
            defaultMapel={effectiveMapel}
            editing={materiModal.editing}
            onClose={() => setMateriModal({ open: false, editing: null })}
            onSave={(data) => {
              if (materiModal.editing) {
                updateDb((prev) => ({
                  ...prev,
                  customMaterials: prev.customMaterials.map((x) => (x.id === materiModal.editing!.id ? { ...x, ...data } : x)),
                }));
              } else {
                updateDb((prev) => ({ ...prev, customMaterials: [...prev.customMaterials, { id: uid('mat'), ...data }] }));
              }
              setMateriModal({ open: false, editing: null });
              toast('Materi disimpan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- POIN KUSTOM ---
  if (perangkatTab === 'poin') {
    const activePoint = db.customPoints.find((p) => p.id === activePointId) || db.customPoints[0] || null;
    const students = studentsByClass(classId);

    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card p-5 space-y-4">
          <SectionHeader
            title="Poin Penilaian Kustom"
            description="Aspek tambahan (mis. Proyek, Keaktifan, Portofolio) otomatis masuk perhitungan leger rapor."
            actions={
              <button
                type="button"
                onClick={() => setPointModal({ open: true, editing: null })}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Poin</span>
              </button>
            }
          />
          {db.customPoints.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {db.customPoints.map((p) => {
                const selected = activePoint?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${
                      selected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-ink)] text-[var(--accent-ink)] font-semibold'
                        : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-primary)]'
                    }`}
                  >
                    <button type="button" onClick={() => setActivePointId(p.id)} className="cursor-pointer">
                      {p.nama} ({p.mapel} · {p.bobot}%)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm('Hapus Poin', `Hapus "${p.nama}" beserta seluruh nilainya?`, () => {
                          updateDb((prev) => ({
                            ...prev,
                            customPoints: prev.customPoints.filter((x) => x.id !== p.id),
                            customPointScores: prev.customPointScores.filter((x) => x.pointId !== p.id),
                          }));
                        }, 'Hapus')
                      }
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      aria-label={`Hapus ${p.nama}`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Belum ada poin penilaian kustom." />
          )}
        </div>

        {activePoint && (
          <div className="surface-card overflow-hidden">
            <div className="p-5 border-b border-[var(--border)]">
              <SectionHeader
                title={`Input Nilai: ${activePoint.nama} · Kelas ${className(classId)}`}
                description={`Bobot ${activePoint.bobot}% · Mapel ${activePoint.mapel}`}
                actions={<ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="px-5 py-3 text-left">Siswa</th>
                    <th className="px-4 py-3 text-center w-32">Nilai (0–100)</th>
                    <th className="px-5 py-3 text-left">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => {
                    const rec = db.customPointScores.find((x) => x.studentId === s.id && x.pointId === activePoint.id);
                    return (
                      <tr key={s.id}>
                        <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)]">{s.nama}</td>
                        <td className="px-4 py-2 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Nilai ${activePoint.nama} untuk ${s.nama}`}
                            value={rec?.score ?? ''}
                            onChange={(e) => {
                              const n = parseDec(e.target.value);
                              const val: number | '' = Number.isFinite(n) ? clamp(n, 0, 100) : '';
                              updateDb((prev) => {
                                const idx = prev.customPointScores.findIndex(
                                  (x) => x.studentId === s.id && x.pointId === activePoint.id,
                                );
                                if (idx >= 0) {
                                  const next = [...prev.customPointScores];
                                  next[idx] = { ...next[idx], score: val };
                                  return { ...prev, customPointScores: next };
                                }
                                return {
                                  ...prev,
                                  customPointScores: [
                                    ...prev.customPointScores,
                                    { id: uid('cps'), studentId: s.id, classId, pointId: activePoint.id, score: val, note: '' },
                                  ],
                                };
                              });
                            }}
                            placeholder="-"
                            className="field-inline w-20 px-2 py-1 text-center font-mono font-semibold"
                          />
                        </td>
                        <td className="px-5 py-2">
                          <input
                            type="text"
                            aria-label={`Catatan ${activePoint.nama} untuk ${s.nama}`}
                            value={rec?.note || ''}
                            onChange={(e) => {
                              const note = e.target.value;
                              updateDb((prev) => {
                                const idx = prev.customPointScores.findIndex(
                                  (x) => x.studentId === s.id && x.pointId === activePoint.id,
                                );
                                if (idx >= 0) {
                                  const next = [...prev.customPointScores];
                                  next[idx] = { ...next[idx], note };
                                  return { ...prev, customPointScores: next };
                                }
                                return {
                                  ...prev,
                                  customPointScores: [
                                    ...prev.customPointScores,
                                    { id: uid('cps'), studentId: s.id, classId, pointId: activePoint.id, score: '', note },
                                  ],
                                };
                              });
                            }}
                            placeholder="Catatan..."
                            className="field-inline w-full min-w-[160px] px-2.5 py-1"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {pointModal.open && (
          <CustomPointFormModal
            mapelList={mapelList}
            defaultMapel={effectiveMapel}
            onClose={() => setPointModal({ open: false, editing: null })}
            onSave={(data) => {
              const nid = uid('pt');
              updateDb((prev) => ({ ...prev, customPoints: [...prev.customPoints, { id: nid, ...data }] }));
              setActivePointId(nid);
              setPointModal({ open: false, editing: null });
              toast('Poin penilaian kustom ditambahkan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- GENERATOR DOKUMEN ---
  if (perangkatTab === 'ai') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card p-5 space-y-4">
          <SectionHeader
            title="Generator Perangkat Ajar Kurikulum Merdeka"
            description="Menyusun Modul Ajar, CP, TP, ATP, Analisis TP, dan KKTP sesuai BKPDM No. 020 Tahun 2026."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <Field label="Mata Pelajaran">
              <select value={aiMapel} onChange={(e) => setAiMapel(e.target.value)} className="field-input">
                {mapelList.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Jenis Dokumen">
              <select value={aiType} onChange={(e) => setAiType(e.target.value as AiDocType)} className="field-input">
                <option value="modul">Modul Ajar Lengkap</option>
                <option value="cp">Capaian Pembelajaran (CP)</option>
                <option value="tp">Tujuan Pembelajaran (TP)</option>
                <option value="atp">Alur Tujuan Pembelajaran (ATP)</option>
                <option value="analisis">Analisis TP & Diferensiasi</option>
                <option value="kktp">Rubrik & KKTP Detail</option>
              </select>
            </Field>
            <Field label="Fase">
              <select value={aiFase} onChange={(e) => setAiFase(e.target.value)} className="field-input">
                {FASE_LIST.map((f) => (
                  <option key={f} value={f}>
                    Fase {f}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Elemen">
              <input type="text" value={aiElemen} onChange={(e) => setAiElemen(e.target.value)} className="field-input" />
            </Field>
            <Field label="Materi / Topik">
              <input type="text" value={aiTopik} onChange={(e) => setAiTopik(e.target.value)} className="field-input" />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field label="Alokasi Waktu / JP">
              <input type="text" value={aiJp} onChange={(e) => setAiJp(e.target.value)} className="field-input" />
            </Field>
            <Field label="Catatan Khusus" hint="(opsional)" className="sm:col-span-2">
              <input
                type="text"
                value={aiNotes}
                onChange={(e) => setAiNotes(e.target.value)}
                placeholder="Mis. Sertakan permainan modifikasi & diferensiasi siswa pemula"
                className="field-input"
              />
            </Field>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={aiBusy}
              onClick={handleGenerateDoc}
              className="btn-primary h-10 px-5 rounded-lg text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{aiBusy ? 'Menyusun perangkat...' : 'Susun Dokumen'}</span>
            </button>
          </div>
        </div>

        {aiPreview && (
          <div className="surface-card p-5 space-y-4">
            <SectionHeader
              title={aiPreview.title}
              description={`Fase ${aiPreview.fase} · ${aiPreview.elemen} · ${aiPreview.source}`}
              actions={
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(aiPreview.content);
                      toast(ok ? 'Teks disalin.' : 'Gagal menyalin teks.', ok ? 'success' : 'warning');
                    }}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printReports.aiDoc(db, activeTeacher, aiPreview, activeMapel)}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateDb((prev) => ({
                        ...prev,
                        tps: [
                          ...prev.tps,
                          {
                            id: uid('tp'),
                            kode: `TP.${aiPreview.fase}.${prev.tps.length + 1}`,
                            mapel: aiMapel || effectiveMapel,
                            fase: aiPreview.fase,
                            elemen: aiPreview.elemen,
                            cp: aiPreview.type === 'cp' ? aiPreview.content : '',
                            tp: `Peserta didik mampu memahami dan mempraktikkan ${aiPreview.topik} secara efektif, aman, dan sportif.`,
                            atp: aiPreview.type === 'atp' ? aiPreview.content : '',
                            kktp: kktpVal(prev),
                            profilIds: [],
                          },
                        ],
                      }));
                      toast('Ditambahkan ke daftar CP/TP/ATP.', 'success');
                    }}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    + Jadikan TP
                  </button>
                  <button
                    type="button"
                    disabled={aiSaved}
                    onClick={() => {
                      updateDb((prev) => ({ ...prev, aiDocs: [aiPreview, ...prev.aiDocs] }));
                      setAiSaved(true);
                      toast('Dokumen disimpan ke arsip.', 'success');
                    }}
                    className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {aiSaved ? 'Tersimpan' : 'Simpan ke Arsip'}
                  </button>
                </>
              }
            />
            <pre className="surface-subtle p-4 whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] leading-relaxed max-h-96 overflow-y-auto">
              {aiPreview.content}
            </pre>
          </div>
        )}

        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Arsip Dokumen ({db.aiDocs.length})</h3>
          </div>
          {db.aiDocs.length > 0 ? (
            <div className="divide-y divide-[var(--border)]">
              {db.aiDocs.map((doc) => (
                <div key={doc.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{doc.title}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      Fase {doc.fase} · {doc.createdAt} · {doc.source}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewDoc(doc)}
                      className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Lihat
                    </button>
                    <button
                      type="button"
                      onClick={() => printReports.aiDoc(db, activeTeacher, doc, activeMapel)}
                      className="text-[var(--text-secondary)] hover:underline cursor-pointer"
                    >
                      Cetak
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm('Hapus Dokumen', `Hapus "${doc.title}" dari arsip?`, () => {
                          updateDb((prev) => ({ ...prev, aiDocs: prev.aiDocs.filter((x) => x.id !== doc.id) }));
                        }, 'Hapus')
                      }
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Belum ada dokumen tersimpan di arsip." />
          )}
        </div>

        {viewDoc && (
          <ModalFrame title={viewDoc.title} onClose={() => setViewDoc(null)} maxWidth="max-w-2xl">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>
                  Fase {viewDoc.fase} · {viewDoc.createdAt} · {viewDoc.source}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(viewDoc.content);
                      toast(ok ? 'Teks disalin.' : 'Gagal menyalin.', ok ? 'success' : 'warning');
                    }}
                    className="btn-secondary px-3 py-1 rounded-lg font-semibold cursor-pointer"
                  >
                    Salin
                  </button>
                  <button
                    type="button"
                    onClick={() => printReports.aiDoc(db, activeTeacher, viewDoc, activeMapel)}
                    className="btn-primary px-3 py-1 rounded-lg font-semibold cursor-pointer"
                  >
                    Cetak
                  </button>
                </div>
              </div>
              <pre className="surface-subtle p-4 whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] leading-relaxed max-h-[60vh] overflow-y-auto">
                {viewDoc.content}
              </pre>
            </div>
          </ModalFrame>
        )}
      </div>
    );
  }

  // --- DEFAULT: CP, TP, ATP & KKTP ---
  return (
    <div className="space-y-5">
      {tabs}
      <div className="surface-card overflow-hidden">
        <div className="p-5 border-b border-[var(--border)] space-y-4">
          <SectionHeader
            title="Daftar CP, TP, ATP & KKTP"
            description="Terintegrasi dengan leger rapor dan generator dokumen (BKPDM No. 020 Tahun 2026)."
            actions={
              <ActionToolbar
                extra={
                  <button
                    type="button"
                    onClick={() => setTpModal({ open: true, editing: null })}
                    className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah TP</span>
                  </button>
                }
                onExport={() =>
                  downloadCSV(
                    'daftar_cp_tp_atp.csv',
                    ['kode', 'mapel', 'fase', 'elemen', 'cp', 'tp', 'atp', 'kktp'],
                    filteredTps.map((t) => [t.kode, t.mapel, t.fase, t.elemen, t.cp || '', t.tp, t.atp || '', t.kktp]),
                  )
                }
                onImport={(file) => {
                  const fr = new FileReader();
                  fr.onload = () => {
                    const { data } = parseCSV(String(fr.result || ''));
                    const added: TpItem[] = [];
                    data.forEach((r, idx) => {
                      const tpText = (r.tp || r.tujuan_pembelajaran || '').trim();
                      if (!tpText) return;
                      added.push({
                        id: uid('tp'),
                        kode: (r.kode || `TP.${db.tps.length + idx + 1}`).trim(),
                        mapel: (r.mapel || effectiveMapel).trim(),
                        fase: FASE_LIST.includes(String(r.fase || 'F').toUpperCase()) ? String(r.fase).toUpperCase() : 'F',
                        elemen: (r.elemen || 'Umum').trim(),
                        cp: (r.cp || '').trim(),
                        tp: tpText,
                        atp: (r.atp || '').trim(),
                        kktp: parseInt(r.kktp, 10) || kktpVal(db),
                        profilIds: [],
                      });
                    });
                    updateDb((prev) => ({ ...prev, tps: [...prev.tps, ...added] }));
                    toast(`${added.length} TP berhasil diimpor.`, 'success');
                  };
                  fr.readAsText(file);
                }}
                onPrint={() => printReports.tp(db, activeTeacher, activeMapel)}
              />
            }
          />
          <div className="flex flex-wrap gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari CP, TP, ATP, elemen, atau mapel..."
                className="field-inline w-full pl-8 pr-3 py-1.5"
              />
            </div>
            <select
              aria-label="Filter Mata Pelajaran"
              value={mapelFilter}
              onChange={(e) => setMapelFilter(e.target.value)}
              className="field-inline px-3 py-1.5 font-semibold"
            >
              <option value="ALL">Semua Mapel</option>
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-5 py-3 text-left">Kode & Mapel</th>
                <th className="px-3 py-3 text-center">Fase</th>
                <th className="px-4 py-3 text-left">Elemen</th>
                <th className="px-4 py-3 text-left">Tujuan Pembelajaran (TP)</th>
                <th className="px-4 py-3 text-right">KKTP</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredTps.length > 0 ? (
                filteredTps.map((tp) => {
                  const dimNames = (tp.profilIds || [])
                    .map((pid) => db.profilDimensions.find((d) => d.id === pid)?.nama)
                    .filter(Boolean);
                  return (
                    <tr key={tp.id}>
                      <td className="px-5 py-3 whitespace-nowrap align-top">
                        <div className="font-mono font-bold text-[var(--text-primary)]">{tp.kode}</div>
                        <div className="text-xs text-[var(--text-muted)]">{tp.mapel}</div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono align-top">{tp.fase}</td>
                      <td className="px-4 py-3 align-top text-[var(--text-secondary)] whitespace-nowrap">{tp.elemen}</td>
                      <td className="px-4 py-3 align-top min-w-[260px] space-y-1.5">
                        <div className="text-[var(--text-primary)] whitespace-pre-line leading-relaxed">{tp.tp}</div>
                        {tp.cp && (
                          <div className="text-xs text-[var(--text-muted)] whitespace-pre-line">
                            <strong>CP:</strong> {tp.cp}
                          </div>
                        )}
                        {tp.atp && (
                          <div className="text-xs text-[var(--text-muted)] whitespace-pre-line">
                            <strong>ATP:</strong> {tp.atp}
                          </div>
                        )}
                        {dimNames.length > 0 && (
                          <div className="text-xs text-[var(--accent-ink)]">
                            Profil: {dimNames.join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold align-top">{tp.kktp}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap align-top space-x-2">
                        <button
                          type="button"
                          onClick={() => setTpModal({ open: true, editing: tp })}
                          className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Hapus TP', `Hapus ${tp.kode}?`, () => {
                              updateDb((prev) => ({ ...prev, tps: prev.tps.filter((x) => x.id !== tp.id) }));
                              toast('TP dihapus.', 'info');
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
                  <td colSpan={6}>
                    <EmptyState title="Data CP/TP/ATP tidak ditemukan." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {tpModal.open && (
        <TpFormModal
          mapelList={mapelList}
          defaultMapel={effectiveMapel}
          defaultKktp={kktpVal(db)}
          dimensions={db.profilDimensions}
          editing={tpModal.editing}
          nextIndex={db.tps.length + 1}
          onClose={() => setTpModal({ open: false, editing: null })}
          onSave={(data) => {
            if (tpModal.editing) {
              updateDb((prev) => ({
                ...prev,
                tps: prev.tps.map((x) => (x.id === tpModal.editing!.id ? { ...x, ...data } : x)),
              }));
            } else {
              updateDb((prev) => ({ ...prev, tps: [...prev.tps, { id: uid('tp'), ...data }] }));
            }
            setTpModal({ open: false, editing: null });
            toast('Data CP/TP/ATP disimpan.', 'success');
          }}
        />
      )}
    </div>
  );
}

function TpFormModal({
  mapelList,
  defaultMapel,
  defaultKktp,
  dimensions,
  editing,
  nextIndex,
  onClose,
  onSave,
}: {
  mapelList: string[];
  defaultMapel: string;
  defaultKktp: number;
  dimensions: ProfilDimension[];
  editing: TpItem | null;
  nextIndex: number;
  onClose: () => void;
  onSave: (data: Omit<TpItem, 'id'>) => void;
}) {
  const [kode, setKode] = useState(editing?.kode || `TP.F.${nextIndex}`);
  const [mapel, setMapel] = useState(editing?.mapel || defaultMapel);
  const [fase, setFase] = useState(editing?.fase || 'F');
  const [elemen, setElemen] = useState(editing?.elemen || 'Terampil Bergerak');
  const [kktp, setKktp] = useState(String(editing?.kktp ?? defaultKktp));
  const [cp, setCp] = useState(editing?.cp || '');
  const [tp, setTp] = useState(editing?.tp || '');
  const [atp, setAtp] = useState(editing?.atp || '');
  const [profilIds, setProfilIds] = useState<string[]>(editing?.profilIds || []);

  const toggleDim = (id: string) => {
    setProfilIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <ModalFrame title={editing ? 'Edit CP / TP / ATP' : 'Tambah CP / TP / ATP'} onClose={onClose} maxWidth="max-w-2xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!kode.trim() || !tp.trim()) return;
          onSave({
            kode: kode.trim(),
            mapel,
            fase,
            elemen: elemen.trim() || 'Umum',
            kktp: clamp(parseInt(kktp, 10) || defaultKktp, 0, 100),
            cp: cp.trim(),
            tp: tp.trim(),
            atp: atp.trim(),
            profilIds,
          });
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Kode TP">
            <input type="text" required value={kode} onChange={(e) => setKode(e.target.value)} className="field-input font-mono" />
          </Field>
          <Field label="Mata Pelajaran">
            <select value={mapel} onChange={(e) => setMapel(e.target.value)} className="field-input">
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fase">
            <select value={fase} onChange={(e) => setFase(e.target.value)} className="field-input">
              {FASE_LIST.map((f) => (
                <option key={f} value={f}>
                  Fase {f}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Elemen" className="sm:col-span-2">
            <input type="text" required value={elemen} onChange={(e) => setElemen(e.target.value)} className="field-input" />
          </Field>
          <Field label="KKTP">
            <input type="number" min={0} max={100} value={kktp} onChange={(e) => setKktp(e.target.value)} className="field-input font-mono" />
          </Field>
        </div>
        <Field label="Capaian Pembelajaran (CP)">
          <textarea rows={2} value={cp} onChange={(e) => setCp(e.target.value)} className="field-input" />
        </Field>
        <Field label="Tujuan Pembelajaran (TP)">
          <textarea rows={3} required value={tp} onChange={(e) => setTp(e.target.value)} className="field-input" />
        </Field>
        <Field label="Alur Tujuan Pembelajaran (ATP)">
          <textarea rows={2} value={atp} onChange={(e) => setAtp(e.target.value)} className="field-input" />
        </Field>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">Dimensi Profil Lulusan Terkait</div>
          <div className="grid grid-cols-2 gap-2 surface-subtle p-3 max-h-36 overflow-y-auto text-xs">
            {dimensions.map((d) => (
              <label key={d.id} className="inline-flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
                <input type="checkbox" checked={profilIds.includes(d.id)} onChange={() => toggleDim(d.id)} />
                <span>{d.nama}</span>
              </label>
            ))}
          </div>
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

function MapelFormModal({
  oldName,
  onClose,
  onSave,
}: {
  oldName: string | null;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(oldName || '');
  return (
    <ModalFrame title={oldName ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name.trim());
        }}
        className="space-y-4"
      >
        <Field label="Nama Mata Pelajaran">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. PJOK / Fisika" className="field-input" autoFocus />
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

function ProfilFormModal({
  editing,
  onClose,
  onSave,
}: {
  editing: ProfilDimension | null;
  onClose: () => void;
  onSave: (data: Omit<ProfilDimension, 'id'>) => void;
}) {
  const [nama, setNama] = useState(editing?.nama || '');
  const [deskripsi, setDeskripsi] = useState(editing?.deskripsi || '');
  return (
    <ModalFrame title={editing ? 'Edit Dimensi Profil' : 'Tambah Dimensi Profil'} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (nama.trim()) onSave({ nama: nama.trim(), deskripsi: deskripsi.trim() });
        }}
        className="space-y-4"
      >
        <Field label="Nama Dimensi">
          <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} className="field-input" autoFocus />
        </Field>
        <Field label="Deskripsi">
          <textarea rows={3} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} className="field-input" />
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

function MateriFormModal({
  mapelList,
  defaultMapel,
  editing,
  onClose,
  onSave,
}: {
  mapelList: string[];
  defaultMapel: string;
  editing: CustomMaterial | null;
  onClose: () => void;
  onSave: (data: Omit<CustomMaterial, 'id'>) => void;
}) {
  const [mapel, setMapel] = useState(editing?.mapel || defaultMapel);
  const [fase, setFase] = useState(editing?.fase || 'F');
  const [judul, setJudul] = useState(editing?.judul || '');
  const [tpKode, setTpKode] = useState(editing?.tpKode || '');
  const [desc, setDesc] = useState(editing?.desc || '');
  return (
    <ModalFrame title={editing ? 'Edit Materi' : 'Tambah Materi'} onClose={onClose} maxWidth="max-w-lg">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (judul.trim()) onSave({ mapel, fase, judul: judul.trim(), tpKode: tpKode.trim(), desc: desc.trim() });
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mata Pelajaran">
            <select value={mapel} onChange={(e) => setMapel(e.target.value)} className="field-input">
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fase">
            <select value={fase} onChange={(e) => setFase(e.target.value)} className="field-input">
              {FASE_LIST.map((f) => (
                <option key={f} value={f}>
                  Fase {f}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Judul Materi">
          <input type="text" required value={judul} onChange={(e) => setJudul(e.target.value)} className="field-input" autoFocus />
        </Field>
        <Field label="Kode TP Terkait">
          <input type="text" value={tpKode} onChange={(e) => setTpKode(e.target.value)} placeholder="Mis. TP.F.1" className="field-input font-mono" />
        </Field>
        <Field label="Deskripsi / Pokok Bahasan">
          <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} className="field-input" />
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

function CustomPointFormModal({
  mapelList,
  defaultMapel,
  onClose,
  onSave,
}: {
  mapelList: string[];
  defaultMapel: string;
  onClose: () => void;
  onSave: (data: Omit<CustomPoint, 'id'>) => void;
}) {
  const [nama, setNama] = useState('');
  const [mapel, setMapel] = useState(defaultMapel);
  const [bobot, setBobot] = useState('10');
  return (
    <ModalFrame title="Tambah Poin Penilaian Kustom" onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (nama.trim()) {
            onSave({ nama: nama.trim(), mapel, bobot: clamp(parseInt(bobot, 10) || 0, 0, 100) });
          }
        }}
        className="space-y-4"
      >
        <Field label="Nama Aspek Penilaian">
          <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Mis. Proyek Kelompok" className="field-input" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mata Pelajaran">
            <select value={mapel} onChange={(e) => setMapel(e.target.value)} className="field-input">
              {mapelList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bobot (%)">
            <input type="number" min={0} max={100} value={bobot} onChange={(e) => setBobot(e.target.value)} className="field-input font-mono" />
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
