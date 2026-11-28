#!/usr/bin/env node
// jp-address-split CLI.
//
//   jp-address-split "〒100-0001 東京都千代田区千代田1-1-1"   one address -> JSON
//   jp-address-split < addresses.txt                      one JSON per line
//   jp-address-split --csv customers.csv                  CSV + split columns
//   jp-address-split --csv customers.csv --column 住所 --out split.csv
//
// Exit codes: 0 = ok, 2 = usage / input error.

import fs from 'node:fs';
import readline from 'node:readline';
import { splitAddress } from './split.js';
import { parseCsv, toCsv } from './csv.js';

const SPLIT_COLUMNS = [
  'postal_code', 'prefecture', 'city', 'town', 'chome', 'banchi', 'go',
  'building', 'floor', 'room', 'uncertain',
];

function splitRowValues(r) {
  return [
    r.postalCode ?? '', r.prefecture ?? '', r.city ?? '', r.town ?? '',
    r.chome ?? '', r.banchi ?? '', r.go ?? '', r.building ?? '',
    r.floor ?? '', r.room ?? '', r.uncertain ? 'true' : 'false',
  ];
}

function usage() {
  return `jp-address-split — split Japanese addresses into structured parts

Usage:
  jp-address-split "<address>"            Parse one address, print JSON
  jp-address-split < addresses.txt        Parse each line, print one JSON per line
  jp-address-split --csv <file>           Append split columns to a CSV file
    --column <name>                       Address column (default: "address")
    --out <file>                          Write CSV there instead of stdout
  jp-address-split --help                 This help

Fields: postalCode, prefecture, city, town, chome, banchi, go,
building, floor, room, plus confidence (0-1), issues and an
"uncertain" flag when a part could not be placed confidently.`;
}

function runCsv(file, column, out) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    console.error(`jp-address-split: cannot read CSV file: ${file}`);
    process.exit(2);
  }
  const rows = parseCsv(text);
  if (rows.length === 0) {
    console.error('jp-address-split: CSV file is empty');
    process.exit(2);
  }
  const header = rows[0];
  const idx = header.indexOf(column);
  if (idx === -1) {
    console.error(`jp-address-split: column "${column}" not found (header: ${header.join(', ')})`);
    process.exit(2);
  }
  const outRows = [[...header, ...SPLIT_COLUMNS]];
  for (const row of rows.slice(1)) {
    const r = splitAddress(row[idx] ?? '');
    outRows.push([...row, ...splitRowValues(r)]);
  }
  const csv = toCsv(outRows);
  if (out) fs.writeFileSync(out, csv);
  else process.stdout.write(csv);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return;
  }

  const csvIdx = args.indexOf('--csv');
  if (csvIdx !== -1) {
    const file = args[csvIdx + 1];
    if (!file) {
      console.error('jp-address-split: --csv needs a file path');
      process.exit(2);
    }
    const colIdx = args.indexOf('--column');
    const column = colIdx !== -1 ? args[colIdx + 1] : 'address';
    const outIdx = args.indexOf('--out');
    runCsv(file, column, outIdx !== -1 ? args[outIdx + 1] : null);
    return;
  }

  const positional = args.filter((a) => !a.startsWith('--'));
  if (positional.length > 0) {
    const r = splitAddress(positional.join(''));
    console.log(JSON.stringify(r, null, 2));
    return;
  }

  // No address argument: read lines from stdin, one JSON object per line.
  const rl = readline.createInterface({ input: process.stdin });
  for await (const line of rl) {
    if (line.trim() === '') continue;
    console.log(JSON.stringify(splitAddress(line)));
  }
}

main();
