import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AuthScreen() {
  const { db, login } = useApp();
  const [email, setEmail] = useState(db.admin.email || 'admin@smkn1tambaksari.sch.id');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error || 'Email atau kata sandi salah.');
    } else {
      setError('');
    }
  };

  return (
    <div
      id="auth-overlay"
      className="min-h-screen flex items-center justify-center p-4 bg-[var(--canvas)]"
    >
      <div className="w-full max-w-[400px] surface-card p-7 space-y-6 shadow-sm">
        <div className="space-y-3 text-center">
          <div className="flex justify-center">
            <img
              src="/images/sigesit-logo.jpg"
              alt="Logo SiGesit Penjas"
              className="w-28 h-28 rounded-2xl bg-white p-1.5 object-contain border border-[var(--border)] shadow-sm"
            />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-lg font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
              SiGesit Penjas
            </h1>
            <p className="text-xs font-medium text-[var(--text-muted)]">{db.school.nama}</p>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Masuk untuk mengelola data siswa, absensi, perangkat ajar, penilaian, dan leger rapor Kurikulum Merdeka.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-[var(--text-primary)]">
              Email Admin
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@smkn1tambaksari.sch.id"
              className="field-input"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-pass" className="block text-xs font-semibold text-[var(--text-primary)]">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="login-pass"
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="field-input pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label={showPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full h-10 rounded-lg btn-primary text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Masuk ke Aplikasi</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] space-y-1">
          <div>
            Akses awal: <span className="font-mono text-[var(--text-primary)]">admin@smkn1tambaksari.sch.id</span>
          </div>
          <div>
            Kata sandi bawaan: <span className="font-mono text-[var(--text-primary)]">admin123</span> (dapat diubah di Pengaturan)
          </div>
        </div>
      </div>
    </div>
  );
}
