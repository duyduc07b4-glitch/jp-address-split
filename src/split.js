// jp-address-split — heuristic parser for Japanese postal addresses.
//
// Splits a single-line address such as
//   〒100-0001 東京都千代田区千代田1-1-1
// into structured parts: postal code, prefecture, city/ward/town,
// town name, chome / banchi / go, building, floor and room.
//
// No external data files and no dependencies: the parser works from the
// 47 prefecture names, the 20 designated-city names, Tokyo's 23 special
// wards, and suffix patterns (市区町村町村, 郡, 丁目, 番地, 号). Parts it
// cannot place with confidence are reported through `issues`,
// `confidence` and the `uncertain` flag instead of being guessed.

export const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];

// Cities with wards (政令指定都市): an address may continue with a 区.
const DESIGNATED_CITIES = [
  '札幌市', '仙台市', 'さいたま市', '千葉市', '横浜市', '川崎市', '相模原市',
  '新潟市', '静岡市', '浜松市', '名古屋市', '京都市', '大阪市', '堺市',
  '神戸市', '岡山市', '広島市', '北九州市', '福岡市', '熊本市',
];

const TOKYO_WARDS = [
  '千代田区', '中央区', '港区', '新宿区', '文京区', '台東区', '墨田区',
  '江東区', '品川区', '目黒区', '大田区', '世田谷区', '渋谷区', '中野区',
  '杉並区', '豊島区', '北区', '荒川区', '板橋区', '練馬区', '足立区',
  '葛飾区', '江戸川区',
];

const KANJI_DIGITS = {
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
  '六': 6, '七': 7, '八': 8, '九': 9,
};

// Convert a kanji numeral in the safe range 1-99 ("八", "十", "二十三")
// to a number; returns null when the string is not such a numeral.
function kanjiToNumber(str) {
  if (str === '') return null;
  if (!str.includes('十')) {
    return str.length === 1 ? (KANJI_DIGITS[str] ?? null) : null;
  }
  const [head, tail] = str.split('十');
  const tens = head === '' ? 1 : (head.length === 1 ? KANJI_DIGITS[head] : undefined);
  const ones = tail === '' ? 0 : (tail.length === 1 ? KANJI_DIGITS[tail] : undefined);
  if (tens == null || ones == null) return null;
  return tens * 10 + ones;
}

// Normalise an address for parsing: full-width digits become half-width,
// dash variants between digits become "-", and all spaces are removed
// (Japanese addresses are written without spaces; spacing in input is
// cosmetic). Kanji numerals are handled later, only in the number block.
export function normalizeAddress(input) {
  let s = String(input ?? '').trim();
  s = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  s = s.replace(/(\d)[－−–—―](?=\d)/g, '$1-');
  s = s.replace(/[ 　]/g, '');
  return s;
}

// Convert kanji numerals that directly precede 丁目/番地/番/号 in the tail
// (the part after the city). Restricted to those suffixes — and, for 番,
// to contexts where a number can follow — so town names such as 一番町
// (Sendai), 二番町 (Chiyoda) or 三軒茶屋 are never rewritten.
function convertKanjiNumbers(tail) {
  return tail.replace(
    /([一二三四五六七八九十]+)(丁目|番地|番(?=[0-9一二三四五六七八九十地]|$)|号)/g,
    (whole, kanji, suffix) => {
      const n = kanjiToNumber(kanji);
      return n == null ? whole : `${n}${suffix}`;
    },
  );
}

// Pull a leading postal code off the string. Accepts 〒NNN-NNNN, 〒NNNNNNN
// and a bare NNN-NNNN when what follows starts with a prefecture name.
function extractPostal(s) {
  let m = s.match(/^〒(\d{3})-(\d{4})/);
  if (m) return { postalCode: `${m[1]}-${m[2]}`, rest: s.slice(m[0].length) };
  m = s.match(/^〒(\d{7})(?=\D|$)/);
  if (m) return { postalCode: `${m[1].slice(0, 3)}-${m[1].slice(3)}`, rest: s.slice(m[0].length) };
  m = s.match(/^(\d{3})-(\d{4})/);
  if (m) {
    const after = s.slice(m[0].length);
    if (PREFECTURES.some((p) => after.startsWith(p))) {
      return { postalCode: `${m[1]}-${m[2]}`, rest: after };
    }
  }
  return { postalCode: null, rest: s };
}

// Split the municipality part off the front of `s` (what remains after
// the prefecture). Returns { city, rest } or null.
function parseCity(s, prefecture) {
  // Designated city, optionally followed by its ward.
  for (const city of DESIGNATED_CITIES) {
    if (s.startsWith(city)) {
      const after = s.slice(city.length);
      const ward = after.match(/^(.+?区)/);
      if (ward) return { city: city + ward[1], rest: after.slice(ward[1].length) };
      return { city, rest: after };
    }
  }
  // County + town/village: 足柄下郡箱根町, 北安曇郡白馬村, …
  let m = s.match(/^(.+?郡)(.+?[町村])/);
  if (m) return { city: m[1] + m[2], rest: s.slice(m[0].length) };
  // Tokyo's 23 special wards sit directly under the metropolis.
  if (prefecture === '東京都') {
    for (const ward of TOKYO_WARDS) {
      if (s.startsWith(ward)) return { city: ward, rest: s.slice(ward.length) };
    }
  }
  // Ordinary city. The lazy match expands past 市 that are part of the
  // name itself, so 市川市 and 大町市 come out whole.
  m = s.match(/^(.+?市)/);
  if (m) return { city: m[1], rest: s.slice(m[0].length) };
  // A bare ward (prefecture missing or unknown): take the first 区 block.
  m = s.match(/^(.+?区)/);
  if (m) return { city: m[1], rest: s.slice(m[0].length) };
  // Town or village not in a county.
  m = s.match(/^(.+?[町村])/);
  if (m) return { city: m[1], rest: s.slice(m[0].length) };
  return null;
}

