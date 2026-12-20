import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type DocType = 'modul' | 'cp' | 'tp' | 'atp' | 'analisis' | 'kktp';

const DOC_LABELS: Record<DocType, string> = {
  modul: 'Modul Ajar Lengkap',
  cp: 'Capaian Pembelajaran (CP)',
  tp: 'Tujuan Pembelajaran (TP)',
  atp: 'Alur Tujuan Pembelajaran (ATP)',
  analisis: 'Analisis TP & Diferensiasi',
  kktp: 'Rubrik & KKTP Detail',
};

const DOC_STRUCTURES: Record<DocType, string> = {
  modul:
    'Struktur wajib: 1. Identitas Umum, 2. Dimensi Profil Lulusan, 3. Tujuan Pembelajaran & KKTP, 4. Sarana Prasarana & Pemahaman Bermakna, 5. Langkah Kegiatan (Pendahuluan, Inti berdiferensiasi, Penutup/Refleksi), 6. Asesmen (Formatif & Sumatif beserta rubrik singkat), 7. Remedial & Pengayaan.',
  cp: 'Struktur wajib: 1. Identitas & Fase, 2. Rasional Mata Pelajaran, 3. Rumusan Capaian Pembelajaran pada Elemen terkait, 4. Kompetensi Kunci & Lingkup Materi, 5. Keterkaitan dengan Dimensi Profil Lulusan.',
  tp: 'Struktur wajib: 1. Identitas & Fase, 2. Diturunkan dari Elemen/CP, 3. Daftar 3–5 Tujuan Pembelajaran (kode TP, kompetensi, konten, variasi), 4. Indikator Ketercapaian per TP, 5. Rekomendasi Asesmen.',
  atp: 'Struktur wajib: 1. Identitas & Total JP, 2. Prinsip Pengurutan Alur, 3. Tabel/Daftar Urutan ATP per Pertemuan (Kode TP, Tujuan Pembelajaran, Materi Pokok, Alokasi JP, Aktivitas Inti), 4. Asesmen Formatif & Sumatif.',
  analisis:
    'Struktur wajib: 1. Identitas & TP Utama, 2. Analisis Prasyarat & Kesiapan Murid, 3. Pemetaan Diferensiasi (Konten, Proses, Produk), 4. Antisipasi Miskonsepsi & Risiko Keamanan/Keselamatan, 5. Strategi Pendampingan & Pengayaan.',
  kktp: 'Struktur wajib: 1. Identitas & Batas KKTP, 2. Pendekatan Penyusunan (Rubrik & Interval Nilai), 3. Rubrik 4 Aspek Utama skala 1–4 (Mulai Berkembang, Layak, Cakap, Mahir), 4. Interval Nilai & Tindak Lanjut (Remedial/Pengayaan).',
};

function sanitizeString(value: unknown, fallback = '', maxLen = 400): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen) || fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/generate-doc', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawType = sanitizeString(body.type, 'modul', 20);
    const type: DocType = rawType in DOC_LABELS ? (rawType as DocType) : 'modul';
    const mapel = sanitizeString(body.mapel, 'Penjas', 120);
    const fase = sanitizeString(body.fase, 'F', 10);
    const elemen = sanitizeString(body.elemen, 'Terampil Bergerak', 120);
    const topik = sanitizeString(body.topik, 'Bola Voli', 180);
    const jp = sanitizeString(body.jp, '2 x 45 Menit (1 Pertemuan)', 120);
    const notes = sanitizeString(body.notes, '', 600);
    const schoolName = sanitizeString(body.schoolName, 'SMKN 1 TAMBAKSARI', 160);
    const teacherName = sanitizeString(body.teacherName, 'Guru Pengampu', 160);
    const kktpNum = Number(body.kktp);
    const kktp = Number.isFinite(kktpNum) && kktpNum >= 0 && kktpNum <= 100 ? Math.round(kktpNum) : 75;

    const label = DOC_LABELS[type];
    const title = `${label} ${mapel} — ${topik} (Fase ${fase})`;

    const prompt = [
      `Susun dokumen "${title}" sesuai Kurikulum Merdeka (BKPDM No. 020 Tahun 2026) dalam Bahasa Indonesia baku dan siap cetak.`,
      `Identitas: Satuan Pendidikan ${schoolName}, Penyusun ${teacherName}, Mata Pelajaran ${mapel}, Fase ${fase}, Elemen ${elemen}, Alokasi Waktu ${jp}, KKTP ${kktp}.`,
      notes ? `Catatan/penekanan tambahan: ${notes}` : '',
      DOC_STRUCTURES[type],
      'Gunakan teks biasa yang terstruktur rapi (penomoran dan subjudul jelas), tanpa markdown bintang berlebihan atau blok kode.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Anda adalah pakar kurikulum dan penyusun perangkat ajar Kurikulum Merdeka Indonesia yang praktis, terstruktur, dan siap digunakan guru di sekolah menengah.',
        input: prompt,
        store: false,
      });

      const content = (interaction.output_text || '').trim();
      if (!content) {
        res.status(502).json({ error: 'Respons AI kosong.' });
        return;
      }

      res.json({
        title,
        content,
        source: 'Gemini AI',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.';
      res.status(502).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia. Jalankan npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SiGesit Penjas berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
