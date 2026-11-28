import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));

function run(args, input) {
  return execFileSync('node', [CLI, ...args], {
    input,
    encoding: 'utf8',
  });
}

test('CLI: one address argument prints JSON', () => {
  const out = run(['東京都渋谷区代々木1-1-1']);
  const r = JSON.parse(out);
  assert.equal(r.prefecture, '東京都');
  assert.equal(r.city, '渋谷区');
  assert.equal(r.town, '代々木');
});

test('CLI: stdin lines produce one JSON object per line', () => {
  const out = run([], '東京都渋谷区代々木1-1-1\n沖縄県那覇市字安里123-4\n');
  const lines = out.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].city, '渋谷区');
  assert.equal(lines[1].town, '安里');
  assert.equal(lines[1].banchi, 123);
});

test('CLI: --help prints usage and exits 0', () => {
  const out = run(['--help']);
  assert.match(out, /jp-address-split/);
});

test('CLI: CSV mode appends split columns', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jpas-'));
  const file = path.join(dir, 'in.csv');
  fs.writeFileSync(
    file,
    'name,address\n山田,〒900-0000 沖縄県那覇市字安里123-4\n佐藤,東京都渋谷区代々木1-1-1\n',
  );
  const out = run(['--csv', file]);
  const lines = out.trim().split('\r\n');
  assert.match(lines[0], /postal_code,prefecture,city,town/);
  assert.match(lines[1], /900-0000,沖縄県,那覇市,安里,,123,4/);
  assert.match(lines[2], /東京都,渋谷区,代々木,1,1,1/);
});

test('CLI: CSV mode honours --column and --out', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jpas-'));
  const file = path.join(dir, 'in.csv');
  const outFile = path.join(dir, 'out.csv');
  fs.writeFileSync(file, 'id,住所\n1,大阪府大阪市北区梅田1丁目1-1\n');
  run(['--csv', file, '--column', '住所', '--out', outFile]);
  const written = fs.readFileSync(outFile, 'utf8');
  assert.match(written, /大阪市北区,梅田,1,1,1/);
});

test('CLI: CSV mode with a missing column exits with code 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jpas-'));
  const file = path.join(dir, 'in.csv');
  fs.writeFileSync(file, 'name\n山田\n');
  assert.throws(
    () => run(['--csv', file]),
    (err) => err.status === 2,
  );
});
