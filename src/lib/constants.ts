import type { AbsenCode, Database, GradeWeights, ProfilDimension } from '../types';

export const STORAGE_KEY = 'sigesit_Penjas_db_v7';
export const AUTH_KEY = 'sigesit_Penjas_auth_v1';
export const THEME_KEY = 'sigesit_Penjas_theme';
export const PASS_SALT = 'sg_penjas_v7_salt_2026';

export const FASE_LIST = ['A', 'B', 'C', 'D', 'E', 'F'];
export const DAYS_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export const DEFAULT_WEIGHTS: GradeWeights = {
  keterampilan: 35,
  kebugaran: 20,
  pengetahuan: 20,
  sikap: 15,
  kehadiran: 10,
};

export const DEFAULT_MAPEL_LIST = [
  'Penjas',
  'PJOK',
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'IPA/IPAS',
  'IPS',
  'PKN',
  'PAI',
  'Informatika',
  'Seni Budaya',
  'Kejuruan',
];

export const DEFAULT_SIKAP_ITEMS = ['Sportivitas', 'Disiplin', 'Kerja Sama', 'Keselamatan'];

export const DEFAULT_PROFIL_DIMENSIONS: ProfilDimension[] = [
  { id: 'dim_1', nama: 'Keimanan & Ketakwaan', deskripsi: 'Beriman, bertakwa kepada Tuhan YME, dan berakhlak mulia.' },
  { id: 'dim_2', nama: 'Kewargaan', deskripsi: 'Cinta tanah air, menghargai keberagaman, dan taat aturan.' },
  { id: 'dim_3', nama: 'Penalaran Kritis', deskripsi: 'Mampu menganalisis informasi, strategi, dan mengambil keputusan tepat.' },
  { id: 'dim_4', nama: 'Kreativitas', deskripsi: 'Menghasilkan gagasan dan modifikasi gerak yang orisinal.' },
  { id: 'dim_5', nama: 'Kolaborasi', deskripsi: 'Bekerja sama secara efektif dan sportif dalam tim.' },
  { id: 'dim_6', nama: 'Kemandirian', deskripsi: 'Bertanggung jawab atas proses dan hasil belajar diri sendiri.' },
  { id: 'dim_7', nama: 'Kesehatan', deskripsi: 'Menjaga kebugaran jasmani, kesehatan mental, dan keselamatan diri.' },
  { id: 'dim_8', nama: 'Komunikasi', deskripsi: 'Menyampaikan ide dan umpan balik secara santun dan jelas.' },
];

export const ABSEN_META: Record<
  AbsenCode,
  { label: string; weight: number; tone: string; activeCls: string }
> = {
  H: {
    label: 'Hadir',
    weight: 1,
    tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
    activeCls: 'bg-emerald-600 text-white border-emerald-700',
  },
  BS: {
    label: 'Tanpa Baju OR',
    weight: 1,
    tone: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
    activeCls: 'bg-amber-500 text-slate-950 border-amber-600',
  },
  CD: {
    label: 'Cedera',
    weight: 1,
    tone: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800',
    activeCls: 'bg-sky-600 text-white border-sky-700',
  },
  S: {
    label: 'Sakit',
    weight: 0.5,
    tone: 'text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800',
    activeCls: 'bg-violet-600 text-white border-violet-700',
  },
  I: {
    label: 'Izin',
    weight: 0.5,
    tone: 'text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200 dark:border-cyan-800',
    activeCls: 'bg-cyan-600 text-white border-cyan-700',
  },
  A: {
    label: 'Alpa',
    weight: 0,
    tone: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
    activeCls: 'bg-rose-600 text-white border-rose-700',
  },
};