// Patterns for the "town + numbers" tail, most specific first. Each maps
// its capture groups onto { town, chome, banchi, go, rest }.
const TAIL_PATTERNS = [
  { re: /^(.*?)(\d+)丁目(\d+)番地?(\d+)号?(.*)$/, keys: ['town', 'chome', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)丁目(\d+)-(\d+)(.*)$/, keys: ['town', 'chome', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)丁目(\d+)(.*)$/, keys: ['town', 'chome', 'banchi', 'rest'] },
  { re: /^(.*?)(\d+)番地(\d+)号?(.*)$/, keys: ['town', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)番(\d+)号(.*)$/, keys: ['town', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)番地?(.*)$/, keys: ['town', 'banchi', 'rest'] },
  { re: /^(.*?)(\d+)-(\d+)-(\d+)(.*)$/, keys: ['town', 'chome', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)-(\d+)(.*)$/, keys: ['town', 'banchi', 'go', 'rest'] },
  { re: /^(.*?)(\d+)(.*)$/, keys: ['town', 'banchi', 'rest'] },
];

function parseTail(tail) {
  for (const { re, keys } of TAIL_PATTERNS) {
    const m = tail.match(re);
    if (!m) continue;
    const out = { town: null, chome: null, banchi: null, go: null, rest: '' };
    keys.forEach((key, i) => {
      const value = m[i + 1];
      if (key === 'town') out.town = value;
      else if (key === 'rest') out.rest = value;
      else out[key] = value === undefined ? null : Number(value);
    });
    return out;
  }
  // No digits at all: the whole tail is the town name.
  return { town: tail === '' ? null : tail, chome: null, banchi: null, go: null, rest: '' };
}

// Interpret whatever follows the street numbers as building / floor /
// room: "代々木ハイツ101号室", "梅田タワー3階", "○○ビル2F".
function parseBuilding(rest) {
  const out = { building: null, floor: null, room: null };
  if (!rest) return out;
  let s = rest;
  const room = s.match(/^(.*?)(\d+)号室$/);
  if (room) {
    out.room = `${room[2]}号室`;
    s = room[1];
  }
  const floor = s.match(/^(.*?)(\d+)(?:階|F)$/);
  if (floor) {
    out.floor = Number(floor[2]);
    s = floor[1];
  }
  out.building = s === '' ? null : s;
  return out;
}

/**
 * Split one Japanese address into structured parts.
 *
 * @param {string} input address as written (spaces optional)
 * @returns {{
 *   input: string, postalCode: string|null, prefecture: string|null,
 *   city: string|null, town: string|null, chome: number|null,
 *   banchi: number|null, go: number|null, building: string|null,
 *   floor: number|null, room: string|null, rest: string,
 *   uncertain: boolean, confidence: number, issues: string[]
 * }}
 */
export function splitAddress(input) {
  const issues = [];
  const result = {
    input: String(input ?? ''),
    postalCode: null,
    prefecture: null,
    city: null,
    town: null,
    chome: null,
    banchi: null,
    go: null,
    building: null,
    floor: null,
    room: null,
    rest: '',
    uncertain: false,
    confidence: 1,
    issues,
  };

  let s = normalizeAddress(result.input);
  if (s === '') {
    issues.push('empty input');
    result.uncertain = true;
    result.confidence = 0;
    return result;
  }

  const postal = extractPostal(s);
  result.postalCode = postal.postalCode;
  s = postal.rest;

  for (const p of PREFECTURES) {
    if (s.startsWith(p)) {
      result.prefecture = p;
      s = s.slice(p.length);
      break;
    }
  }
  if (!result.prefecture) issues.push('prefecture not found');

  const city = parseCity(s, result.prefecture);
  if (city) {
    result.city = city.city;
    s = city.rest;
  } else {
    issues.push('city not found');
  }

  const tail = parseTail(convertKanjiNumbers(s));
  result.chome = tail.chome;
  result.banchi = tail.banchi;
  result.go = tail.go;
  // Strip the 大字/字 prefix from the town name (字安里 → 安里).
  result.town = tail.town ? tail.town.replace(/^大字/, '').replace(/^字/, '') || null : null;
  if (!result.town && result.city) issues.push('town not found');
  if (result.banchi == null) issues.push('street number (banchi) not found');

  const building = parseBuilding(tail.rest);
  result.building = building.building;
  result.floor = building.floor;
  result.room = building.room;
  if (tail.rest && !building.building && building.floor == null && !building.room) {
    result.rest = tail.rest;
  } else if (tail.rest && building.building == null && (building.floor != null || building.room)) {
    // Floor/room with no building name: keep as parsed, nothing left over.
    result.rest = '';
  }

  let confidence = 1;
  if (!result.postalCode) confidence -= 0.05;
  if (!result.prefecture) confidence -= 0.3;
  if (!result.city) confidence -= 0.3;
  if (!result.town) confidence -= 0.1;
  if (result.banchi == null) confidence -= 0.2;
  if (result.rest) confidence -= 0.1;
  result.confidence = Math.max(0, Math.round(confidence * 100) / 100);

  result.uncertain =
    !result.prefecture || !result.city || result.banchi == null || result.rest !== '';

  return result;
}
