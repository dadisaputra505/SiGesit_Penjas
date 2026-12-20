import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  HeartPulse,
  LayoutGrid,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getAllMapel,
  getStudentSummary,
  kktpVal,
  round1,
  sortedSessionsForClass,
  todayDayName,
} from '../../lib/calculations';
import { EmptyState, Field } from '../ui/Primitives';

export function DashboardView() {
  const {
    db,
    activeTeacher,
    activeMapel,
    setActiveMapel,
    selectTeacher,
    visibleClasses,
    visibleStudents,
    visibleTps,
    navigate,
    openClassIn,
    className,
  } = useApp();

  const mapelList = useMemo(() => getAllMapel(db), [db]);
  const mapelLabel = activeMapel === 'ALL' ? 'Semua Mata Pelajaran' : activeMapel;
  const kktp = kktpVal(db);
  const todayDay = todayDayName();

  const stats = useMemo(() => {
    const summaries = visibleStudents.map((st) => getStudentSummary(db, st.id, st.classId, activeMapel));
    const attVals = summaries.map((x) => x.kehadiran).filter((v): v is number => v !== null);
    const avgAtt = attVals.length ? round1(attVals.reduce((a, b) => a + b, 0) / attVals.length) : 0;
    const totalSessions = visibleClasses.reduce((a, c) => a + sortedSessionsForClass(db, c.id, activeMapel).length, 0);
    const akhirVals = summaries.map((x) => x.akhir).filter((v): v is number => v !== null);
    const avgNilai = akhirVals.length ? round1(akhirVals.reduce((a, b) => a + b, 0) / akhirVals.length) : null;
    const remidiCount = summaries.filter((x) => x.status === 'Remidi').length;
    const medStudents = visibleStudents.filter((st) => st.medis && st.medis.trim() && st.medis.trim() !== '-');
    return { avgAtt, totalSessions, avgNilai, remidiCount, medStudents };
  }, [db, visibleStudents, visibleClasses, activeMapel]);

  const todaySchedules = useMemo(() => {
    const allowedCls = new Set(visibleClasses.map((c) => c.id));
    return db.schedules
      .filter((sc) => {
        if (!allowedCls.has(sc.classId)) return false;
        if (sc.teacherId && activeTeacher.id && sc.teacherId !== activeTeacher.id) return false;
        if (activeMapel !== 'ALL' && sc.mapel && sc.mapel !== activeMapel) return false;
        return sc.hari === todayDay;
      })
      .sort((a, b) => (a.jamMulai || '').localeCompare(b.jamMulai || ''));
  }, [db.schedules, visibleClasses, activeTeacher.id, activeMapel, todayDay]);

  const kpis = [
    {
      label: 'Kelas Diampu',
      value: String(visibleClasses.length),
      detail: `${visibleTps.length} TP aktif`,
      icon: LayoutGrid,
      onClick: () => navigate('master', 'kelas'),
    },
    {
      label: 'Siswa Diajar',
      value: String(visibleStudents.length),
      detail: `${stats.medStudents.length} catatan medis`,
      icon: Users,
      onClick: () => navigate('master', 'siswa'),
    },
    {
      label: 'Rata Kehadiran',
      value: `${stats.avgAtt}%`,
      detail: `${stats.totalSessions} pertemuan`,
      icon: CalendarCheck,
      onClick: () => navigate('jurnal', 'rekap'),
    },
    {
      label: 'Rata Nilai Akhir',
      value: stats.avgNilai === null ? '-' : String(stats.avgNilai),
      detail: `KKTP ${kktp}`,
      icon: TrendingUp,
      onClick: () => navigate('penilaian', 'leger'),
    },
    {
      label: 'Siswa Remidi',
      value: String(stats.remidiCount),
      detail: `Nilai < ${kktp}`,
      icon: AlertTriangle,
      warn: stats.remidiCount > 0,
      onClick: () => navigate('penilaian', 'remedial'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Main Greeting & Primary Actions */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            {db.school.nama} · {db.settings.tahunAjaran} ({db.settings.semester}) · {mapelLabel}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Selamat Datang, {activeTeacher.nama}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Mengampu {visibleClasses.length} kelas dengan total {visibleStudents.length} peserta didik aktif.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('jurnal', 'absen')}
            className="btn-primary h-10 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Absensi Hari Ini</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('penilaian', 'leger')}
            className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Award className="w-4 h-4" />
            <span>Leger Rapor</span>
          </button>
        </div>
      </section>

      {/* Active Teacher & Subject Context Bar */}
      <section className="surface-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        <Field label="Guru Aktif">
          <select
            value={activeTeacher.id}
            onChange={(e) => selectTeacher(e.target.value)}
            className="field-input font-semibold"
          >
            {db.teachers.map((tc) => (
              <option key={tc.id} value={tc.id}>
                {tc.nama} ({tc.mapel || 'Penjas'})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mata Pelajaran">
          <select
            value={activeMapel}
            onChange={(e) => setActiveMapel(e.target.value)}
            className="field-input font-semibold"
          >
            <option value="ALL">Semua Mata Pelajaran</option>
            {mapelList.map((m) => (
              <option key={m} value={m}>
                {m}
                {m === activeTeacher.mapel ? ' (Utama)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2 lg:col-span-1 flex items-center justify-between py-2 px-3 rounded-lg bg-[var(--surface-subtle)] text-xs text-[var(--text-secondary)]">
          <span>
            NIP <span className="font-mono text-[var(--text-primary)]">{activeTeacher.nip}</span>
          </span>
          <span className="font-semibold text-[var(--accent-ink)] tabular-nums">{visibleTps.length} TP</span>
        </div>
      </section>

      {/* Full-width KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3" aria-label="Ringkasan Metrik">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="surface-card p-4 text-left hover:border-[var(--accent-ink)] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-medium text-[var(--text-muted)] truncate">{item.label}</span>
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    item.warn ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--text-muted)]'
                  }`}
                />
              </div>
              <div>
                <div
                  className={`text-2xl font-extrabold font-mono tabular-nums ${
                    item.warn ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {item.value}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">{item.detail}</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Schedule & Medical Alerts Split */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card flex flex-col">
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent-ink)]" />
              <span>Jadwal Hari Ini ({todayDay})</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('pengaturan', 'jadwal')}
              className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
            >
              Kelola jadwal
            </button>
          </div>
          <div className="p-2 flex-1">
            {todaySchedules.length > 0 ? (
              <div className="divide-y divide-[var(--border)]">
                {todaySchedules.map((sc) => (
                  <div key={sc.id} className="px-3 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        Kelas {className(sc.classId)}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono tabular-nums">
                        {sc.jamMulai}–{sc.jamSelesai}
                        <span className="font-sans"> · {sc.catatan || 'Pembelajaran'}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openClassIn(sc.classId, 'jurnal', 'absen')}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Mulai Absen</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title={`Tidak ada jadwal mengajar untuk hari ${todayDay}.`}
                action={
                  <button
                    type="button"
                    onClick={() => navigate('pengaturan', 'jadwal')}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Lihat Semua Jadwal
                  </button>
                }
              />
            )}
          </div>
        </div>

        <div className="surface-card flex flex-col">
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Catatan Medis Siswa</span>
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {stats.medStudents.length} siswa
            </span>
          </div>
          <div className="p-2 flex-1">
            {stats.medStudents.length > 0 ? (
              <div className="divide-y divide-[var(--border)]">
                {stats.medStudents.map((st) => (
                  <div key={st.id} className="px-3 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {st.nama} <span className="font-normal text-[var(--text-muted)]">· {className(st.classId)}</span>
                      </div>
                      <div className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-0.5 truncate">
                        {st.medis}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openClassIn(st.classId, 'master', 'siswa')}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Detail
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="Seluruh siswa yang Anda ajar tidak memiliki catatan medis khusus." />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