export const GROUP_METHODS: Record<string, { label: string; desc: string }> = {
  gender_mix: { label: 'Campur L/P Merata', desc: 'Putra dan Putri dibagi merata ke setiap kelompok.' },
  gender_sep: { label: 'Pisah Putra & Putri', desc: 'Membentuk kelompok khusus Putra dan kelompok khusus Putri.' },
  gender_sep_bal: { label: 'Pisah L/P (Seimbang)', desc: 'Pisah Putra & Putri sekaligus menyeimbangkan nilai akhir.' },
  balanced_score: { label: 'Seimbang Nilai (Snake)', desc: 'Membagi siswa merata berdasarkan peringkat nilai akhir.' },
  random_by_score: { label: 'Acak Berdasar Nilai (Tier)', desc: 'Mengacak siswa di tiap tingkatan nilai lalu menyebarnya merata agar adil & acak.' },
  group_by_score: { label: 'Kelompok Tingkat Nilai (Homogen)', desc: 'Mengelompokkan siswa dengan rentang nilai setara (cocok untuk diferensiasi/remedial).' },
  score_remedial_mix: { label: 'Tutor Sebaya (Tuntas + Remidi)', desc: 'Memasangkan siswa Tuntas (≥ KKTP) dengan siswa Remidi (< KKTP) di tiap kelompok.' },
  by_keterampilan: { label: 'Seimbang Nilai Keterampilan', desc: 'Membagi siswa merata berdasarkan nilai praktik keterampilan.' },
  by_kebugaran: { label: 'Seimbang Kebugaran (TKJI)', desc: 'Membagi siswa merata berdasarkan skor tes kebugaran jasmani.' },
  by_imt: { label: 'Seimbang Postur (TB / IMT)', desc: 'Membagi siswa merata berdasarkan tinggi badan.' },
  by_absen_az: { label: 'Urut Abjad Nama (A–Z)', desc: 'Membagi siswa secara berurutan berdasarkan abjad nama.' },
  random: { label: 'Acak Total', desc: 'Mengacak seluruh siswa secara bebas ke dalam kelompok.' },
  only_L: { label: 'Khusus Putra (L)', desc: 'Hanya membagi peserta didik laki-laki.' },
  only_P: { label: 'Khusus Putri (P)', desc: 'Hanya membagi peserta didik perempuan.' },
};

export const QUICK_GROUP_FILTERS: Record<string, string> = {
  __SHUFFLE_SCORE__: 'Acak Berdasar Nilai (Tier Acak)',
  __SORT_SCORE_DESC__: 'Urut Nilai Akhir (Tertinggi → Terendah)',
  __SORT_SCORE_ASC__: 'Urut Nilai Akhir (Terendah → Tertinggi)',
  __FILTER_REMIDI__: 'Khusus Siswa Remidi (< KKTP)',
  __FILTER_TUNTAS__: 'Khusus Siswa Tuntas (≥ KKTP)',
  __FILTER_L__: 'Khusus Putra (L)',
  __FILTER_P__: 'Khusus Putri (P)',
  __SHUFFLE_ALL__: 'Acak Urutan Semua Siswa',
};

export const RUBRIC_BANKS: Record<string, { label: string; criteria: string[] }> = {
  voli: { label: 'Bola Voli', criteria: ['Servis', 'Passing Bawah', 'Passing Atas', 'Kerja Sama'] },
  basket: { label: 'Bola Basket', criteria: ['Dribbling', 'Passing', 'Shooting', 'Sportivitas'] },
  futsal: { label: 'Futsal / Sepak', criteria: ['Kontrol Bola', 'Passing', 'Dribbling', 'Posisi'] },
  atletik: { label: 'Atletik', criteria: ['Start', 'Teknik Gerak', 'Koordinasi', 'Finish'] },
  senam: { label: 'Senam Lantai', criteria: ['Awalan', 'Sikap Tubuh', 'Pendaratan', 'Keselamatan'] },
  umum: { label: 'Umum / Lain', criteria: ['Persiapan', 'Pelaksanaan', 'Hasil Gerak', 'Sikap'] },
};

export const TKJI_NORMA_ROWS = [
  { test: 'Lari 60m (detik)', L: '≤7.2 | 7.3–8.3 | 8.4–9.6 | 9.7–11.0 | >11.0', P: '≤8.4 | 8.5–9.8 | 9.9–11.4 | 11.5–13.4 | >13.4' },
  { test: 'Pull Up (L) / Gantung (P)', L: '≥16 | 11–15 | 6–10 | 2–5 | 0–1', P: '≥40 | 20–39 | 8–19 | 2–7 | 0–1' },
  { test: 'Sit Up 60 dtk (kali)', L: '≥38 | 28–37 | 19–27 | 8–18 | 0–7', P: '≥28 | 20–27 | 10–19 | 3–9 | 0–2' },
  { test: 'Loncat Tegak (cm)', L: '≥66 | 53–65 | 42–52 | 31–41 | <31', P: '≥50 | 39–49 | 30–38 | 21–29 | <21' },
  { test: 'Lari Jauh (menit)', L: '≤3.3 | 3.4–4.4 | 4.5–5.6 | 5.7–7.1 | >7.1', P: '≤3.8 | 3.9–4.9 | 5.0–6.2 | 6.3–7.6 | >7.6' },
];

