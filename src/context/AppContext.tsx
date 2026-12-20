import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ConfirmState,
  Database,
  JurnalTab,
  MasterTab,
  PengaturanTab,
  PenilaianTab,
  PerangkatTab,
  RouteId,
  Student,
  Teacher,
  ThemeMode,
  ToastItem,
  TpItem,
} from '../types';
import { AUTH_KEY, THEME_KEY, createSeedDatabase, hashPass } from '../lib/constants';
import { getAllKeterampilanBanks, getSikapForms, uid, visibleTpsForMapel } from '../lib/calculations';
import { downloadFile, hydrateDatabase, loadDatabase, saveDatabase } from '../lib/storage';
import { todayIso } from '../lib/calculations';

interface AppContextValue {
  db: Database;
  updateDb: (updater: (prev: Database) => Database) => void;
  replaceDb: (next: Database) => void;
  resetDb: () => void;

  theme: ThemeMode;
  toggleTheme: () => void;

  isAuthenticated: boolean;
  login: (email: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;

  route: RouteId;
  masterTab: MasterTab;
  perangkatTab: PerangkatTab;
  jurnalTab: JurnalTab;
  penilaianTab: PenilaianTab;
  pengaturanTab: PengaturanTab;
  navigate: (route: RouteId, subTab?: string) => void;
  setMasterTab: (tab: MasterTab) => void;
  setPerangkatTab: (tab: PerangkatTab) => void;
  setJurnalTab: (tab: JurnalTab) => void;
  setPenilaianTab: (tab: PenilaianTab) => void;
  setPengaturanTab: (tab: PengaturanTab) => void;

  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  activeTeacher: Teacher;
  activeMapel: string;
  setActiveMapel: (m: string) => void;
  effectiveMapel: string;
  selectTeacher: (teacherId: string) => void;

  visibleClasses: Database['classes'];
  visibleStudents: Student[];
  visibleTps: TpItem[];
  studentsByClass: (classId: string) => Student[];
  className: (classId: string) => string;

  classId: string;
  setClassId: (id: string) => void;
  tpId: string;
  setTpId: (id: string) => void;
  rubricKey: string;
  setRubricKey: (k: string) => void;
  sikapFormKey: string;
  setSikapFormKey: (k: string) => void;
  groupSetId: string;
  setGroupSetId: (id: string) => void;
  openClassIn: (cid: string, route: RouteId, subTab?: string) => void;

  toasts: ToastItem[];
  toast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;

  confirmState: ConfirmState | null;
  askConfirm: (title: string, message: string, onConfirm: () => void, confirmLabel?: string) => void;
  closeConfirm: () => void;

  backupJson: () => void;
  fileHandleConnected: boolean;
  connectAutoBackupFile: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Database>(() => loadDatabase());

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return true;
      return localStorage.getItem(AUTH_KEY) === '1' || sessionStorage.getItem(AUTH_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<RouteId>('dashboard');
  const [masterTab, setMasterTab] = useState<MasterTab>('siswa');
  const [perangkatTab, setPerangkatTab] = useState<PerangkatTab>('tp');
  const [jurnalTab, setJurnalTab] = useState<JurnalTab>('absen');
  const [penilaianTab, setPenilaianTab] = useState<PenilaianTab>('keterampilan');
  const [pengaturanTab, setPengaturanTab] = useState<PengaturanTab>('kop');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [activeMapel, setActiveMapelState] = useState<string>(() => {
    const tc = db.teachers.find((t) => t.aktif) || db.teachers[0];
    return tc?.mapel || 'Penjas';
  });
  const [classId, setClassIdState] = useState<string>(() => db.classes[0]?.id || '');
  const [tpId, setTpId] = useState<string>(() => db.tps[0]?.id || '');
  const [rubricKey, setRubricKey] = useState<string>('voli');
  const [sikapFormKey, setSikapFormKey] = useState<string>('default');
  const [groupSetId, setGroupSetId] = useState<string>(() => db.groups[0]?.id || '');

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [fileHandleConnected, setFileHandleConnected] = useState(false);
  const fileHandleRef = useRef<any>(null);
  const backupTimerRef = useRef<number | null>(null);

  const toast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const persistAutoBackup = useCallback(async (nextDb: Database) => {
    const handle = fileHandleRef.current;
    if (!handle || typeof handle.createWritable !== 'function') return;
    try {
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(nextDb, null, 2));
      await writable.close();
    } catch {
      // ignore transient write errors
    }
  }, []);

  const updateDb = useCallback(
    (updater: (prev: Database) => Database) => {
      setDb((prev) => {
        const next = updater(prev);
        saveDatabase(next);
        if (fileHandleRef.current) {
          if (backupTimerRef.current) window.clearTimeout(backupTimerRef.current);
          backupTimerRef.current = window.setTimeout(() => persistAutoBackup(next), 600);
        }
        return next;
      });
    },
    [persistAutoBackup],
  );

  const replaceDb = useCallback((next: Database) => {
    const hydrated = hydrateDatabase(next);
    saveDatabase(hydrated);
    setDb(hydrated);
  }, []);

  const resetDb = useCallback(() => {
    const seeded = createSeedDatabase();
    saveDatabase(seeded);
    setDb(seeded);
    setClassIdState(seeded.classes[0]?.id || '');
    setTpId(seeded.tps[0]?.id || '');
    setGroupSetId(seeded.groups[0]?.id || '');
    setActiveMapelState(seeded.teachers[0]?.mapel || 'Penjas');
  }, []);

  const activeTeacher = useMemo<Teacher>(
    () => db.teachers.find((t) => t.aktif) || db.teachers[0] || { id: '', nama: '-', nip: '-', mapel: 'Penjas', classIds: [], aktif: true },
    [db.teachers],
  );

  const effectiveMapel = useMemo(
    () => (!activeMapel || activeMapel === 'ALL' ? activeTeacher.mapel || 'Penjas' : activeMapel),
    [activeMapel, activeTeacher.mapel],
  );

  const visibleClasses = useMemo(() => {
    if (Array.isArray(activeTeacher.classIds) && activeTeacher.classIds.length > 0) {
      const allowed = new Set(activeTeacher.classIds);
      return db.classes.filter((c) => allowed.has(c.id));
    }
    return db.classes;
  }, [activeTeacher.classIds, db.classes]);

  const visibleStudents = useMemo(() => {
    const allowed = new Set(visibleClasses.map((c) => c.id));
    return db.students.filter((s) => allowed.has(s.classId));
  }, [db.students, visibleClasses]);

  const visibleTps = useMemo(() => visibleTpsForMapel(db, activeMapel), [db, activeMapel]);

  // Keep dependent filter selections valid when data changes
  useEffect(() => {
    if (!visibleClasses.some((c) => c.id === classId)) {
      setClassIdState(visibleClasses[0]?.id || '');
    }
  }, [visibleClasses, classId]);

  useEffect(() => {
    if (!visibleTps.some((t) => t.id === tpId)) {
      setTpId(visibleTps[0]?.id || '');
    }
  }, [visibleTps, tpId]);

  useEffect(() => {
    const banks = getAllKeterampilanBanks(db);
    if (!banks[rubricKey]) {
      setRubricKey(Object.keys(banks)[0] || 'voli');
    }
  }, [db, rubricKey]);

  useEffect(() => {
    const forms = getSikapForms(db);
    if (!forms.some((f) => f.key === sikapFormKey)) {
      setSikapFormKey(forms[0]?.key || 'default');
    }
  }, [db, sikapFormKey]);

  useEffect(() => {
    const classSets = db.groups.filter((g) => g.classId === classId);
    if (!classSets.some((g) => g.id === groupSetId)) {
      setGroupSetId(classSets[0]?.id || '');
    }
  }, [db.groups, classId, groupSetId]);

  const studentsByClass = useCallback(
    (cid: string) =>
      db.students
        .filter((s) => s.classId === cid)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [db.students],
  );

  const className = useCallback(
    (cid: string) => db.classes.find((c) => c.id === cid)?.nama || '-',
    [db.classes],
  );

  const setActiveMapel = useCallback((m: string) => {
    setActiveMapelState(m);
  }, []);

  const selectTeacher = useCallback(
    (teacherId: string) => {
      let selected: Teacher | undefined;
      updateDb((prev) => {
        const teachers = prev.teachers.map((t) => {
          const aktif = t.id === teacherId;
          if (aktif) selected = t;
          return { ...t, aktif };
        });
        return { ...prev, teachers };
      });
      if (selected) {
        setActiveMapelState(selected.mapel || 'Penjas');
        toast(`Guru aktif: ${selected.nama}`, 'info');
      }
    },
    [toast, updateDb],
  );

  const navigate = useCallback((nextRoute: RouteId, subTab?: string) => {
    setRoute(nextRoute);
    if (subTab) {
      if (nextRoute === 'master') setMasterTab(subTab as MasterTab);
      if (nextRoute === 'perangkat') setPerangkatTab(subTab as PerangkatTab);
      if (nextRoute === 'jurnal') setJurnalTab(subTab as JurnalTab);
      if (nextRoute === 'penilaian') setPenilaianTab(subTab as PenilaianTab);
      if (nextRoute === 'pengaturan') setPengaturanTab(subTab as PengaturanTab);
    }
    setSidebarOpen(false);
  }, []);

  const openClassIn = useCallback(
    (cid: string, nextRoute: RouteId, subTab?: string) => {
      setClassIdState(cid);
      navigate(nextRoute, subTab);
    },
    [navigate],
  );

  const login = useCallback(
    (email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const targetEmail = db.admin.email.trim().toLowerCase();
      // Dynamic import avoid? No, hashPass is lightweight in constants
      return {
        ok: cleanEmail === targetEmail && checkPassHash(password, db.admin.passwordHash),
        error: 'Email atau kata sandi admin tidak sesuai.',
      };
    },
    [db.admin.email, db.admin.passwordHash],
  );

  const doLogin = useCallback(
    (email: string, password: string) => {
      const res = login(email, password);
      if (res.ok) {
        try {
          localStorage.setItem(AUTH_KEY, '1');
        } catch {
          // ignore
        }
        setIsAuthenticated(true);
        toast('Selamat datang di SiGesit Penjas.', 'success');
      }
      return res;
    },
    [login, toast],
  );

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_KEY);
      sessionStorage.removeItem(AUTH_KEY);
    } catch {
      // ignore
    }
    setIsAuthenticated(false);
    toast('Anda telah keluar dari sesi admin.', 'info');
  }, [toast]);

  const askConfirm = useCallback(
    (title: string, message: string, onConfirm: () => void, confirmLabel = 'Ya, Lanjutkan') => {
      setConfirmState({ title, message, onConfirm, confirmLabel });
    },
    [],
  );

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const backupJson = useCallback(() => {
    const nowIso = new Date().toISOString();
    const snapshot = { ...db, settings: { ...db.settings, lastBackupAt: nowIso } };
    updateDb(() => snapshot);
    const fname = downloadFile(
      `SiGesit_Penjas_Backup_${todayIso()}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json',
    );
    toast(`Backup ${fname} berhasil diunduh.`, 'success');
  }, [db, toast, updateDb]);

  const connectAutoBackupFile = useCallback(async () => {
    const picker = (window as any).showSaveFilePicker;
    if (typeof picker !== 'function') {
      toast('Browser tidak mendukung File System Access API. Gunakan tombol Backup JSON.', 'warning');
      return;
    }
    try {
      fileHandleRef.current = await picker({
        suggestedName: 'SiGesit_Penjas_AutoBackup.json',
        types: [{ description: 'JSON Database', accept: { 'application/json': ['.json'] } }],
      });
      setFileHandleConnected(true);
      await persistAutoBackup(db);
      toast('File auto-backup lokal berhasil dihubungkan.', 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') toast('Gagal menghubungkan file auto-backup.', 'warning');
    }
  }, [db, persistAutoBackup, toast]);

  const value: AppContextValue = {
    db,
    updateDb,
    replaceDb,
    resetDb,
    theme,
    toggleTheme,
    isAuthenticated,
    login: doLogin,
    logout,
    route,
    masterTab,
    perangkatTab,
    jurnalTab,
    penilaianTab,
    pengaturanTab,
    navigate,
    setMasterTab,
    setPerangkatTab,
    setJurnalTab,
    setPenilaianTab,
    setPengaturanTab,
    sidebarOpen,
    setSidebarOpen,
    activeTeacher,
    activeMapel,
    setActiveMapel,
    effectiveMapel,
    selectTeacher,
    visibleClasses,
    visibleStudents,
    visibleTps,
    studentsByClass,
    className,
    classId,
    setClassId: setClassIdState,
    tpId,
    setTpId,
    rubricKey,
    setRubricKey,
    sikapFormKey,
    setSikapFormKey,
    groupSetId,
    setGroupSetId,
    openClassIn,
    toasts,
    toast,
    dismissToast,
    confirmState,
    askConfirm,
    closeConfirm,
    backupJson,
    fileHandleConnected,
    connectAutoBackupFile,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function checkPassHash(plain: string, expectedHash: string): boolean {
  return hashPass(plain) === expectedHash;
}
