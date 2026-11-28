# jp-address-split

**Split Japanese addresses into structured parts — postal code, prefecture, city, town, block numbers and building — with zero dependencies.**

```text
〒100-0001 東京都千代田区千代田1-1-1
        ↓
{ postalCode: "100-0001", prefecture: "東京都", city: "千代田区",
  town: "千代田", chome: 1, banchi: 1, go: 1, uncertain: false }
```

![node](https://img.shields.io/badge/node-%3E%3D18-green)
![dependencies](https://img.shields.io/badge/dependencies-0-blue)
![license](https://img.shields.io/badge/license-MIT-blue)

## The problem

Japanese addresses arrive as one undivided string:

```text
東京都渋谷区代々木1-1-1
大阪府大阪市北区梅田1丁目1-1 グランフロント大阪タワーB 101号室
```

Every EC, logistics and CRM system in Japan eventually needs the parts
separately — to validate, to sort by prefecture, to feed a delivery API,
to print a label. The best-known parser is Rust/WASM and its own JS
package states that **Node.js is not yet supported**, so Node projects
keep hand-rolling fragile regexes. jp-address-split is a pure-Node,
zero-dependency heuristic parser that runs anywhere Node ≥ 18 runs.

## Quick start

```bash
# One address
npx jp-address-split "〒100-0001 東京都千代田区千代田1-1-1"

# A file of addresses (one per line) -> one JSON object per line
jp-address-split < addresses.txt

# A CSV of customers -> same CSV with split columns appended
jp-address-split --csv customers.csv --column address --out split.csv
```

Or as a library:

```js
import { splitAddress } from 'jp-address-split';

splitAddress('東京都新宿区西新宿2丁目8番1号');
// {
//   input: '東京都新宿区西新宿2丁目8番1号',
//   postalCode: null,
//   prefecture: '東京都',
//   city: '新宿区',
//   town: '西新宿',
//   chome: 2, banchi: 8, go: 1,
//   building: null, floor: null, room: null,
//   rest: '', uncertain: false, confidence: 0.95, issues: []
// }
```

## What it understands

- **Postal codes**: `〒151-0053`, `〒1510053`, or a bare `151-0053`
  directly before the prefecture name.
- **All 47 prefectures**, matched by name.
- **Municipalities**: designated cities with their wards
  （大阪市北区， 京都市右京区）, county + town/village （足柄下郡箱根町）,
  Tokyo's 23 special wards, ordinary cities — including names that
  contain 市 or 町 themselves （市川市， 大町市 stay whole).
- **Number blocks** in every common notation: `1-1-1`, `1丁目1-1`,
  `2丁目3番5号`, `123番地4`, and kanji numerals (`二丁目八番一号`) —
  converted only inside the number block, so town names like 一番町 are
  never rewritten.
- **Full-width digits** (`１－１－１`) are normalised to half-width.
- **大字/字 prefixes** are stripped from the town （字安里 → 安里）.
- **Building parts**: building name, floor (`3階` / `2F`) and room
  (`101号室`) are split off the end.

## Honest about uncertainty

There is no public machine-readable gazetteer of every 町域 in Japan, so
this is a heuristic parser with a ceiling — and it says so instead of
guessing. Every result carries:

- `confidence` — a 0–1 score docked for each missing or doubtful part;
- `issues` — human-readable reasons (`"prefecture not found"`, …);
- `uncertain` — `true` whenever a core part (prefecture, city, street
  number) could not be placed confidently.

Partial results are still returned: an address without a prefecture
parses its city, town and numbers and flags itself, so batch jobs can
route the doubtful rows to a human instead of silently storing garbage.
Kyoto's street-name style （通り名） addresses and Sapporo's 条 grid are
known weak spots and will typically come back flagged.

## CSV mode

```bash
jp-address-split --csv customers.csv [--column address] [--out split.csv]
```

Appends `postal_code, prefecture, city, town, chome, banchi, go,
building, floor, room, uncertain` to every row. The address column is
`address` by default; `--column` accepts any header name (e.g. `住所`).
Quoted fields, embedded commas and CRLF files are handled.

## API

### `splitAddress(input) → object`

| field        | type           | notes                                   |
|--------------|----------------|-----------------------------------------|
| `postalCode` | string \| null | normalised to `NNN-NNNN`                |
| `prefecture` | string \| null | one of the 47 都道府県                   |
| `city`       | string \| null | 市区町村， designated cities include 区   |
| `town`       | string \| null | 町名， 大字/字 prefix stripped            |
| `chome`      | number \| null | 丁目                                     |
| `banchi`     | number \| null | 番地                                     |
| `go`         | number \| null | 号                                       |
| `building`   | string \| null | building name                           |
| `floor`      | number \| null | from `N階` / `NF`                        |
| `room`       | string \| null | e.g. `"101号室"`                         |
| `rest`       | string         | unparsed remainder (usually `""`)       |
| `uncertain`  | boolean        | see "Honest about uncertainty"          |
| `confidence` | number         | 0–1                                     |
| `issues`     | string[]       | reasons behind the score                |

### `normalizeAddress(input) → string`

The normalisation step on its own: full-width digits to half-width,
dash variants between digits to `-`, spaces removed.

## License

MIT © Nguyen Duy Duc