export function defaultLogoDataUri(): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
    '<path d="M60 6 L108 24 V60 C108 88 86 106 60 114 C34 106 12 88 12 60 V24 Z" fill="#083344" stroke="#0891b2" stroke-width="5"/>' +
    '<circle cx="60" cy="48" r="18" fill="#22d3ee" stroke="#ecfeff" stroke-width="3"/>' +
    '<path d="M45 86 L60 66 L75 86" fill="none" stroke="#ecfeff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<text x="60" y="102" font-family="Arial,sans-serif" font-size="11" font-weight="bold" fill="#a5f3fc" text-anchor="middle">Penjas</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function hashPass(plain: string): string {
  const s = `${PASS_SALT}::${String(plain ?? '')}`;
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x9e3779b9 >>> 0;
  for (let r = 0; r < 8; r++) {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i) ^ (r * 31);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c + ((h1 >>> 16) & 0xff);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
  }
  return 'h1$' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function createSeedDatabase(): Database {
  return {
    admin: {
      email: 'admin@smkn1tambaksari.sch.id',
      passwordHash: hashPass('admin123'),
    },
    school: {
      instansi: 'DINAS PENDIDIKAN PROVINSI JAWA BARAT',
      cabangDinas: 'CABANG DINAS PENDIDIKAN WILAYAH XIII',
      nama: 'SMKN 1 TAMBAKSARI',
      alamat: 'Kec. Tambaksari, Kab. Ciamis, Jawa Barat',
      kota: 'Ciamis',
      tanggalCetak: '2026-12-20',
      kepsekNama: 'Drs. H. Rahmat Hidayat, M.Pd.',
      kepsekNip: '19680412 199503 1 002',
      logo: '',
    },
    subjects: [...DEFAULT_MAPEL_LIST],
    customRubrics: {},
    customSikapItems: [...DEFAULT_SIKAP_ITEMS],
    assessmentForms: {
      keterampilan: [],
      pengetahuan: [],
      sikap: [],
      builtinOverrides: { keterampilan: {}, pengetahuan: {}, sikap: {} },
      deletedBuiltins: { keterampilan: [], pengetahuan: [], sikap: [] },
    },
    profilDimensions: DEFAULT_PROFIL_DIMENSIONS.map((d) => ({ ...d })),
    teachers: [
      { id: 't_1', nama: 'Ade Nuriana, S.Pd.', nip: '19910514 201903 1 008', mapel: 'Penjas', classIds: [], aktif: true },
    ],
    settings: {
      tahunAjaran: '2026/2027',
      semester: 'Ganjil',
      kktp: 75,
      weights: { ...DEFAULT_WEIGHTS },
      lastBackupAt: '2026-12-20T03:15:07.423Z',
    },
    schedules: [
      { id: 'sch_mxurevqi_q1ywi', hari: 'Selasa', jamMulai: '06:30', jamSelesai: '10:00', classId: 'cls_mxur684j_42ug8', catatan: 'Lapangan' },
    ],
    classes: [
      { id: 'cls_mxur684j_42ug8', nama: 'XI APHP', fase: 'F', waliKelas: 'Eka H Lestari' },
    ],
    students: [
      { id: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', nisn: '0084512001', nama: 'Salsabila', jk: 'P', tb: 155, bb: 45, medis: '-' },
      { id: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', nisn: '0084512002', nama: 'Reni', jk: 'P', tb: 165, bb: 50, medis: '-' },
      { id: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', nisn: '0084512003', nama: 'Sasqia', jk: 'P', tb: 162, bb: 48, medis: '-' },
      { id: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', nisn: '0084512004', nama: 'Ahmad', jk: 'L', tb: 163, bb: 52, medis: '-' },
    ],
    tps: [
      { id: 'tp_mxurcpw5_pk4kj', kode: 'TP.F.1', mapel: 'Penjas', fase: 'F', elemen: 'Terampil Bergerak', tp: 'Peserta didik mampu memahami dan mempraktikkan Bola Voli secara efektif, aman, dan sportif.', kktp: 75 },
      { id: 'tp_mxurlx7c_v63cs', kode: 'TP.E.2', mapel: 'Penjas', fase: 'E', elemen: 'Keterampilan Gerak', tp: 'Peserta didik mampu mempraktikkan variasi keterampilan gerak spesifik Bola Voli dalam latihan terstruktur maupun permainan modifikasi.', kktp: 75 },
      { id: 'tp_mxus4try_rq9pj', kode: 'TP.E.3', mapel: 'Penjas', fase: 'E', elemen: 'Belajar melalui gerak', tp: 'Mampu melakukan modifikasi permainan serta berbagai konsep gerak secara terkoordinasi.', kktp: 75 },
    ],
    customMaterials: [],
    customPoints: [],
    customPointScores: [],
    aiDocs: [
      {
        id: 'doc_mxurdqgz_ypucm',
        title: 'KKTP Penjas — Bola Voli',
        fase: 'F',
        elemen: 'Terampil Bergerak',
        topik: 'Bola Voli',
        type: 'kktp',
        source: 'Template Kurikulum Merdeka',
        createdAt: '2026-12-20',
        content: 'KRITERIA KETERCAPAIAN TUJUAN PEMBELAJARAN (KKTP)\nSatuan Pendidikan : SMKN 1 TAMBAKSARI\nGuru Penyusun     : Ade Nuriana, S.Pd.\nFase / Elemen     : Fase F / Terampil Bergerak\nTopik / Materi    : Bola Voli\nKKTP              : 75\n==================================================\n\nInterval Kriteria Ketuntasan (KKTP 75):\n• 0–49  : Belum Berkembang (Remedial penuh & pendampingan teknik dasar)\n• 50–74 : Mulai Berkembang (Remedial pada indikator yang belum tuntas)\n• 75–85 : Cakap / Tuntas (Mampu mempraktikkan gerak dengan koordinasi baik)\n• 86–100: Sangat Mahir (Pengayaan taktik & tutor sebaya)',
      },
      {
        id: 'doc_mxurdbj8_ab6rm',
        title: 'ANALISIS Penjas — Bola Voli',
        fase: 'F',
        elemen: 'Terampil Bergerak',
        topik: 'Bola Voli',
        type: 'analisis',
        source: 'Template Kurikulum Merdeka',
        createdAt: '2026-12-20',
        content: 'ANALISIS TUJUAN PEMBELAJARAN\nSatuan Pendidikan : SMKN 1 TAMBAKSARI\nGuru Penyusun     : Ade Nuriana, S.Pd.\nFase / Elemen     : Fase F / Terampil Bergerak\nTopik / Materi    : Bola Voli\nKKTP              : 75\n==================================================\n\n• Kompetensi Utama: Memahami, menerapkan, dan mengevaluasi keterampilan gerak spesifik Bola Voli.\n• Konten Esensial: Teknik dasar, koordinasi, keselamatan berolahraga, dan nilai sportivitas.\n• Asesmen Diagnostik: Tes praktik awal & identifikasi catatan medis siswa.\n• Diferensiasi: Penyesuaian jarak/tempo/intensitas bagi siswa pemula maupun kondisi medis khusus.',
      },
      {
        id: 'doc_mxurd0ks_3p8kh',
        title: 'ATP Penjas — Bola Voli',
        fase: 'F',
        elemen: 'Terampil Bergerak',
        topik: 'Bola Voli',
        type: 'atp',
        source: 'Template Kurikulum Merdeka',
        createdAt: '2026-12-20',
        content: 'ALUR TUJUAN PEMBELAJARAN (ATP)\nSatuan Pendidikan : SMKN 1 TAMBAKSARI\nGuru Penyusun     : Ade Nuriana, S.Pd.\nFase / Elemen     : Fase F / Terampil Bergerak\nTopik / Materi    : Bola Voli\nKKTP              : 75\n==================================================\n\nPertemuan 1: Orientasi konsep, pemanasan dinamis, & pengenalan gerak dasar Bola Voli (2 JP).\nPertemuan 2: Drill kombinasi teknik & umpan balik antar-teman (2 JP).\nPertemuan 3: Aplikasi dalam permainan yang dimodifikasi & observasi sikap (2 JP).\nPertemuan 4: Asesmen sumatif praktik, refleksi, & program remedial/pengayaan (2 JP).',
      },
      {
        id: 'doc_mxurcp4a_9k3t8',
        title: 'TP Penjas — Bola Voli',
        fase: 'F',
        elemen: 'Terampil Bergerak',
        topik: 'Bola Voli',
        type: 'tp',
        source: 'Template Kurikulum Merdeka',
        createdAt: '2026-12-20',
        content: 'TUJUAN PEMBELAJARAN (TP)\nSatuan Pendidikan : SMKN 1 TAMBAKSARI\nGuru Penyusun     : Ade Nuriana, S.Pd.\nFase / Elemen     : Fase F / Terampil Bergerak\nTopik / Materi    : Bola Voli\nKKTP              : 75\n==================================================\n\n1. TP.F.1: Peserta didik mampu menjelaskan konsep dan aturan keselamatan gerak pada aktivitas Bola Voli.\n2. TP.F.2: Peserta didik mampu mempraktikkan variasi keterampilan gerak spesifik Bola Voli dalam latihan terstruktur maupun permainan modifikasi.\n3. TP.F.3: Peserta didik menunjukkan sikap sportivitas, kerja sama, dan disiplin selama pembelajaran Bola Voli.',
      },
      {
        id: 'doc_mxurc73c_hulwi',
        title: 'CP Penjas — Bola Voli',
        fase: 'F',
        elemen: 'Terampil Bergerak',
        topik: 'Bola Voli',
        type: 'cp',
        source: 'Template Kurikulum Merdeka',
        createdAt: '2026-12-20',
        content: 'CAPAIAN PEMBELAJARAN (CP)\nSatuan Pendidikan : SMKN 1 TAMBAKSARI\nGuru Penyusun     : Ade Nuriana, S.Pd.\nFase / Elemen     : Fase F / Terampil Bergerak\nTopik / Materi    : Bola Voli\nKKTP              : 75\n==================================================\n\nPada akhir Fase F, peserta didik mampu mengevaluasi dan mempraktikkan berbagai keterampilan gerak spesifik pada materi Bola Voli secara efektif, aman, dan sportif sesuai potensi serta tingkat kebugaran masing-masing, sekaligus mengembangkan karakter profil pelajar Pancasila (gotong royong, disiplin, dan tanggung jawab).',
      },
    ],
    groups: [
      {
        id: 'gs_mxur9xff_2fkvq',
        classId: 'cls_mxur684j_42ug8',
        tpId: 'tp_mxurcpw5_pk4kj',
        name: 'Bola Voli',
        method: 'random',
        createdAt: '2026-12-20',
        items: [
          { id: 'grp_mxur9xfd_5l4di', name: 'Kelompok 1', memberIds: ['st_mxur9743_1m1mk', 'st_mxur7o5m_izmnh'] },
          { id: 'grp_mxur9xfd_1k1nj', name: 'Kelompok 2', memberIds: ['st_mxur89ul_hcinh', 'st_mxur71t4_uvgw7'] },
        ],
      },
    ],
    sarpras: [
      { id: 'sp_1', nama: 'Bola Basket Ukuran 7', kategori: 'Bola Besar', jumlah: 10, baik: 9, rusak: 1, ket: '1 kurang angin' },
      { id: 'sp_2', nama: 'Bola Futsal', kategori: 'Bola Besar', jumlah: 8, baik: 8, rusak: 0, ket: 'Siap pakai' },
      { id: 'sp_3', nama: 'Bola Voli', kategori: 'Bola Besar', jumlah: 8, baik: 7, rusak: 1, ket: '1 jahitan lepas' },
      { id: 'sp_4', nama: 'Matras Senam', kategori: 'Senam', jumlah: 6, baik: 6, rusak: 0, ket: 'Gudang barat' },
      { id: 'sp_5', nama: 'Cone / Marker', kategori: 'Penunjang', jumlah: 30, baik: 30, rusak: 0, ket: 'Lengkap' },
      { id: 'sp_6', nama: 'Stopwatch Digital', kategori: 'Alat Ukur', jumlah: 4, baik: 3, rusak: 1, ket: '1 baterai habis' },
    ],
    attendanceSessions: [
      { id: 'abs_mxurhlr2_fxq2y', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', date: '2026-12-22', meetingNo: 1, materi: 'Bola Voli', kegiatan: 'Servis dan Passing', kendala: '-', records: { st_mxur71t4_uvgw7: 'H', st_mxur7o5m_izmnh: 'H', st_mxur89ul_hcinh: 'H', st_mxur9743_1m1mk: 'A' } },
      { id: 'abs_mxurmtun_2jie3', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurlx7c_v63cs', date: '2026-12-29', meetingNo: 2, materi: 'Bola Voli', kegiatan: 'Permainan bola voli serta peraturan modifikasi', kendala: '', records: { st_mxur9743_1m1mk: 'H', st_mxur7o5m_izmnh: 'H', st_mxur71t4_uvgw7: 'H', st_mxur89ul_hcinh: 'H' } },
      { id: 'abs_mxus7n0m_x320u', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxus4try_rq9pj', date: '2027-01-05', meetingNo: 3, materi: 'Bola Voli', kegiatan: 'Strategi permainan', kendala: '', records: { st_mxur9743_1m1mk: 'I', st_mxur7o5m_izmnh: 'I', st_mxur71t4_uvgw7: 'H', st_mxur89ul_hcinh: 'H' } },
    ],
    grades: {
      keterampilan: [
        { id: 'gk_mxuri3vr_istn7', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'basket', criteria: [3, 3, 2, 3], score: 69, note: '' },
        { id: 'gk_mxuri7f0_rmnln', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'basket', criteria: [4, 3, null, null], score: 88, note: '' },
        { id: 'gk_mxurihqt_nd298', studentId: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'voli', criteria: [1, null, null, null], score: 25, note: 'Alpa' },
        { id: 'gk_mxurik97_grq7j', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'voli', criteria: [3, 3, 3, 4], score: 81, note: '' },
        { id: 'gk_mxurintu_jdver', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'voli', criteria: [3, 4, 3, 4], score: 88, note: '' },
        { id: 'gk_mxuriqrb_doz10', studentId: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', rubricKey: 'voli', criteria: [3, 4, 4, 4], score: 94, note: '' },
        { id: 'gk_mxurmyz1_3p8l5', studentId: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurlx7c_v63cs', rubricKey: 'voli', criteria: [4, 3, 4, 3], score: 88, note: '' },
        { id: 'gk_mxurn1dy_xxxt2', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurlx7c_v63cs', rubricKey: 'voli', criteria: [4, 3, 4, 3], score: 88, note: '' },
        { id: 'gk_mxurn3db_uhztf', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurlx7c_v63cs', rubricKey: 'voli', criteria: [4, 4, 3, 4], score: 94, note: '' },
        { id: 'gk_mxurn572_t5f4e', studentId: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurlx7c_v63cs', rubricKey: 'voli', criteria: [4, 4, 4, 3], score: 94, note: '' },
        { id: 'gk_mxus8h1y_avj12', studentId: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxus4try_rq9pj', rubricKey: 'voli', criteria: [4, 3, 4, 4], score: 94, note: '' },
        { id: 'gk_mxus8h9a_9hg55', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxus4try_rq9pj', rubricKey: 'voli', criteria: [4, 4, 4, 3], score: 94, note: '' },
        { id: 'gk_mxus8hry_p8ju9', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxus4try_rq9pj', rubricKey: 'voli', criteria: [4, 4, 3, 4], score: 94, note: '' },
        { id: 'gk_mxus8j4v_n3v35', studentId: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxus4try_rq9pj', rubricKey: 'voli', criteria: [4, 3, 4, 4], score: 94, note: '' },
      ],
      kebugaran: [],
      pengetahuan: [
        { id: 'pg_mxurnfoq_ie87m', studentId: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', s1: 50 },
        { id: 'pg_mxurnk3l_yu3o1', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', s1: 70 },
        { id: 'pg_mxurnnmk_9piwo', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', s1: 80 },
        { id: 'pg_mxurnp75_6ivgn', studentId: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', s1: 80 },
      ],
      sikap: [
        { id: 'sk_mxurnxr5_nd51o', studentId: 'st_mxur9743_1m1mk', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', criteria: [3, 4, 3, 3], score: 81, note: '' },
        { id: 'sk_mxurny7a_owcex', studentId: 'st_mxur7o5m_izmnh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', criteria: [3, 3, 4, 4], score: 88, note: '' },
        { id: 'sk_mxurnzdg_sujes', studentId: 'st_mxur71t4_uvgw7', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', criteria: [3, 4, 3, 3], score: 81, note: '' },
        { id: 'sk_mxurnzmd_nmwkt', studentId: 'st_mxur89ul_hcinh', classId: 'cls_mxur684j_42ug8', tpId: 'tp_mxurcpw5_pk4kj', criteria: [3, 4, 4, 4], score: 94, note: '' },
      ],
      remedial: [],
    },
  };
}
