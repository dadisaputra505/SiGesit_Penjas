import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, History, Save, Table } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ABSEN_META } from '../../lib/constants';
import {
  fmtDate,
  fmtShortDate,
  getAttendanceStats,
  sortedSessionsForClass,
  todayIso,
  uid,
} from '../../lib/calculations';
import { downloadExcel } from '../../lib/excel';
import { printReports } from '../../lib/printEngine';
import type { AbsenCode, AttendanceSession, DraftAbsen } from '../../types';
import { ActionToolbar, ClassSelect, EmptyState, Field, SectionHeader, SubTabs } from '../ui/Primitives';

const ABSEN_CODES = Object.keys(ABSEN_META) as AbsenCode[];

export function JurnalView() {
  const {
    db,
    updateDb,
    jurnalTab,
    setJurnalTab,
    visibleClasses,
    visibleTps,
    classId,
    setClassId,
    studentsByClass,
    className,
    activeTeacher,
    activeMapel,
    effectiveMapel,
    tpId,
    toast,
    askConfirm,
  } = useApp();

  const students = useMemo(() => studentsByClass(classId), [studentsByClass, classId]);
  const sessions = useMemo(() => sortedSessionsForClass(db, classId, activeMapel), [db, classId, activeMapel]);

  const buildFreshDraft = (cid: string): DraftAbsen => {
    const clsSessions = sortedSessionsForClass(db, cid, activeMapel);
    const nextNo = clsSessions.length ? Math.max(...clsSessions.map((s) => Number(s.meetingNo) || 0)) + 1 : 1;
    const records: Record<string, AbsenCode> = {};
    studentsByClass(cid).forEach((s) => {
      records[s.id] = 'H';
    });
    return {
      id: '',
      classId: cid,
      tpId: tpId || visibleTps[0]?.id || '',
      date: todayIso(),
      meetingNo: nextNo,
      materi: '',
      kegiatan: '',
      kendala: '',
      records,
    };
  };

  const [draft, setDraft] = useState<DraftAbsen>(() => buildFreshDraft(classId));

  useEffect(() => {
    if (draft.classId !== classId) {
      setDraft(buildFreshDraft(classId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const ensureRecord = (sid: string): AbsenCode => draft.records[sid] || 'H';

  const handleSave = () => {
    if (!classId) return toast('Pilih kelas terlebih dahulu.', 'warning');
    const records: Record<string, AbsenCode> = { ...draft.records };
    students.forEach((s) => {
      if (!records[s.id]) records[s.id] = 'H';
    });
    const payload: AttendanceSession = {
      id: draft.id || uid('abs'),
      classId,
      mapel: effectiveMapel,
      tpId: draft.tpId || '',
      date: draft.date || todayIso(),
      meetingNo: Math.max(1, Number(draft.meetingNo) || 1),
      materi: draft.materi.trim(),
      kegiatan: draft.kegiatan.trim(),
      kendala: draft.kendala.trim(),
      records,
    };
    updateDb((prev) => {
      const idx = prev.attendanceSessions.findIndex((x) => x.id === payload.id);
      if (idx >= 0) {
        const next = [...prev.attendanceSessions];
        next[idx] = payload;
        return { ...prev, attendanceSessions: next };
      }
      return { ...prev, attendanceSessions: [...prev.attendanceSessions, payload] };
    });
    toast(`Absensi & Jurnal Pertemuan ${payload.meetingNo} disimpan.`, 'success');
    const nextNo = payload.meetingNo + 1;
    const freshRecords: Record<string, AbsenCode> = {};
    students.forEach((s) => {
      freshRecords[s.id] = 'H';
    });
    setDraft({
      id: '',
      classId,
      tpId: draft.tpId,
      date: todayIso(),
      meetingNo: nextNo,
      materi: '',
      kegiatan: '',
      kendala: '',
      records: freshRecords,
    });
  };

  const tabs = (
    <SubTabs
      active={jurnalTab}
      onChange={(id) => setJurnalTab(id as any)}
      options={[
        { id: 'absen', label: 'Absensi & Jurnal Harian', icon: ClipboardCheck },
        { id: 'rekap', label: 'Matriks Kehadiran', icon: Table },
        { id: 'riwayat', label: 'Riwayat Jurnal', icon: History },
      ]}
    />
  );

  if (jurnalTab === 'rekap') {
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Matriks Rekap Kehadiran · Kelas ${className(classId)}`}
              description="Bobot hadir: H / BS / CD = 1 · S / I = 0,5 · A = 0"
              actions={
                <>
                  <ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />
                  <ActionToolbar
                    extra={
                      <button
                        type="button"
                        onClick={() => printReports.absenBlanko(db, activeTeacher, classId, activeMapel)}
                        className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Blanko Kosong
                      </button>
                    }
                    onExport={() => {
                      const headers = ['nama', 'jk', ...sessions.map((s) => `P${s.meetingNo}_${s.date}`), 'H', 'BS', 'CD', 'S', 'I', 'A', 'Persen'];
                      const rows = students.map((st) => {
                        const stat = getAttendanceStats(db, st.id, classId, activeMapel);
                        return [
                          st.nama,
                          st.jk,
                          ...sessions.map((s) => s.records?.[st.id] || '-'),
                          stat.counts.H,
                          stat.counts.BS,
                          stat.counts.CD,
                          stat.counts.S,
                          stat.counts.I,
                          stat.counts.A,
                          stat.pct ?? '',
                        ];
                      });
                      downloadExcel(`rekap_absen_${className(classId)}.xlsx`, headers, rows, 'Rekap Absen');
                    }}
                    onPrint={() => {
                      if (!classId) return toast('Pilih kelas terlebih dahulu.', 'warning');
                      printReports.absenRekap(db, activeTeacher, classId, activeMapel);
                    }}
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
                  {sessions.map((s) => (
                    <th key={s.id} className="px-2.5 py-3 text-center font-mono">
                      P{s.meetingNo}
                      <div className="text-[10px] font-normal text-[var(--text-muted)]">{fmtShortDate(s.date)}</div>
                    </th>
                  ))}
                  {ABSEN_CODES.map((c) => (
                    <th key={c} className="px-2 py-3 text-center">
                      {c}
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right">%</th>
                </tr>
              </thead>
              <tbody>
                {students.length > 0 ? (
                  students.map((st) => {
                    const stat = getAttendanceStats(db, st.id, classId, activeMapel);
                    return (
                      <tr key={st.id}>
                        <td className="px-5 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">{st.nama}</td>
                        {sessions.map((s) => {
                          const code = s.records?.[st.id];
                          return (
                            <td key={s.id} className="px-2.5 py-2.5 text-center font-mono text-xs">
                              {code ? (
                                <span className={`font-bold ${code === 'A' ? 'text-rose-600 dark:text-rose-400' : code === 'H' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--text-primary)]'}`}>
                                  {code}
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">-</span>
                              )}
                            </td>
                          );
                        })}
                        {ABSEN_CODES.map((c) => (
                          <td key={c} className="px-2 py-2.5 text-center font-mono tabular-nums text-[var(--text-secondary)]">
                            {stat.counts[c]}
                          </td>
                        ))}
                        <td className="px-5 py-2.5 text-right font-mono tabular-nums font-bold text-[var(--text-primary)]">
                          {stat.pct === null ? '-' : `${stat.pct}%`}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={sessions.length + 8}>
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

  if (jurnalTab === 'riwayat') {
    const rev = [...sessions].reverse();
    return (
      <div className="space-y-5">
        {tabs}
        <div className="surface-card overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <SectionHeader
              title={`Riwayat Jurnal KBM · Kelas ${className(classId)}`}
              description={`${rev.length} pertemuan tercatat`}
              actions={<ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />}
            />
          </div>
          {rev.length > 0 ? (
            <div className="divide-y divide-[var(--border)]">
              {rev.map((s) => {
                const tp = db.tps.find((t) => t.id === s.tpId);
                return (
                  <div key={s.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        Pertemuan {s.meetingNo}{' '}
                        <span className="font-normal text-[var(--text-muted)]">· {fmtDate(s.date)}</span>
                        {tp && <span className="font-normal text-[var(--accent-ink)]"> · {tp.kode}</span>}
                      </div>
                      <div className="flex items-center gap-3 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              id: s.id,
                              classId: s.classId,
                              tpId: s.tpId,
                              date: s.date,
                              meetingNo: s.meetingNo,
                              materi: s.materi,
                              kegiatan: s.kegiatan,
                              kendala: s.kendala,
                              records: { ...s.records },
                            });
                            setJurnalTab('absen');
                          }}
                          className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Hapus Jurnal', `Hapus Pertemuan ${s.meetingNo} (${fmtDate(s.date)})?`, () => {
                              updateDb((prev) => ({
                                ...prev,
                                attendanceSessions: prev.attendanceSessions.filter((x) => x.id !== s.id),
                              }));
                              toast('Sesi pertemuan dihapus.', 'info');
                            }, 'Hapus')
                          }
                          className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] space-y-1">
                      <div>
                        <strong className="text-[var(--text-primary)]">Materi:</strong> {s.materi || '-'}
                      </div>
                      <div>
                        <strong className="text-[var(--text-primary)]">Kegiatan:</strong> {s.kegiatan || '-'}
                      </div>
                      {s.kendala && s.kendala !== '-' && (
                        <div className="text-amber-700 dark:text-amber-400">
                          <strong>Kendala:</strong> {s.kendala}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Belum ada riwayat jurnal untuk kelas ini." />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {tabs}
      <div className="surface-card p-5 space-y-5">
        <SectionHeader
          title="Absensi Lapangan & Jurnal KBM"
          description={draft.id ? `Mengedit Pertemuan ${draft.meetingNo}` : `Sesi baru · Pertemuan ${draft.meetingNo}`}
          actions={
            <>
              <ClassSelect classes={visibleClasses} value={classId} onChange={setClassId} />
              {draft.id && (
                <button
                  type="button"
                  onClick={() => setDraft(buildFreshDraft(classId))}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  + Sesi Baru
                </button>
              )}
              <button
                type="button"
                onClick={() => printReports.absenBlanko(db, activeTeacher, classId, activeMapel)}
                className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Blanko Kosong
              </button>
            </>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Field label="Tanggal">
            <input
              type="date"
              value={draft.date}
              onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
              className="field-input font-mono"
            />
          </Field>
          <Field label="Pertemuan Ke-">
            <input
              type="number"
              min={1}
              value={draft.meetingNo}
              onChange={(e) => setDraft((d) => ({ ...d, meetingNo: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
              className="field-input font-mono tabular-nums"
            />
          </Field>
          <Field label={`Terkait TP (${activeMapel === 'ALL' ? 'Semua' : effectiveMapel})`}>
            <select
              value={draft.tpId}
              onChange={(e) => setDraft((d) => ({ ...d, tpId: e.target.value }))}
              className="field-input"
            >
              {visibleTps.length > 0 ? (
                visibleTps.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.kode} — {tp.elemen}
                  </option>
                ))
              ) : (
                <option value="">Umum</option>
              )}
            </select>
          </Field>
          <Field label="Materi Pokok">
            <input
              type="text"
              value={draft.materi}
              onChange={(e) => setDraft((d) => ({ ...d, materi: e.target.value }))}
              placeholder="Mis. Passing Bola Basket"
              className="field-input"
            />
          </Field>
          <Field label="Ringkasan Kegiatan">
            <input
              type="text"
              value={draft.kegiatan}
              onChange={(e) => setDraft((d) => ({ ...d, kegiatan: e.target.value }))}
              placeholder="Pemanasan, inti, pendinginan"
              className="field-input"
            />
          </Field>
          <Field label="Kendala / Catatan Medis">
            <input
              type="text"
              value={draft.kendala}
              onChange={(e) => setDraft((d) => ({ ...d, kendala: e.target.value }))}
              placeholder="Opsional"
              className="field-input"
            />
          </Field>
        </div>

        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)]">
            {ABSEN_CODES.map((k, idx) => (
              <span key={k}>
                {idx > 0 && ' · '}
                <strong className="text-[var(--text-primary)] font-mono">{k}</strong> {ABSEN_META[k].label}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const allH: Record<string, AbsenCode> = {};
                students.forEach((s) => {
                  allH[s.id] = 'H';
                });
                setDraft((d) => ({ ...d, records: allH }));
                toast('Semua siswa ditandai Hadir (H).', 'info');
              }}
              className="btn-secondary px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Hadir Semua
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Absensi & Jurnal</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto -mx-5 border-t border-[var(--border)]">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-5 py-3 text-left">Siswa</th>
                <th className="px-3 py-3 text-center">L/P</th>
                <th className="px-5 py-3 text-center">Status Kehadiran</th>
              </tr>
            </thead>
            <tbody>
              {students.length > 0 ? (
                students.map((st) => {
                  const cur = ensureRecord(st.id);
                  const hasMed = st.medis && st.medis.trim() && st.medis.trim() !== '-';
                  return (
                    <tr key={st.id}>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span className="font-semibold text-[var(--text-primary)]">{st.nama}</span>
                        {hasMed && (
                          <span className="ml-2 text-xs text-rose-600 dark:text-rose-400 font-medium">
                            {st.medis}
                          </span>
                        )}
                      </td>
                      <td className={`px-3 py-3 text-center font-semibold ${st.jk === 'P' ? 'text-pink-600 dark:text-pink-400' : 'text-sky-600 dark:text-sky-400'}`}>
                        {st.jk}
                      </td>
                      <td className="px-5 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex gap-1" role="group" aria-label={`Status kehadiran ${st.nama}`}>
                          {ABSEN_CODES.map((code) => {
                            const active = cur === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  setDraft((d) => ({
                                    ...d,
                                    records: { ...d.records, [st.id]: code },
                                  }))
                                }
                                className={`w-9 h-9 rounded-lg border text-xs font-bold font-mono transition-colors cursor-pointer ${
                                  active
                                    ? ABSEN_META[code].activeCls
                                    : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent-ink)]'
                                }`}
                                title={ABSEN_META[code].label}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={3}>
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
