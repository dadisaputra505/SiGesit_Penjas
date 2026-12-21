import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExcelBuffer, parseExcelBuffer } from './excel';

test('buildExcelBuffer and parseExcelBuffer round-trip Indonesian school data', () => {
  const headers = ['NISN', 'Nama Siswa', 'JK', 'TB', 'BB', 'Medis'];
  const rows = [
    ['0012345678', 'Salsabila Putri', 'P', 162, 52.5, 'Sehat'],
    ['0098765432', 'Ahmad Fauzi', 'L', 170, 60, '-'],
    ['', '', '', '', '', ''],
  ];

  const buf = buildExcelBuffer(headers, rows, 'Siswa: XI/APHP [2026]');
  assert.ok(buf.byteLength > 0);
  // XLSX files are ZIP containers starting with PK\x03\x04
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);

  const parsed = parseExcelBuffer(buf);
  assert.deepEqual(parsed.headers, ['nisn', 'nama_siswa', 'jk', 'tb', 'bb', 'medis']);
  assert.equal(parsed.data.length, 2);
  assert.equal(parsed.data[0].nisn, '0012345678');
  assert.equal(parsed.data[0].nama_siswa, 'Salsabila Putri');
  assert.equal(parsed.data[0].bb, '52.5');
  assert.equal(parsed.data[1].nama_siswa, 'Ahmad Fauzi');
});

test('parseExcelBuffer handles empty workbook sheet cleanly', () => {
  const buf = buildExcelBuffer([], [], 'Kosong');
  const parsed = parseExcelBuffer(buf);
  assert.deepEqual(parsed.headers, []);
  assert.deepEqual(parsed.data, []);
});
