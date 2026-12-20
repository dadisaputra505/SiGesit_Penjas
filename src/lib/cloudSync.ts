import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { Database } from '../types';
import { db as firestore, OperationType, handleFirestoreError } from './firebase';
import { hydrateDatabase } from './storage';

export const SYNC_SECTIONS = [
  'teachers',
  'classes',
  'students',
  'sarpras',
  'schedules',
  'tps',
  'profilDimensions',
  'customMaterials',
  'customPoints',
  'customPointScores',
  'groups',
  'attendanceSessions',
  'gradesKeterampilan',
  'gradesKebugaran',
  'gradesPengetahuan',
  'gradesSikap',
  'gradesRemedial',
  'aiDocs',
] as const;

export type SyncSectionId = (typeof SYNC_SECTIONS)[number];

const MAX_LIST_ITEMS = 2000;
const MAX_SECTION_BYTES = 880_000;

/**
 * Recursively remove `undefined` values so Firestore writes never fail on optional TS fields.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function buildMetaPayload(localDb: Database, uid: string, deviceTag: string) {
  const school = {
    instansi: clampStr(localDb.school.instansi, 200),
    cabangDinas: clampStr(localDb.school.cabangDinas, 200),
    nama: clampStr(localDb.school.nama, 200),
    alamat: clampStr(localDb.school.alamat, 300),
    kota: clampStr(localDb.school.kota, 120),
    kepsekNama: clampStr(localDb.school.kepsekNama, 160),
    kepsekNip: clampStr(localDb.school.kepsekNip, 80),
    tanggalCetak: clampStr(localDb.school.tanggalCetak, 32),
  };

  const settings = {
    tahunAjaran: clampStr(localDb.settings.tahunAjaran, 40),
    semester: localDb.settings.semester === 'Genap' ? ('Genap' as const) : ('Ganjil' as const),
    kktp: clampNum(localDb.settings.kktp, 0, 100, 75),
    weights: {
      keterampilan: clampNum(localDb.settings.weights.keterampilan, 0, 100, 35),
      kebugaran: clampNum(localDb.settings.weights.kebugaran, 0, 100, 20),
      pengetahuan: clampNum(localDb.settings.weights.pengetahuan, 0, 100, 20),
      sikap: clampNum(localDb.settings.weights.sikap, 0, 100, 15),
      kehadiran: clampNum(localDb.settings.weights.kehadiran, 0, 100, 10),
    },
  };

  const mapelList = (Array.isArray(localDb.subjects) ? localDb.subjects : [])
    .map((m) => String(m ?? '').trim())
    .filter(Boolean)
    .slice(0, 40);

  const customSikapItems = (Array.isArray(localDb.customSikapItems) ? localDb.customSikapItems : [])
    .map((s) => String(s ?? '').trim())
    .filter(Boolean)
    .slice(0, 30);

  return {
    ownerId: uid,
    schemaVersion: 1,
    school,
    settings,
    mapelList,
    customRubrics: stripUndefined(localDb.customRubrics || {}),
    customSikapItems,
    assessmentForms: stripUndefined(localDb.assessmentForms),
    updatedByDevice: clampStr(deviceTag, 80),
  };
}

export function extractSectionItems(localDb: Database, sectionId: SyncSectionId): Array<Record<string, unknown>> {
  let raw: unknown[] = [];
  switch (sectionId) {
    case 'teachers':
      raw = localDb.teachers;
      break;
    case 'classes':
      raw = localDb.classes;
      break;
    case 'students':
      raw = localDb.students;
      break;
    case 'sarpras':
      raw = localDb.sarpras;
      break;
    case 'schedules':
      raw = localDb.schedules;
      break;
    case 'tps':
      raw = localDb.tps;
      break;
    case 'profilDimensions':
      raw = localDb.profilDimensions;
      break;
    case 'customMaterials':
      raw = localDb.customMaterials;
      break;
    case 'customPoints':
      raw = localDb.customPoints;
      break;
    case 'customPointScores':
      raw = localDb.customPointScores;
      break;
    case 'groups':
      raw = localDb.groups;
      break;
    case 'attendanceSessions':
      raw = localDb.attendanceSessions;
      break;
    case 'gradesKeterampilan':
      raw = localDb.grades.keterampilan;
      break;
    case 'gradesKebugaran':
      raw = localDb.grades.kebugaran;
      break;
    case 'gradesPengetahuan':
      raw = localDb.grades.pengetahuan;
      break;
    case 'gradesSikap':
      raw = localDb.grades.sikap;
      break;
    case 'gradesRemedial':
      raw = localDb.grades.remedial;
      break;
    case 'aiDocs':
      raw = localDb.aiDocs;
      break;
  }
  const safe = Array.isArray(raw) ? raw.slice(0, MAX_LIST_ITEMS) : [];
  return stripUndefined(safe) as Array<Record<string, unknown>>;
}

export function computeSectionHashes(localDb: Database): Record<string, string> {
  const hashes: Record<string, string> = {};
  const metaComparable = {
    school: {
      instansi: localDb.school.instansi,
      cabangDinas: localDb.school.cabangDinas,
      nama: localDb.school.nama,
      alamat: localDb.school.alamat,
      kota: localDb.school.kota,
      kepsekNama: localDb.school.kepsekNama,
      kepsekNip: localDb.school.kepsekNip,
      tanggalCetak: localDb.school.tanggalCetak,
    },
    settings: {
      tahunAjaran: localDb.settings.tahunAjaran,
      semester: localDb.settings.semester,
      kktp: localDb.settings.kktp,
      weights: localDb.settings.weights,
    },
    subjects: localDb.subjects,
    customRubrics: localDb.customRubrics,
    customSikapItems: localDb.customSikapItems,
    assessmentForms: localDb.assessmentForms,
  };
  hashes.meta = JSON.stringify(metaComparable);
  for (const sec of SYNC_SECTIONS) {
    hashes[sec] = JSON.stringify(extractSectionItems(localDb, sec));
  }
  return hashes;
}

export function mergeCloudIntoDatabase(
  baseLocal: Database,
  metaData: Record<string, unknown> | null,
  sectionsMap: Record<string, Array<Record<string, unknown>>>,
): Database {
  const next: Database = structuredClone(baseLocal);

  if (metaData) {
    const cloudSchool = (metaData.school || {}) as Record<string, unknown>;
    next.school = {
      ...next.school,
      instansi: String(cloudSchool.instansi ?? next.school.instansi),
      cabangDinas: String(cloudSchool.cabangDinas ?? next.school.cabangDinas),
      nama: String(cloudSchool.nama ?? next.school.nama),
      alamat: String(cloudSchool.alamat ?? next.school.alamat),
      kota: String(cloudSchool.kota ?? next.school.kota),
      kepsekNama: String(cloudSchool.kepsekNama ?? next.school.kepsekNama),
      kepsekNip: String(cloudSchool.kepsekNip ?? next.school.kepsekNip),
      tanggalCetak: String(cloudSchool.tanggalCetak ?? next.school.tanggalCetak),
      // Keep local base64 logo on device to avoid exceeding Firestore 1MB document limit
      logo: baseLocal.school.logo,
    };

    const cloudSettings = (metaData.settings || {}) as Record<string, unknown>;
    const cloudWeights = (cloudSettings.weights || {}) as Record<string, unknown>;
    next.settings = {
      ...next.settings,
      tahunAjaran: String(cloudSettings.tahunAjaran ?? next.settings.tahunAjaran),
      semester: cloudSettings.semester === 'Genap' ? 'Genap' : 'Ganjil',
      kktp: Number.isFinite(Number(cloudSettings.kktp)) ? Number(cloudSettings.kktp) : next.settings.kktp,
      weights: {
        keterampilan: Number.isFinite(Number(cloudWeights.keterampilan)) ? Number(cloudWeights.keterampilan) : next.settings.weights.keterampilan,
        kebugaran: Number.isFinite(Number(cloudWeights.kebugaran)) ? Number(cloudWeights.kebugaran) : next.settings.weights.kebugaran,
        pengetahuan: Number.isFinite(Number(cloudWeights.pengetahuan)) ? Number(cloudWeights.pengetahuan) : next.settings.weights.pengetahuan,
        sikap: Number.isFinite(Number(cloudWeights.sikap)) ? Number(cloudWeights.sikap) : next.settings.weights.sikap,
        kehadiran: Number.isFinite(Number(cloudWeights.kehadiran)) ? Number(cloudWeights.kehadiran) : next.settings.weights.kehadiran,
      },
    };

    if (Array.isArray(metaData.mapelList)) {
      next.subjects = metaData.mapelList.map((x) => String(x));
    }
    if (metaData.customRubrics && typeof metaData.customRubrics === 'object') {
      next.customRubrics = metaData.customRubrics as Database['customRubrics'];
    }
    if (Array.isArray(metaData.customSikapItems)) {
      next.customSikapItems = metaData.customSikapItems.map((x) => String(x));
    }
    if (metaData.assessmentForms && typeof metaData.assessmentForms === 'object') {
      next.assessmentForms = metaData.assessmentForms as Database['assessmentForms'];
    }
  }

  for (const [sec, items] of Object.entries(sectionsMap)) {
    if (!Array.isArray(items)) continue;
    switch (sec as SyncSectionId) {
      case 'teachers':
        next.teachers = items as unknown as Database['teachers'];
        break;
      case 'classes':
        next.classes = items as unknown as Database['classes'];
        break;
      case 'students':
        next.students = items as unknown as Database['students'];
        break;
      case 'sarpras':
        next.sarpras = items as unknown as Database['sarpras'];
        break;
      case 'schedules':
        next.schedules = items as unknown as Database['schedules'];
        break;
      case 'tps':
        next.tps = items as unknown as Database['tps'];
        break;
      case 'profilDimensions':
        next.profilDimensions = items as unknown as Database['profilDimensions'];
        break;
      case 'customMaterials':
        next.customMaterials = items as unknown as Database['customMaterials'];
        break;
      case 'customPoints':
        next.customPoints = items as unknown as Database['customPoints'];
        break;
      case 'customPointScores':
        next.customPointScores = items as unknown as Database['customPointScores'];
        break;
      case 'groups':
        next.groups = items as unknown as Database['groups'];
        break;
      case 'attendanceSessions':
        next.attendanceSessions = items as unknown as Database['attendanceSessions'];
        break;
      case 'gradesKeterampilan':
        next.grades.keterampilan = items as unknown as Database['grades']['keterampilan'];
        break;
      case 'gradesKebugaran':
        next.grades.kebugaran = items as unknown as Database['grades']['kebugaran'];
        break;
      case 'gradesPengetahuan':
        next.grades.pengetahuan = items as unknown as Database['grades']['pengetahuan'];
        break;
      case 'gradesSikap':
        next.grades.sikap = items as unknown as Database['grades']['sikap'];
        break;
      case 'gradesRemedial':
        next.grades.remedial = items as unknown as Database['grades']['remedial'];
        break;
      case 'aiDocs':
        next.aiDocs = items as unknown as Database['aiDocs'];
        break;
    }
  }

  return hydrateDatabase(next);
}

export interface CloudWorkspaceResult {
  hasMeta: boolean;
  meta: Record<string, unknown> | null;
  sections: Record<string, Array<Record<string, unknown>>>;
  existingDocs: Set<string>;
}

export async function fetchCloudWorkspace(uid: string): Promise<CloudWorkspaceResult> {
  const metaPath = `users/${uid}/workspace/meta`;
  const sectionsPath = `users/${uid}/sections`;

  let hasMeta = false;
  let meta: Record<string, unknown> | null = null;
  const existingDocs = new Set<string>();
  const sections: Record<string, Array<Record<string, unknown>>> = {};

  try {
    const metaSnap = await getDoc(doc(firestore, 'users', uid, 'workspace', 'meta'));
    if (metaSnap.exists()) {
      hasMeta = true;
      meta = metaSnap.data() as Record<string, unknown>;
      existingDocs.add('meta');
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, metaPath);
  }

  try {
    const q = query(
      collection(firestore, 'users', uid, 'sections'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      existingDocs.add(docSnap.id);
      if (Array.isArray(data.items)) {
        sections[docSnap.id] = data.items as Array<Record<string, unknown>>;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, sectionsPath);
  }

  return { hasMeta, meta, sections, existingDocs };
}

export async function pushAllWorkspace(
  uid: string,
  localDb: Database,
  deviceTag: string,
  existingDocs: Set<string>,
): Promise<Set<string>> {
  const nextExisting = new Set(existingDocs);
  const batch = writeBatch(firestore);
  const metaRef = doc(firestore, 'users', uid, 'workspace', 'meta');
  const metaPayload = buildMetaPayload(localDb, uid, deviceTag);

  if (nextExisting.has('meta')) {
    const { ownerId: _o, ...metaUpdates } = metaPayload;
    batch.update(metaRef, { ...metaUpdates, updatedAt: serverTimestamp() });
  } else {
    batch.set(metaRef, { ...metaPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    nextExisting.add('meta');
  }

  for (const sec of SYNC_SECTIONS) {
    const items = extractSectionItems(localDb, sec);
    const approxBytes = new Blob([JSON.stringify(items)]).size;
    if (approxBytes > MAX_SECTION_BYTES) {
      throw new Error(`Bagian "${sec}" melebihi batas ukuran aman cloud (1 MB).`);
    }
    const ref = doc(firestore, 'users', uid, 'sections', sec);
    if (nextExisting.has(sec)) {
      batch.update(ref, {
        items,
        itemCount: items.length,
        updatedByDevice: clampStr(deviceTag, 80),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        ownerId: uid,
        section: sec,
        items,
        itemCount: items.length,
        updatedByDevice: clampStr(deviceTag, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      nextExisting.add(sec);
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
  return nextExisting;
}

export async function pushChangedWorkspace(
  uid: string,
  localDb: Database,
  deviceTag: string,
  changedKeys: string[],
  existingDocs: Set<string>,
): Promise<Set<string>> {
  const nextExisting = new Set(existingDocs);

  for (const key of changedKeys) {
    if (key === 'meta') {
      const ref = doc(firestore, 'users', uid, 'workspace', 'meta');
      const payload = buildMetaPayload(localDb, uid, deviceTag);
      const path = `users/${uid}/workspace/meta`;
      try {
        if (nextExisting.has('meta')) {
          const { ownerId: _o, ...metaUpdates } = payload;
          await updateDoc(ref, { ...metaUpdates, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          nextExisting.add('meta');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else if ((SYNC_SECTIONS as readonly string[]).includes(key)) {
      const sec = key as SyncSectionId;
      const items = extractSectionItems(localDb, sec);
      const approxBytes = new Blob([JSON.stringify(items)]).size;
      if (approxBytes > MAX_SECTION_BYTES) {
        throw new Error(`Bagian "${sec}" melebihi batas ukuran aman cloud (1 MB).`);
      }
      const ref = doc(firestore, 'users', uid, 'sections', sec);
      const path = `users/${uid}/sections/${sec}`;
      try {
        if (nextExisting.has(sec)) {
          await updateDoc(ref, {
            items,
            itemCount: items.length,
            updatedByDevice: clampStr(deviceTag, 80),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            section: sec,
            items,
            itemCount: items.length,
            updatedByDevice: clampStr(deviceTag, 80),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          nextExisting.add(sec);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  }

  return nextExisting;
}
