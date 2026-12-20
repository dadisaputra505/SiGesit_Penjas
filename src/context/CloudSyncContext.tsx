import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db as firestore, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeSectionHashes,
  fetchCloudWorkspace,
  mergeCloudIntoDatabase,
  pushAllWorkspace,
  pushChangedWorkspace,
  type CloudWorkspaceResult,
} from '../lib/cloudSync';
import { useApp } from './AppContext';

export type CloudStatus = 'offline' | 'connecting' | 'synced' | 'syncing' | 'conflict' | 'error';

const LINKED_UID_KEY = 'sigesit_cloud_linked_uid';
const DEVICE_TAG_KEY = 'sigesit_cloud_device_tag';

function getOrCreateDeviceTag(): string {
  try {
    const existing = sessionStorage.getItem(DEVICE_TAG_KEY);
    if (existing) return existing;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const tag = `${isMobile ? 'HP' : 'Desktop'}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(DEVICE_TAG_KEY, tag);
    return tag;
  } catch {
    return `Dev-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function formatCloudErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Quota exceeded')) {
    return 'Kuota harian database cloud tercapai. Akan direset besok (00:00 waktu Pasifik).';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('PERMISSION_DENIED')) {
    return 'Izin akses cloud ditolak. Pastikan Anda login dengan akun Google terverifikasi.';
  }
  if (raw.includes('the client is offline')) {
    return 'Perangkat sedang offline. Data tetap aman tersimpan secara lokal.';
  }
  return 'Gagal menyinkronkan ke cloud. Data tetap aman secara lokal.';
}

interface CloudSyncContextValue {
  authReady: boolean;
  user: User | null;
  status: CloudStatus;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  hasConflict: boolean;
  connectGoogle: () => Promise<void>;
  disconnectGoogle: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
  pushToCloud: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

export function CloudSyncProvider({ children }: { children: React.ReactNode }) {
  const { db, replaceDb, toast } = useApp();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<CloudStatus>('offline');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingCloud, setPendingCloud] = useState<CloudWorkspaceResult | null>(null);

  const deviceTagRef = useRef<string>(getOrCreateDeviceTag());
  const dbRef = useRef(db);
  dbRef.current = db;

  const existingDocsRef = useRef<Set<string>>(new Set());
  const lastHashesRef = useRef<Record<string, string> | null>(null);
  const isApplyingRemoteRef = useRef(false);
  const syncReadyRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  const metaCacheRef = useRef<Record<string, unknown> | null>(null);

