import React from 'react';
import { Download, Printer, Upload } from 'lucide-react';
import type { ClassRoom } from '../../types';

export interface TabOption {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export function SubTabs({
  options,
  active,
  onChange,
}: {
  options: TabOption[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] w-fit max-w-full"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const isActive = opt.id === active;
        return (
          <button
            key={opt.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(opt.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isActive
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ClassSelect({
  classes,
  value,
  onChange,
}: {
  classes: ClassRoom[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <select
      aria-label="Pilih Kelas"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="field-inline px-3 py-1.5 font-semibold min-w-[168px]"
    >
      {classes.length > 0 ? (
        classes.map((c) => (
          <option key={c.id} value={c.id}>
            Kelas {c.nama} (Fase {c.fase})
          </option>
        ))
      ) : (
        <option value="">Belum ada kelas</option>
      )}
    </select>
  );
}

export function ActionToolbar({
  extra,
  onExport,
  onImport,
  onPrint,
  printLabel = 'Cetak Resmi',
}: {
  extra?: React.ReactNode;
  onExport?: () => void;
  onImport?: (file: File) => void;
  onPrint?: () => void;
  printLabel?: string;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {extra}
      {onExport && (
        <button
          type="button"
          onClick={onExport}
          aria-label="Ekspor file Excel"
          className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Excel</span>
        </button>
      )}
      {onImport && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="sr-only"
            aria-label="Impor file Excel"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImport(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
        </>
      )}
      {onPrint && (
        <button
          type="button"
          onClick={onPrint}
          className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>{printLabel}</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-10 px-4 text-center flex flex-col items-center gap-3">
      <p className="text-sm text-[var(--text-muted)] max-w-md">{title}</p>
      {action}
    </div>
  );
}

export function StatusText({
  label,
  tone,
}: {
  label: string;
  tone: 'ok' | 'warn' | 'err' | 'info' | 'muted';
}) {
  const styles: Record<typeof tone, string> = {
    ok: 'text-emerald-700 dark:text-emerald-400',
    warn: 'text-amber-700 dark:text-amber-400',
    err: 'text-rose-700 dark:text-rose-400',
    info: 'text-[var(--accent-ink)]',
    muted: 'text-[var(--text-muted)]',
  };
  return <span className={`font-semibold text-xs whitespace-nowrap ${styles[tone]}`}>{label}</span>;
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-xs font-semibold text-[var(--text-primary)]">
        {label}
        {hint && <span className="font-normal text-[var(--text-muted)] ml-1">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">{title}</h2>
        {description && <div className="text-xs text-[var(--text-muted)]">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
