import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitAddress, normalizeAddress } from '../src/split.js';

test('Tokyo address with hyphenated numbers', () => {
  const r = splitAddress('東京都渋谷区代々木1-1-1');
  assert.equal(r.prefecture, '東京都');
  assert.equal(r.city, '渋谷区');
  assert.equal(r.town, '代々木');
  assert.equal(r.chome, 1);
  assert.equal(r.banchi, 1);
  assert.equal(r.go, 1);
  assert.equal(r.postalCode, null);
  assert.equal(r.uncertain, false);
});

test('postal code with 〒 and hyphen', () => {
  const r = splitAddress('〒151-0053 東京都渋谷区代々木1-1-1');
  assert.equal(r.postalCode, '151-0053');
  assert.equal(r.prefecture, '東京都');
  assert.equal(r.city, '渋谷区');
  assert.equal(r.uncertain, false);
  assert.equal(r.confidence, 1);
});

test('postal code as 7 digits without hyphen', () => {
  const r = splitAddress('〒9000000 沖縄県那覇市字安里123-4');
  assert.equal(r.postalCode, '900-0000');
  assert.equal(r.prefecture, '沖縄県');
  assert.equal(r.city, '那覇市');
});

test('bare postal code before a prefecture name', () => {
  const r = splitAddress('900-0000 沖縄県那覇市字安里123-4');
  assert.equal(r.postalCode, '900-0000');
  assert.equal(r.city, '那覇市');
});

test('Okinawa address: 字 prefix is stripped from the town', () => {
  const r = splitAddress('〒900-0000 沖縄県那覇市字安里123-4');
  assert.equal(r.prefecture, '沖縄県');
  assert.equal(r.city, '那覇市');
  assert.equal(r.town, '安里');
  assert.equal(r.banchi, 123);
  assert.equal(r.go, 4);
  assert.equal(r.uncertain, false);
});

test('Osaka designated city: city and ward are combined', () => {
  const r = splitAddress('大阪府大阪市北区梅田1丁目1-1');
  assert.equal(r.prefecture, '大阪府');
  assert.equal(r.city, '大阪市北区');
  assert.equal(r.town, '梅田');
  assert.equal(r.chome, 1);
  assert.equal(r.banchi, 1);
  assert.equal(r.go, 1);
  assert.equal(r.uncertain, false);
});

test('Kyoto designated city with ward', () => {
  const r = splitAddress('京都府京都市右京区太秦1-1');
  assert.equal(r.prefecture, '京都府');
  assert.equal(r.city, '京都市右京区');
  assert.equal(r.town, '太秦');
});

test('Fukuoka designated city with ward and 3-part numbers', () => {
  const r = splitAddress('福岡県福岡市博多区博多駅前2-1-1');
  assert.equal(r.city, '福岡市博多区');
  assert.equal(r.town, '博多駅前');
  assert.equal(r.chome, 2);
  assert.equal(r.banchi, 1);
  assert.equal(r.go, 1);
});

test('full-width digits and full-width hyphen are normalised', () => {
  const r = splitAddress('東京都渋谷区代々木１－１－１');
  assert.equal(r.city, '渋谷区');
  assert.equal(r.town, '代々木');
  assert.equal(r.chome, 1);
  assert.equal(r.banchi, 1);
  assert.equal(r.go, 1);
  assert.equal(normalizeAddress('１２３'), '123');
});

test('banchi/go written with 番地 and 号', () => {
  const r = splitAddress('沖縄県那覇市安里123番地4');
  assert.equal(r.town, '安里');
  assert.equal(r.banchi, 123);
  assert.equal(r.go, 4);
});

test('chome/banchi/go written with 丁目・番・号', () => {
  const r = splitAddress('東京都新宿区西新宿2丁目8番1号');
  assert.equal(r.city, '新宿区');
  assert.equal(r.town, '西新宿');
  assert.equal(r.chome, 2);
  assert.equal(r.banchi, 8);
  assert.equal(r.go, 1);
});

test('kanji numerals in the number block are converted', () => {
  const r = splitAddress('東京都新宿区西新宿二丁目八番一号');
  assert.equal(r.town, '西新宿');
  assert.equal(r.chome, 2);
  assert.equal(r.banchi, 8);
  assert.equal(r.go, 1);
});

test('town names containing 番 are not rewritten (一番町)', () => {
  const r = splitAddress('宮城県仙台市青葉区一番町1-1-1');
  assert.equal(r.city, '仙台市青葉区');
  assert.equal(r.town, '一番町');
  assert.equal(r.chome, 1);
});

test('county + town (郡+町)', () => {
  const r = splitAddress('神奈川県足柄下郡箱根町湯本1-1');
  assert.equal(r.prefecture, '神奈川県');
  assert.equal(r.city, '足柄下郡箱根町');
  assert.equal(r.town, '湯本');
  assert.equal(r.banchi, 1);
  assert.equal(r.go, 1);
});

test('county + village (郡+村)', () => {
  const r = splitAddress('長野県北安曇郡白馬村北城1-1');
  assert.equal(r.city, '北安曇郡白馬村');
  assert.equal(r.town, '北城');
});

test('city name ending in 町+市 is kept whole (大町市)', () => {
  const r = splitAddress('長野県大町市大町1234');
  assert.equal(r.city, '大町市');
  assert.equal(r.town, '大町');
  assert.equal(r.banchi, 1234);
});

test('city name starting with 市 is kept whole (市川市)', () => {
  const r = splitAddress('千葉県市川市市川1-1-1');
  assert.equal(r.city, '市川市');
  assert.equal(r.town, '市川');
});

test('building name and room are split off', () => {
  const r = splitAddress('東京都渋谷区代々木1-1-1 代々木ハイツ101号室');
  assert.equal(r.town, '代々木');
  assert.equal(r.building, '代々木ハイツ');
  assert.equal(r.room, '101号室');
  assert.equal(r.uncertain, false);
});

test('building name and floor are split off', () => {
  const r = splitAddress('大阪府大阪市北区梅田1-1-1 梅田タワー3階');
  assert.equal(r.building, '梅田タワー');
  assert.equal(r.floor, 3);
});

test('missing prefecture is flagged uncertain, rest still parsed', () => {
  const r = splitAddress('渋谷区代々木1-1-1');
  assert.equal(r.prefecture, null);
  assert.equal(r.city, '渋谷区');
  assert.equal(r.town, '代々木');
  assert.equal(r.uncertain, true);
  assert.ok(r.issues.some((i) => i.includes('prefecture')));
});

test('missing street number is flagged uncertain', () => {
  const r = splitAddress('東京都渋谷区代々木');
  assert.equal(r.town, '代々木');
  assert.equal(r.banchi, null);
  assert.equal(r.uncertain, true);
  assert.ok(r.confidence < 1);
});

test('empty and non-address input are flagged, never throw', () => {
  const empty = splitAddress('');
  assert.equal(empty.uncertain, true);
  assert.equal(empty.confidence, 0);
  const junk = splitAddress('hello world');
  assert.equal(junk.prefecture, null);
  assert.equal(junk.city, null);
  assert.equal(junk.uncertain, true);
});