  // Track auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        syncReadyRef.current = false;
        existingDocsRef.current = new Set();
        lastHashesRef.current = null;
        setPendingCloud(null);
        setStatus('offline');
        setErrorMessage(null);
      }
    });
    return unsubscribe;
  }, []);

  // Initial sync handshake when user signs in
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;

    const init = async () => {
      setStatus('connecting');
      setErrorMessage(null);
      syncReadyRef.current = false;

      try {
        const cloud = await fetchCloudWorkspace(uid);
        if (cancelled) return;
        existingDocsRef.current = cloud.existingDocs;
        metaCacheRef.current = cloud.meta;

        if (!cloud.hasMeta && cloud.existingDocs.size === 0) {
          // Brand-new cloud account: upload local data once as initial cloud backup
          setStatus('syncing');
          const nextExisting = await pushAllWorkspace(uid, dbRef.current, deviceTagRef.current, cloud.existingDocs);
          if (cancelled) return;
          existingDocsRef.current = nextExisting;
          lastHashesRef.current = computeSectionHashes(dbRef.current);
          syncReadyRef.current = true;
          try {
            localStorage.setItem(LINKED_UID_KEY, uid);
          } catch {
            // ignore
          }
          setLastSyncedAt(new Date().toISOString());
          setStatus('synced');
          toast('Data lokal berhasil diunggah ke cloud.', 'success');
          return;
        }

        const linkedUid = (() => {
          try {
            return localStorage.getItem(LINKED_UID_KEY);
          } catch {
            return null;
          }
        })();

        if (linkedUid === uid) {
          // Already linked on this device: pull latest cloud snapshot seamlessly
          const merged = mergeCloudIntoDatabase(dbRef.current, cloud.meta, cloud.sections);
          isApplyingRemoteRef.current = true;
          replaceDb(merged);
          lastHashesRef.current = computeSectionHashes(merged);
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 150);
          syncReadyRef.current = true;
          setLastSyncedAt(new Date().toISOString());
          setStatus('synced');
        } else {
          // First time linking this device to an existing cloud workspace: ask user safely
          setPendingCloud(cloud);
          setStatus('conflict');
        }
      } catch (err) {
        if (cancelled) return;
        const msg = formatCloudErrorMessage(err);
        setErrorMessage(msg);
        setStatus('error');
        toast(msg, 'warning');
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, replaceDb, toast]);

  // Live onSnapshot listeners once workspace is linked and ready
  useEffect(() => {
    if (!authReady || !user || status === 'conflict' || status === 'connecting' || status === 'offline') return;
    if (!syncReadyRef.current) return;

    const uid = user.uid;
    const metaRef = doc(firestore, 'users', uid, 'workspace', 'meta');
    const sectionsQuery = query(
      collection(firestore, 'users', uid, 'sections'),
      where('ownerId', '==', uid),
      limit(30),
    );

    const unsubMeta = onSnapshot(
      metaRef,
      (snap) => {
        if (!snap.exists() || snap.metadata.hasPendingWrites) return;
        const data = snap.data() as Record<string, unknown>;
        existingDocsRef.current.add('meta');
        if (data.updatedByDevice === deviceTagRef.current) return;
        metaCacheRef.current = data;
        const merged = mergeCloudIntoDatabase(dbRef.current, data, {});
        const nextHash = computeSectionHashes(merged).meta;
        if (lastHashesRef.current?.meta === nextHash) return;
        isApplyingRemoteRef.current = true;
        replaceDb(merged);
        if (lastHashesRef.current) lastHashesRef.current.meta = nextHash;
        window.setTimeout(() => {
          isApplyingRemoteRef.current = false;
        }, 150);
        setLastSyncedAt(new Date().toISOString());
        setStatus('synced');
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/workspace/meta`);
        } catch (wrapped) {
          setErrorMessage(formatCloudErrorMessage(wrapped));
          setStatus('error');
        }
      },
    );

    const unsubSections = onSnapshot(
      sectionsQuery,
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const incomingSections: Record<string, Array<Record<string, unknown>>> = {};
        let hasRemoteUpdate = false;

        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') return;
          const docId = change.doc.id;
          existingDocsRef.current.add(docId);
          const data = change.doc.data() as Record<string, unknown>;
          if (data.updatedByDevice === deviceTagRef.current) return;
          if (Array.isArray(data.items)) {
            incomingSections[docId] = data.items as Array<Record<string, unknown>>;
            hasRemoteUpdate = true;
          }
        });

        if (!hasRemoteUpdate) return;
        const merged = mergeCloudIntoDatabase(dbRef.current, null, incomingSections);
        const newHashes = computeSectionHashes(merged);
        const prevHashes = lastHashesRef.current || {};
        const actuallyDifferent = Object.keys(incomingSections).some((k) => newHashes[k] !== prevHashes[k]);
        if (!actuallyDifferent) return;

        isApplyingRemoteRef.current = true;
        replaceDb(merged);
        lastHashesRef.current = newHashes;
        window.setTimeout(() => {
          isApplyingRemoteRef.current = false;
        }, 150);
        setLastSyncedAt(new Date().toISOString());
        setStatus('synced');
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/sections`);
        } catch (wrapped) {
          setErrorMessage(formatCloudErrorMessage(wrapped));
          setStatus('error');
        }
      },
    );

    return () => {
      unsubMeta();
      unsubSections();
    };
  }, [authReady, user, status, replaceDb]);

  // Debounced push of changed sections only (>= 1.5s debounce, skips no-op writes)
  useEffect(() => {
    if (!authReady || !user || !syncReadyRef.current || isApplyingRemoteRef.current || pendingCloud) return;
    if (!lastHashesRef.current) return;

    const currentHashes = computeSectionHashes(db);
    const prevHashes = lastHashesRef.current;
    const changedKeys = Object.keys(currentHashes).filter((k) => currentHashes[k] !== prevHashes[k]);
    if (changedKeys.length === 0) return;

    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(async () => {
      if (!syncReadyRef.current || isApplyingRemoteRef.current) return;
      setStatus('syncing');
      try {
        const nextExisting = await pushChangedWorkspace(
          user.uid,
          dbRef.current,
          deviceTagRef.current,
          changedKeys,
          existingDocsRef.current,
        );
        existingDocsRef.current = nextExisting;
        const afterHashes = computeSectionHashes(dbRef.current);
        changedKeys.forEach((k) => {
          if (lastHashesRef.current) lastHashesRef.current[k] = afterHashes[k];
        });
        setErrorMessage(null);
        setLastSyncedAt(new Date().toISOString());
        setStatus('synced');
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setErrorMessage(msg);
        setStatus('error');
      }
    }, 1500);

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [db, authReady, user, pendingCloud]);

  const connectGoogle = useCallback(async () => {
    try {
      setErrorMessage(null);
      await signInWithPopup(auth, googleProvider);
      toast('Berhasil masuk dengan akun Google.', 'success');
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return;
      }
      const msg = formatCloudErrorMessage(err);
      setErrorMessage(msg);
      toast(msg, 'error');
    }
  }, [toast]);

  const disconnectGoogle = useCallback(async () => {
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    syncReadyRef.current = false;
    try {
      localStorage.removeItem(LINKED_UID_KEY);
    } catch {
      // ignore
    }
    await signOut(auth);
    toast('Sinkronisasi cloud diputus. Data lokal tetap tersimpan.', 'info');
  }, [toast]);

  const pullFromCloud = useCallback(async () => {
    if (!user) return;
    setStatus('connecting');
    setErrorMessage(null);
    try {
      const cloud = pendingCloud || (await fetchCloudWorkspace(user.uid));
      existingDocsRef.current = cloud.existingDocs;
      metaCacheRef.current = cloud.meta;
      const merged = mergeCloudIntoDatabase(dbRef.current, cloud.meta, cloud.sections);
      isApplyingRemoteRef.current = true;
      replaceDb(merged);
      lastHashesRef.current = computeSectionHashes(merged);
      window.setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 150);
      setPendingCloud(null);
      syncReadyRef.current = true;
      try {
        localStorage.setItem(LINKED_UID_KEY, user.uid);
      } catch {
        // ignore
      }
      setLastSyncedAt(new Date().toISOString());
      setStatus('synced');
      toast('Data terbaru berhasil ditarik dari cloud.', 'success');
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setErrorMessage(msg);
      setStatus('error');
      toast(msg, 'error');
    }
  }, [user, pendingCloud, replaceDb, toast]);

  const pushToCloud = useCallback(async () => {
    if (!user) return;
    setStatus('syncing');
    setErrorMessage(null);
    try {
      const nextExisting = await pushAllWorkspace(user.uid, dbRef.current, deviceTagRef.current, existingDocsRef.current);
      existingDocsRef.current = nextExisting;
      lastHashesRef.current = computeSectionHashes(dbRef.current);
      setPendingCloud(null);
      syncReadyRef.current = true;
      try {
        localStorage.setItem(LINKED_UID_KEY, user.uid);
      } catch {
        // ignore
      }
      setLastSyncedAt(new Date().toISOString());
      setStatus('synced');
      toast('Seluruh data lokal berhasil diunggah ke cloud.', 'success');
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setErrorMessage(msg);
      setStatus('error');
      toast(msg, 'error');
    }
  }, [user, toast]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    if (pendingCloud) return;
    const currentHashes = computeSectionHashes(dbRef.current);
    const prevHashes = lastHashesRef.current;
    if (!prevHashes) {
      await pushToCloud();
      return;
    }
    const changedKeys = Object.keys(currentHashes).filter((k) => currentHashes[k] !== prevHashes[k]);
    if (changedKeys.length === 0) {
      await pullFromCloud();
      return;
    }
    setStatus('syncing');
    try {
      const nextExisting = await pushChangedWorkspace(
        user.uid,
        dbRef.current,
        deviceTagRef.current,
        changedKeys,
        existingDocsRef.current,
      );
      existingDocsRef.current = nextExisting;
      const afterHashes = computeSectionHashes(dbRef.current);
      changedKeys.forEach((k) => {
        if (lastHashesRef.current) lastHashesRef.current[k] = afterHashes[k];
      });
      setLastSyncedAt(new Date().toISOString());
      setStatus('synced');
      toast('Sinkronisasi cloud selesai.', 'success');
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setErrorMessage(msg);
      setStatus('error');
      toast(msg, 'error');
    }
  }, [user, pendingCloud, pushToCloud, pullFromCloud, toast]);

  return (
    <CloudSyncContext.Provider
      value={{
        authReady,
        user,
        status,
        lastSyncedAt,
        errorMessage,
        hasConflict: Boolean(pendingCloud),
        connectGoogle,
        disconnectGoogle,
        pullFromCloud,
        pushToCloud,
        syncNow,
      }}
    >
      {children}
    </CloudSyncContext.Provider>
  );
}

export function useCloudSync(): CloudSyncContextValue {
  const ctx = useContext(CloudSyncContext);
  if (!ctx) throw new Error('useCloudSync must be used inside CloudSyncProvider');
  return ctx;
}
