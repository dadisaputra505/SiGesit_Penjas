import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Database,
  LogOut,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings,
  Sun,
  Timer,
  X,
  LayoutDashboard,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCloudSync } from '../context/CloudSyncContext';
import type { RouteId } from '../types';

const NAV_ITEMS: Array<{ id: RouteId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'master', label: 'Data Master', icon: Database },
  { id: 'perangkat', label: 'Perangkat Ajar', icon: BookOpenCheck },
  { id: 'jurnal', label: 'Absensi & Jurnal', icon: ClipboardCheck },
  { id: 'penilaian', label: 'Penilaian & Rapor', icon: Award },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

const ROUTE_TITLES: Record<RouteId, string> = {
  dashboard: 'Dashboard',
  master: 'Data Master',
  perangkat: 'Perangkat Ajar',
  jurnal: 'Absensi & Jurnal',
  penilaian: 'Penilaian & Rapor',
  pengaturan: 'Pengaturan',
};

export function Sidebar() {
  const {
    db,
    route,
    navigate,
    sidebarOpen,
    setSidebarOpen,
    activeTeacher,
    activeMapel,
    theme,
    toggleTheme,
    askConfirm,
    logout,
  } = useApp();

  const handleLogout = () => {
    askConfirm('Keluar dari Aplikasi', 'Apakah Anda yakin ingin keluar dari sesi admin?', logout, 'Keluar');
  };

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] flex flex-col border-r border-[var(--border)] transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ backgroundColor: 'var(--sidebar-bg)' }}
        aria-label="Navigasi Utama"
      >
        <div className="h-14 px-4 flex items-center justify-between gap-2 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/images/sigesit-logo.jpg"
              alt="Logo SiGesit Penjas"
              className="w-9 h-9 rounded-lg bg-white p-0.5 object-contain border border-[var(--border)] shrink-0"
            />
            <span className="font-extrabold text-sm text-[var(--text-primary)] tracking-tight whitespace-nowrap truncate">
              SiGesit Penjas
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            aria-label="Tutup menu navigasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full px-3 py-2.5 rounded-lg text-[13px] font-semibold flex items-center gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    : 'btn-ghost-nav'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border)] space-y-2.5 shrink-0">
          <div className="px-2.5 py-2 rounded-lg bg-[var(--surface-subtle)]">
            <div className="text-[11px] text-[var(--text-muted)] truncate">{db.school.nama}</div>
            <div className="text-xs font-bold text-[var(--text-primary)] truncate mt-0.5">{activeTeacher.nama}</div>
            <div className="text-[11px] text-[var(--accent-ink)] font-medium truncate">
              {activeMapel === 'ALL' ? 'Semua Mapel' : activeMapel}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 h-9 px-3 rounded-lg btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              aria-label={`Ubah ke mode ${theme === 'dark' ? 'terang' : 'gelap'}`}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 w-9 rounded-lg btn-secondary text-rose-600 dark:text-rose-400 hover:border-rose-400 inline-flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Keluar dari aplikasi"
              title="Keluar"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export function TopBar() {
  const { db, route, activeMapel, setSidebarOpen, theme, toggleTheme, backupJson, navigate } = useApp();
  const { user: cloudUser, status: cloudStatus } = useCloudSync();
  const cloudLabel = cloudUser
    ? cloudStatus === 'syncing' || cloudStatus === 'connecting'
      ? 'Sinkron...'
      : cloudStatus === 'conflict'
        ? 'Pilih Data'
        : cloudStatus === 'error'
          ? 'Sync Error'
          : 'Cloud Aktif'
    : 'Cloud';
  const cloudTone = cloudUser
    ? cloudStatus === 'conflict' || cloudStatus === 'error'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400'
    : '';
  return (
    <header
      className="h-14 sticky top-0 z-30 border-b border-[var(--border)] backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4"
      style={{ backgroundColor: 'var(--topbar-bg)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="lg:hidden w-9 h-9 rounded-lg btn-secondary inline-flex items-center justify-center shrink-0 cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0">
            {ROUTE_TITLES[route]}
          </span>
          <span className="hidden sm:inline text-[var(--border-strong)]" aria-hidden="true">/</span>
          <span className="hidden sm:inline text-xs text-[var(--text-muted)] truncate">
            {db.settings.tahunAjaran} · {db.settings.semester} · {activeMapel === 'ALL' ? 'Semua Mapel' : activeMapel}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('pengaturan', 'backup')}
          className="hidden sm:inline-flex btn-secondary h-9 px-3 rounded-lg text-xs font-semibold items-center gap-1.5 whitespace-nowrap cursor-pointer"
          title="Pengaturan Sinkronisasi Cloud Multi-Perangkat"
        >
          {cloudUser ? <Cloud className={`w-3.5 h-3.5 ${cloudTone}`} /> : <CloudOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
          <span className={cloudTone}>{cloudLabel}</span>
        </button>
        <button
          type="button"
          onClick={backupJson}
          className="hidden sm:inline-flex btn-secondary h-9 px-3 rounded-lg text-xs font-semibold items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Backup</span>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          className="w-9 h-9 rounded-lg btn-secondary inline-flex items-center justify-center shrink-0 cursor-pointer"
          aria-label="Ganti tema tampilan"
          title="Ganti tema"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
      <span>
        <strong className="font-semibold text-[var(--text-primary)]">SiGesit Penjas</strong> · Administrasi Guru Kurikulum Merdeka
      </span>
      <span>Oleh Ade Nuriana</span>
    </footer>
  );
}

export function StopwatchWidget() {
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [ms, setMs] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  const fmt = (val: number) => {
    const totalSec = Math.floor(val / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    const cs = String(Math.floor((val % 1000) / 10)).padStart(2, '0');
    return `${m}:${s}.${cs}`;
  };

  const beep = () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      window.setTimeout(() => {
        osc.stop();
        ctx.close();
      }, 100);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!running) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const delta = now - lastRef.current;
      lastRef.current = now;
      setMs((prev) => prev + delta);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [running]);

  const toggleRun = () => {
    if (!running) beep();
    setRunning((r) => !r);
  };

  const reset = () => {
    setRunning(false);
    setMs(0);
  };

  return (
    <div id="timer-widget" className="fixed bottom-4 right-4 z-30">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-10 px-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] shadow-lg text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--accent-ink)] transition-colors cursor-pointer"
          aria-label="Buka stopwatch lapangan"
        >
          <Timer className="w-4 h-4 text-[var(--accent-ink)]" />
          <span className="font-mono tabular-nums">{running || ms > 0 ? fmt(ms) : 'Stopwatch'}</span>
        </button>
      ) : (
        <div className="w-60 rounded-xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-xl p-4 space-y-3 modal-enter">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
              Stopwatch Lapangan
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Tutup stopwatch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-center font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)]">
            {fmt(ms)}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleRun}
              className={`flex-1 h-9 rounded-lg text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                running ? 'bg-amber-600 hover:bg-amber-700' : 'btn-primary'
              }`}
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Jeda' : 'Mulai'}</span>
            </button>
            <button
              type="button"
              onClick={reset}
              className="h-9 px-3 rounded-lg btn-secondary text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
              aria-label="Reset stopwatch"
              title="Reset"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  const tones = {
    success: 'bg-emerald-700 text-white border-emerald-600',
    warning: 'bg-amber-500 text-slate-950 border-amber-400',
    error: 'bg-rose-700 text-white border-rose-600',
    info: 'bg-slate-800 text-slate-50 border-slate-700',
  };
  return (
    <div id="toast-container" className="fixed top-[68px] right-4 z-[80] space-y-2 w-[calc(100vw-2rem)] max-w-xs pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`toast-enter pointer-events-auto px-3.5 py-2.5 rounded-lg border shadow-lg text-xs font-medium flex items-center justify-between gap-2 ${tones[t.type]}`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ModalFrame({
  title,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      id="modal-root"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal-enter w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden`}
      >
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal() {
  const { confirmState, closeConfirm } = useApp();
  if (!confirmState) return null;
  return (
    <ModalFrame title={confirmState.title} onClose={closeConfirm} maxWidth="max-w-md">
      <div className="space-y-5">
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{confirmState.message}</p>
        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <button type="button" onClick={closeConfirm} className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = confirmState.onConfirm;
              closeConfirm();
              fn();
            }}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            {confirmState.confirmLabel || 'Ya, Lanjutkan'}
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}
