export type ThemeMode = 'dark' | 'light';
export type RouteId = 'dashboard' | 'master' | 'perangkat' | 'jurnal' | 'penilaian' | 'pengaturan';
export type MasterTab = 'siswa' | 'kelas' | 'kelompok' | 'sarpras';
export type PerangkatTab = 'tp' | 'mapel' | 'profil' | 'materi' | 'poin' | 'ai';
export type JurnalTab = 'absen' | 'rekap' | 'riwayat';
export type PenilaianTab = 'keterampilan' | 'kebugaran' | 'pengetahuan' | 'sikap' | 'bentuk' | 'remedial' | 'leger';
export type PengaturanTab = 'kop' | 'guru' | 'jadwal' | 'nilai' | 'backup' | 'akun';

export type AbsenCode = 'H' | 'BS' | 'CD' | 'S' | 'I' | 'A';
export type Gender = 'L' | 'P';
export type AiDocType = 'modul' | 'cp' | 'tp' | 'atp' | 'analisis' | 'kktp';

export interface AdminAccount {
  email: string;
  passwordHash: string;
}

export interface SchoolInfo {
  instansi: string;
  cabangDinas: string;
  nama: string;
  alamat: string;
  kota: string;
  tanggalCetak: string;
  kepsekNama: string;
  kepsekNip: string;
  logo: string;
}

export interface GradeWeights {
  keterampilan: number;
  kebugaran: number;
  pengetahuan: number;
  sikap: number;
  kehadiran: number;
}

export interface AppSettings {
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  kktp: number;
  weights: GradeWeights;
  lastBackupAt: string;
}

export interface Teacher {
  id: string;
  nama: string;
  nip: string;
  mapel: string;
  classIds: string[];
  aktif: boolean;
}

export interface ScheduleItem {
  id: string;
  hari: string;
  jamMulai: string;
  jamSelesai: string;
  classId: string;
  teacherId?: string;
  mapel?: string;
  catatan: string;
}

export interface ClassRoom {
  id: string;
  nama: string;
  fase: string;
  waliKelas: string;
}

export interface Student {
  id: string;
  classId: string;
  nisn: string;
  nama: string;
  jk: Gender;
  tb: number | '';
  bb: number | '';
  medis: string;
}

export interface ProfilDimension {
  id: string;
  nama: string;
  deskripsi: string;
}

export interface TpItem {
  id: string;
  kode: string;
  mapel: string;
  fase: string;
  elemen: string;
  cp?: string;
  tp: string;
  atp?: string;
  kktp: number;
  profilIds?: string[];
}

export interface CustomMaterial {
  id: string;
  mapel: string;
  fase: string;
  judul: string;
  tpKode: string;
  desc: string;
}

export interface CustomPoint {
  id: string;
  nama: string;
  mapel: string;
  bobot: number;
}

export interface CustomPointScore {
  id: string;
  studentId: string;
  classId: string;
  pointId: string;
  score: number | '';
  note: string;
}

export interface AiDocument {
  id: string;
  title: string;
  fase: string;
  elemen: string;
  topik: string;
  type: AiDocType;
  source: string;
  createdAt: string;
  content: string;
}

export interface GroupBucket {
  id: string;
  name: string;
  memberIds: string[];
}

export interface GroupSet {
  id: string;
  classId: string;
  tpId: string;
  name: string;
  method: string;
  createdAt: string;
  items: GroupBucket[];
}

export interface SarprasItem {
  id: string;
  nama: string;
  kategori: string;
  jumlah: number;
  baik: number;
  rusak: number;
  ket: string;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  mapel?: string;
  tpId: string;
  date: string;
  meetingNo: number;
  materi: string;
  kegiatan: string;
  kendala: string;
  records: Record<string, AbsenCode>;
}

export interface KeterampilanGrade {
  id: string;
  studentId: string;
  classId: string;
  tpId: string;
  rubricKey: string;
  criteria: Array<number | null>;
  score: number | null;
  note: string;
}

export interface KebugaranGrade {
  id: string;
  studentId: string;
  classId: string;
  lari60?: string;
  gantung?: string;
  baring?: string;
  loncat?: string;
  lariJauh?: string;
}

export interface PengetahuanGrade {
  id: string;
  studentId: string;
  classId: string;
  mapel?: string;
  [key: string]: string | number | undefined;
}

export interface SikapGrade {
  id: string;
  studentId: string;
  classId: string;
  tpId: string;
  formKey?: string;
  criteria: Array<number | null>;
  score: number | null;
  note: string;
}

export interface RemedialGrade {
  id: string;
  studentId: string;
  classId: string;
  mapel?: string;
  score: number | '';
  note: string;
}

export interface KeterampilanFormDef {
  key: string;
  label: string;
  criteria: string[];
  builtin?: boolean;
}

export interface PengetahuanFormDef {
  key: string;
  label: string;
  builtin?: boolean;
}

export interface SikapFormDef {
  key: string;
  label: string;
  items: string[];
  builtin?: boolean;
}

export interface AssessmentFormsConfig {
  keterampilan: KeterampilanFormDef[];
  pengetahuan: PengetahuanFormDef[];
  sikap: SikapFormDef[];
  builtinOverrides: {
    keterampilan: Record<string, { label?: string; criteria?: string[] }>;
    pengetahuan: Record<string, { label?: string }>;
    sikap: Record<string, { label?: string }>;
  };
  deletedBuiltins: {
    keterampilan: string[];
    pengetahuan: string[];
    sikap: string[];
  };
}

export interface Database {
  admin: AdminAccount;
  school: SchoolInfo;
  subjects: string[];
  customRubrics: Record<string, string[]>;
  customSikapItems: string[];
  assessmentForms: AssessmentFormsConfig;
  profilDimensions: ProfilDimension[];
  teachers: Teacher[];
  settings: AppSettings;
  schedules: ScheduleItem[];
  classes: ClassRoom[];
  students: Student[];
  tps: TpItem[];
  customMaterials: CustomMaterial[];
  customPoints: CustomPoint[];
  customPointScores: CustomPointScore[];
  aiDocs: AiDocument[];
  groups: GroupSet[];
  sarpras: SarprasItem[];
  attendanceSessions: AttendanceSession[];
  grades: {
    keterampilan: KeterampilanGrade[];
    kebugaran: KebugaranGrade[];
    pengetahuan: PengetahuanGrade[];
    sikap: SikapGrade[];
    remedial: RemedialGrade[];
  };
}

export interface DraftAbsen {
  id: string;
  classId: string;
  tpId: string;
  date: string;
  meetingNo: number;
  materi: string;
  kegiatan: string;
  kendala: string;
  records: Record<string, AbsenCode>;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
}
