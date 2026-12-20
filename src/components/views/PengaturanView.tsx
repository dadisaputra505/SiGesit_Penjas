import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCloudSync } from '../../context/CloudSyncContext';
import { DAYS_ORDER, hashPass } from '../../lib/constants';
import { clamp, fmtDate, getAllMapel, uid } from '../../lib/calculations';
import { buildKopSuratHtml } from '../../lib/printEngine';
import { hydrateDatabase } from '../../lib/storage';
import type { ScheduleItem, SchoolInfo, Teacher } from '../../types';
import { EmptyState, Field, SectionHeader, StatusText, SubTabs } from '../ui/Primitives';
import { ModalFrame } from '../Shell';

export function PengaturanView() {
  const {
    db,
    updateDb,
    replaceDb,
    resetDb,
    pengaturanTab,
    setPengaturanTab,
    activeTeacher,
    selectTeacher,
    className,
    toast,
    askConfirm,
    logout,
    backupJson,
    fileHandleConnected,
    connectAutoBackupFile,
  } = useApp();

  const {
    user: cloudUser,
    status: cloudStatus,
    lastSyncedAt,
    errorMessage: cloudError,
    hasConflict,
    connectGoogle,
    disconnectGoogle,
    pullFromCloud,
    pushToCloud,
    syncNow,
  } = useCloudSync();

  const mapelList = useMemo(() => getAllMapel(db), [db]);

  // School draft
  const [schoolDraft, setSchoolDraft] = useState<SchoolInfo>({ ...db.school });
  const [schoolDirty, setSchoolDirty] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  // Teacher modal
  const [teacherModal, setTeacherModal] = useState<{ open: boolean; editing: Teacher | null }>({ open: false, editing: null });

  // Schedule form
  const [editSchId, setEditSchId] = useState('');
  const [schHari, setSchHari] = useState('Senin');
  const [schMulai, setSchMulai] = useState('07:00');
  const [schSelesai, setSchSelesai] = useState('08:30');
  const [schClassId, setSchClassId] = useState(db.classes[0]?.id || '');
  const [schCatatan, setSchCatatan] = useState('');

  // Settings form
  const [ta, setTa] = useState(db.settings.tahunAjaran);
  const [sem, setSem] = useState<'Ganjil' | 'Genap'>(db.settings.semester);
  const [kktp, setKktp] = useState(String(db.settings.kktp));
  const [weights, setWeights] = useState({ ...db.settings.weights });

  // Admin account form
  const [admEmail, setAdmEmail] = useState(db.admin.email);
  const [admPass1, setAdmPass1] = useState('');
  const [admPass2, setAdmPass2] = useState('');

  const tabs = (
    <SubTabs
      active={pengaturanTab}
      onChange={(id) => setPengaturanTab(id as any)}
      options={[
        { id: 'kop', label: 'Kop Surat & Sekolah', icon: Building2 },
        { id: 'guru', label: 'Data Guru', icon: UserCheck },
        { id: 'jadwal', label: 'Jadwal Mengajar', icon: CalendarClock },
        { id: 'nilai', label: 'KKTP & Bobot', icon: Sliders },
        { id: 'backup', label: 'Backup & Restore', icon: Database },
        { id: 'akun', label: 'Akun Admin', icon: ShieldCheck },
      ]}
    />
  );

  // --- GURU ---
  if (pengaturanTab === 'guru') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title="Data Guru & Pengampu Kelas"
              description="Guru yang aktif digunakan pada Dashboard, tanda tangan dokumen cetak, dan penyaringan kelas."
              actions={
                <button
                  type="button"
                  onClick={() => setTeacherModal({ open: true, editing: null })}
                  className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Guru</span>
                </button>
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Nama Guru</th>
                  <th className="px-4 py-3 text-left">NIP</th>
                  <th className="px-4 py-3 text-left">Mapel Utama</th>
                  <th className="px-4 py-3 text-left">Kelas Diampu</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {db.teachers.map((tc) => (
                  <tr key={tc.id}>
                    <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{tc.nama}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{tc.nip || '-'}</td>
                    <td className="px-4 py-3">{tc.mapel}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {tc.classIds?.length ? tc.classIds.map((id) => className(id)).join(', ') : 'Semua Kelas'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {tc.aktif ? (
                        <StatusText label="Aktif" tone="ok" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => selectTeacher(tc.id)}
                          className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                        >
                          Aktifkan
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setTeacherModal({ open: true, editing: tc })}
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={db.teachers.length <= 1}
                        onClick={() =>
                          askConfirm('Hapus Guru', `Hapus ${tc.nama}?`, () => {
                            updateDb((prev) => {
                              const next = prev.teachers.filter((x) => x.id !== tc.id);
                              if (!next.some((x) => x.aktif) && next[0]) next[0].aktif = true;
                              return { ...prev, teachers: next };
                            });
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
        {teacherModal.open && (
          <TeacherFormModal
            mapelList={mapelList}
            classes={db.classes}
            editing={teacherModal.editing}
            onClose={() => setTeacherModal({ open: false, editing: null })}
            onSave={(data) => {
              if (teacherModal.editing) {
                updateDb((prev) => ({
                  ...prev,
                  teachers: prev.teachers.map((x) => (x.id === teacherModal.editing!.id ? { ...x, ...data } : x)),
                }));
              } else {
                updateDb((prev) => ({
                  ...prev,
                  teachers: [...prev.teachers, { id: uid('t'), ...data, aktif: false }],
                }));
              }
              setTeacherModal({ open: false, editing: null });
              toast('Data guru disimpan.', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // --- JADWAL ---
  if (pengaturanTab === 'jadwal') {
    const sortedSch = [...db.schedules].sort(
      (a, b) => DAYS_ORDER.indexOf(a.hari) - DAYS_ORDER.indexOf(b.hari) || (a.jamMulai || '').localeCompare(b.jamMulai || ''),
    );

    const handleSaveSch = (e: React.FormEvent) => {
      e.preventDefault();
      if (!schClassId) return toast('Pilih kelas terlebih dahulu.', 'warning');
      const payload: ScheduleItem = {
        id: editSchId || uid('sch'),
        hari: schHari,
        jamMulai: schMulai,
        jamSelesai: schSelesai,
        classId: schClassId,
        catatan: schCatatan.trim(),
      };
      updateDb((prev) => {
        if (editSchId) {
          return { ...prev, schedules: prev.schedules.map((x) => (x.id === editSchId ? payload : x)) };
        }
        return { ...prev, schedules: [...prev.schedules, payload] };
      });
      setEditSchId('');
      setSchCatatan('');
      toast('Jadwal mengajar disimpan.', 'success');
    };

    return (
      <div className="space-y-5">
        {tabs}
        <form onSubmit={handleSaveSch} className="surface-card p-5 space-y-4">
          <SectionHeader title={editSchId ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar'} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end">
            <Field label="Hari">
              <select value={schHari} onChange={(e) => setSchHari(e.target.value)} className="field-input">
                {DAYS_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mulai">
              <input type="time" required value={schMulai} onChange={(e) => setSchMulai(e.target.value)} className="field-input font-mono" />
            </Field>
            <Field label="Selesai">
              <input type="time" required value={schSelesai} onChange={(e) => setSchSelesai(e.target.value)} className="field-input font-mono" />
            </Field>
            <Field label="Kelas">
              <select required value={schClassId} onChange={(e) => setSchClassId(e.target.value)} className="field-input">
                {db.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lokasi / Catatan">
              <input type="text" value={schCatatan} onChange={(e) => setSchCatatan(e.target.value)} placeholder="Lapangan" className="field-input" />
            </Field>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 h-[38px] btn-primary rounded-lg text-xs font-semibold cursor-pointer">
                {editSchId ? 'Simpan' : '+ Tambah'}
              </button>
              {editSchId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditSchId('');
                    setSchCatatan('');
                  }}
                  className="h-[38px] px-3 btn-secondary rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Batal
                </button>
              )}
            </div>
          </div>
        </form>

        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Daftar Jadwal ({sortedSch.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">Hari</th>
                  <th className="px-4 py-3 text-center">Waktu</th>
                  <th className="px-4 py-3 text-left">Kelas</th>
                  <th className="px-4 py-3 text-left">Lokasi / Catatan</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sortedSch.length > 0 ? (
                  sortedSch.map((sc) => (
                    <tr key={sc.id}>
                      <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{sc.hari}</td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums">
                        {sc.jamMulai} – {sc.jamSelesai}
                      </td>
                      <td className="px-4 py-3 font-medium">{className(sc.classId)}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{sc.catatan || '-'}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditSchId(sc.id);
                            setSchHari(sc.hari);
                            setSchMulai(sc.jamMulai);
                            setSchSelesai(sc.jamSelesai);
                            setSchClassId(sc.classId);
                            setSchCatatan(sc.catatan);
                          }}
                          className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Hapus Jadwal', `Hapus jadwal hari ${sc.hari} (${sc.jamMulai})?`, () => {
                              updateDb((prev) => ({ ...prev, schedules: prev.schedules.filter((x) => x.id !== sc.id) }));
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
                    <td colSpan={5}>
                      <EmptyState title="Belum ada jadwal mengajar." />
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

  // --- KKTP & BOBOT ---
  if (pengaturanTab === 'nilai') {
    const totalW = weights.keterampilan + weights.kebugaran + weights.pengetahuan + weights.sikap + weights.kehadiran;
    return (
      <div className="space-y-5">
        {tabs}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateDb((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                tahunAjaran: ta.trim() || '2026/2027',
                semester: sem,
                kktp: clamp(parseInt(kktp, 10) || 75, 0, 100),
                weights: { ...weights },
              },
            }));
            toast('Pengaturan akademik & bobot disimpan.', 'success');
          }}
          className="surface-card p-5 space-y-5 max-w-3xl"
        >
          <SectionHeader
            title="Pengaturan Akademik & Bobot Penilaian"
            description="Digunakan untuk perhitungan nilai akhir, ketuntasan, dan dokumen cetak resmi."
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Tahun Ajaran">
              <input type="text" required value={ta} onChange={(e) => setTa(e.target.value)} className="field-input font-mono" />
            </Field>
            <Field label="Semester">
              <select value={sem} onChange={(e) => setSem(e.target.value as 'Ganjil' | 'Genap')} className="field-input">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </Field>
            <Field label="KKTP Default (0–100)">
              <input type="number" min={0} max={100} required value={kktp} onChange={(e) => setKktp(e.target.value)} className="field-input font-mono" />
            </Field>
          </div>

          <div className="surface-subtle p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">Bobot Komponen Nilai Akhir (%)</span>
              <StatusText label={`Total: ${totalW}%`} tone={totalW === 100 ? 'ok' : 'warn'} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(
                [
                  ['keterampilan', 'Keterampilan'],
                  ['kebugaran', 'Kebugaran'],
                  ['pengetahuan', 'Pengetahuan'],
                  ['sikap', 'Sikap'],
                  ['kehadiran', 'Kehadiran'],
                ] as const
              ).map(([key, lbl]) => (
                <Field key={key} label={lbl}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={weights[key]}
                    onChange={(e) => setWeights((prev) => ({ ...prev, [key]: clamp(parseInt(e.target.value, 10) || 0, 0, 100) }))}
                    className="field-input font-mono tabular-nums"
                  />
                </Field>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" className="btn-primary px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer">
              Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>
    );
  }

  // --- BACKUP & RESTORE ---
  if (pengaturanTab === 'backup') {
    const statusLabel = !cloudUser
      ? 'Belum terhubung'
      : cloudStatus === 'connecting'
        ? 'Menghubungkan...'
        : cloudStatus === 'syncing'
          ? 'Menyinkronkan...'
          : cloudStatus === 'conflict'
            ? 'Pilih sumber data'
            : cloudStatus === 'error'
              ? 'Gangguan sinkronisasi'
              : 'Tersinkron otomatis';
    const statusTone: 'ok' | 'warn' | 'err' | 'muted' = !cloudUser
      ? 'muted'
      : cloudStatus === 'synced'
        ? 'ok'
        : cloudStatus === 'error'
          ? 'err'
          : 'warn';

    return (
      <div className="space-y-5">
        {tabs}

        {/* Sinkronisasi Cloud Multi-Perangkat */}
        <div className="surface-card p-5 space-y-4">
          <SectionHeader
            title="Sinkronisasi Cloud Multi-Perangkat (Opsional)"
            description="Masuk dengan akun Google agar data kelas, absensi, nilai, dan perangkat ajar otomatis sinkron antara HP di lapangan dan laptop di ruang guru."
            actions={<StatusText label={statusLabel} tone={statusTone} />}
          />

          {!cloudUser ? (
            <div className="surface-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-[var(--accent-ink)]" />
                  <span>Hubungkan ke Penyimpanan Cloud</span>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Data tetap aman tersimpan secara lokal walaupun Anda tidak menghubungkan akun Google. Logo sekolah tetap disimpan lokal per perangkat.
                </p>
              </div>
              <button
                type="button"
                onClick={connectGoogle}
                className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hubungkan Akun Google
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="surface-subtle p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {cloudUser.displayName || 'Akun Google Guru'}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    {cloudUser.email}
                    {lastSyncedAt && (
                      <> · Terakhir sinkron {new Date(lastSyncedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => askConfirm('Putuskan Cloud', 'Putuskan akun Google dari perangkat ini? Data lokal tidak akan dihapus.', disconnectGoogle, 'Putuskan')}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Putuskan Akun
                </button>
              </div>

              {cloudError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
                  {cloudError}
                </div>
              )}

              {hasConflict ? (
                <div className="p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-3">
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">Data Cloud Ditemukan</div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      Akun Google ini sudah memiliki data tersimpan di cloud. Pilih sumber data yang ingin Anda gunakan pada perangkat ini:
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={pullFromCloud}
                      className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CloudDownload className="w-3.5 h-3.5" />
                      <span>Tarik Data dari Cloud</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm(
                          'Unggah Data Lokal',
                          'Data di cloud akan diganti dengan seluruh data lokal di perangkat ini. Lanjutkan?',
                          pushToCloud,
                          'Ya, Timpa Cloud',
                        )
                      }
                      className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      <span>Unggah Data Lokal</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={syncNow}
                    disabled={cloudStatus === 'syncing' || cloudStatus === 'connecting'}
                    className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudStatus === 'syncing' || cloudStatus === 'connecting' ? 'animate-spin' : ''}`} />
                    <span>Sinkronkan Sekarang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm(
                        'Tarik Data dari Cloud',
                        'Ganti data lokal di perangkat ini dengan versi terbaru dari cloud?',
                        pullFromCloud,
                        'Tarik Cloud',
                      )
                    }
                    className="btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>Tarik Cloud</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm(
                        'Unggah Data Lokal',
                        'Timpa seluruh data di cloud dengan data lokal perangkat ini?',
                        pushToCloud,
                        'Unggah Lokal',
                      )
                    }
                    className="btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>Unggah Lokal</span>
                  </button>
                </div>
              )}

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Perubahan lokal otomatis tersinkron ke cloud setelah 1,5 detik. Logo Kop Surat dan kata sandi admin lokal tidak diunggah ke cloud.
              </p>
            </div>
          )}
        </div>

        <div className="surface-card p-5 space-y-5">
          <SectionHeader
            title="Backup, Restore & Pemeliharaan Data"
            description={`Backup JSON terakhir: ${fmtDate(db.settings.lastBackupAt)}`}
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="surface-subtle p-4 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Unduh Backup (.json)</h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Simpan seluruh kelas, siswa, absensi, nilai, dan kop surat ke file JSON di perangkat Anda.
                </p>
              </div>
              <button type="button" onClick={backupJson} className="btn-primary w-full py-2 rounded-lg text-xs font-semibold cursor-pointer">
                Unduh Backup JSON
              </button>
            </div>

            <div className="surface-subtle p-4 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Pulihkan Data (Restore)</h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Unggah file backup JSON sebelumnya untuk memulihkan seluruh database.
                </p>
              </div>
              <div>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  aria-label="Pilih file JSON backup"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fr = new FileReader();
                    fr.onload = () => {
                      try {
                        const parsed = JSON.parse(String(fr.result || ''));
                        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.classes)) {
                          throw new Error('Format JSON tidak valid');
                        }
                        const hydrated = hydrateDatabase(parsed);
                        replaceDb(hydrated);
                        setSchoolDraft({ ...hydrated.school });
                        setSchoolDirty(false);
                        toast('Database berhasil dipulihkan dari file JSON.', 'success');
                      } catch {
                        toast('File JSON tidak valid atau rusak.', 'error');
                      }
                    };
                    fr.readAsText(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="btn-secondary w-full py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File JSON</span>
                </button>
              </div>
            </div>

            <div className="surface-subtle p-4 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Auto-Backup File Lokal</h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Hubungkan file lokal (Chrome/Edge Desktop) agar setiap perubahan otomatis tersimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={connectAutoBackupFile}
                className="btn-secondary w-full py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                {fileHandleConnected ? 'Terhubung ke File' : 'Hubungkan File Backup'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400">Reset Database ke Data Awal</div>
              <div className="text-xs text-[var(--text-muted)]">Seluruh perubahan lokal yang belum di-backup akan hilang.</div>
            </div>
            <button
              type="button"
              onClick={() =>
                askConfirm('Reset Database', 'Kembalikan seluruh data ke contoh awal bawaan?', () => {
                  resetDb();
                  toast('Database berhasil direset.', 'info');
                }, 'Reset Data')
              }
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              Reset Data Bawaan
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- AKUN ADMIN ---
  if (pengaturanTab === 'akun') {
    return (
      <div className="space-y-5">
        {tabs}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!admEmail.trim()) return toast('Email tidak boleh kosong.', 'warning');
            if (admPass1 || admPass2) {
              if (admPass1.length < 6) return toast('Kata sandi minimal 6 karakter.', 'warning');
              if (admPass1 !== admPass2) return toast('Konfirmasi kata sandi tidak cocok.', 'warning');
            }
            updateDb((prev) => ({
              ...prev,
              admin: {
                email: admEmail.trim(),
                passwordHash: admPass1 ? hashPass(admPass1) : prev.admin.passwordHash,
              },
            }));
            setAdmPass1('');
            setAdmPass2('');
            toast('Akun admin diperbarui.', 'success');
          }}
          className="surface-card p-5 space-y-4 max-w-lg"
        >
          <SectionHeader title="Keamanan & Akun Admin" />
          <Field label="Email Admin">
            <input type="email" required value={admEmail} onChange={(e) => setAdmEmail(e.target.value)} className="field-input" />
          </Field>
          <Field label="Kata Sandi Baru" hint="(kosongkan jika tidak mengubah)">
            <input type="password" value={admPass1} onChange={(e) => setAdmPass1(e.target.value)} placeholder="Minimal 6 karakter" className="field-input" />
          </Field>
          <Field label="Konfirmasi Kata Sandi Baru">
            <input type="password" value={admPass2} onChange={(e) => setAdmPass2(e.target.value)} placeholder="Ulangi kata sandi baru" className="field-input" />
          </Field>
          <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => askConfirm('Keluar', 'Keluar dari sesi admin?', logout, 'Keluar')}
              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Keluar (Logout)
            </button>
            <button type="submit" className="btn-primary px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer">
              Simpan Akun
            </button>
          </div>
        </form>
      </div>
    );
  }

  // --- DEFAULT: KOP SURAT & SEKOLAH ---
  const setSchoolField = <K extends keyof SchoolInfo>(key: K, val: SchoolInfo[K]) => {
    setSchoolDraft((prev) => ({ ...prev, [key]: val }));
    setSchoolDirty(true);
  };

  return (
    <div className="space-y-5">
      {tabs}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="surface-card p-5 space-y-4">
          <SectionHeader
            title="Identitas Sekolah & Kop Surat Resmi"
            actions={<StatusText label={schoolDirty ? 'Belum disimpan' : 'Tersimpan'} tone={schoolDirty ? 'warn' : 'ok'} />}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Instansi / Dinas Induk" className="sm:col-span-2">
              <input type="text" value={schoolDraft.instansi} onChange={(e) => setSchoolField('instansi', e.target.value)} className="field-input" />
            </Field>
            <Field label="Cabang Dinas / Yayasan" className="sm:col-span-2">
              <input type="text" value={schoolDraft.cabangDinas} onChange={(e) => setSchoolField('cabangDinas', e.target.value)} className="field-input" />
            </Field>
            <Field label="Nama Satuan Pendidikan" className="sm:col-span-2">
              <input type="text" value={schoolDraft.nama} onChange={(e) => setSchoolField('nama', e.target.value)} className="field-input" />
            </Field>
            <Field label="Alamat Lengkap" className="sm:col-span-2">
              <input type="text" value={schoolDraft.alamat} onChange={(e) => setSchoolField('alamat', e.target.value)} className="field-input" />
            </Field>
            <Field label="Kota / Kabupaten">
              <input type="text" value={schoolDraft.kota} onChange={(e) => setSchoolField('kota', e.target.value)} className="field-input" />
            </Field>
            <Field label="Tanggal Cetak Dokumen">
              <input type="date" value={schoolDraft.tanggalCetak} onChange={(e) => setSchoolField('tanggalCetak', e.target.value)} className="field-input font-mono" />
            </Field>
            <Field label="Nama Kepala Sekolah">
              <input type="text" value={schoolDraft.kepsekNama} onChange={(e) => setSchoolField('kepsekNama', e.target.value)} className="field-input" />
            </Field>
            <Field label="NIP Kepala Sekolah">
              <input type="text" value={schoolDraft.kepsekNip} onChange={(e) => setSchoolField('kepsekNip', e.target.value)} className="field-input font-mono" />
            </Field>
          </div>

          <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">Logo Sekolah (PNG/JPG)</div>
              <div className="text-[11px] text-[var(--text-muted)]">Otomatis dikompresi agar hemat penyimpanan.</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="Upload logo sekolah"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const fr = new FileReader();
                  fr.onload = () => {
                    const img = new Image();
                    img.onload = () => {
                      const max = 220;
                      const scale = Math.min(1, max / Math.max(img.width, img.height));
                      const c = document.createElement('canvas');
                      c.width = Math.round(img.width * scale);
                      c.height = Math.round(img.height * scale);
                      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
                      setSchoolField('logo', c.toDataURL('image/png'));
                    };
                    img.src = String(fr.result || '');
                  };
                  fr.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Upload Logo
              </button>
              {schoolDraft.logo && (
                <button
                  type="button"
                  onClick={() => setSchoolField('logo', '')}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                setSchoolDraft({ ...db.school });
                setSchoolDirty(false);
                toast('Draft dikembalikan ke data tersimpan.', 'info');
              }}
              className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Reset Draft
            </button>
            <button
              type="button"
              onClick={() => {
                updateDb((prev) => ({ ...prev, school: { ...schoolDraft } }));
                setSchoolDirty(false);
                toast('Identitas sekolah & kop surat disimpan.', 'success');
              }}
              className="btn-primary px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Simpan Kop Surat
            </button>
          </div>
        </div>

        <div className="surface-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Pratinjau Kop Surat Resmi</h3>
          <div dangerouslySetInnerHTML={{ __html: buildKopSuratHtml(schoolDraft, true) }} />
          <div className="text-xs text-[var(--text-muted)] space-y-1">
            <div>
              Tanda tangan: <strong className="text-[var(--text-primary)]">{schoolDraft.kota || '-'}, {fmtDate(schoolDraft.tanggalCetak)}</strong>
            </div>
            <div>
              Kepala Sekolah: <strong className="text-[var(--text-primary)]">{schoolDraft.kepsekNama || '-'}</strong> · Guru: <strong className="text-[var(--text-primary)]">{activeTeacher.nama}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TeacherFormModal({
  mapelList,
  classes,
  editing,
  onClose,
  onSave,
}: {
  mapelList: string[];
  classes: any[];
  editing: Teacher | null;
  onClose: () => void;
  onSave: (data: Omit<Teacher, 'id' | 'aktif'>) => void;
}) {
  const [nama, setNama] = useState(editing?.nama || '');
  const [nip, setNip] = useState(editing?.nip || '-');
  const [mapel, setMapel] = useState(editing?.mapel || 'Penjas');
  const [classIds, setClassIds] = useState<string[]>(editing?.classIds || []);

  const toggleCls = (id: string) => {
    setClassIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <ModalFrame title={editing ? 'Edit Data Guru' : 'Tambah Guru Baru'} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (nama.trim()) onSave({ nama: nama.trim(), nip: nip.trim() || '-', mapel, classIds });
        }}
        className="space-y-4"
      >
        <Field label="Nama Lengkap & Gelar">
          <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} className="field-input" autoFocus />
        </Field>
        <Field label="NIP / NUPTK">
          <input type="text" value={nip} onChange={(e) => setNip(e.target.value)} className="field-input font-mono" />
        </Field>
        <Field label="Mata Pelajaran Utama">
          <select value={mapel} onChange={(e) => setMapel(e.target.value)} className="field-input">
            {mapelList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Kelas Diampu <span className="font-normal text-[var(--text-muted)]">(kosongkan untuk semua kelas)</span>
          </div>
          <div className="grid grid-cols-2 gap-2 surface-subtle p-3 max-h-36 overflow-y-auto text-xs">
            {classes.map((c) => (
              <label key={c.id} className="inline-flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
                <input type="checkbox" checked={classIds.includes(c.id)} onChange={() => toggleCls(c.id)} />
                <span>{c.nama}</span>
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
