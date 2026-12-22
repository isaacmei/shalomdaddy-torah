'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = {};
const assets = path.resolve(__dirname, '..', 'public', 'assets');
const reader = require(path.join(assets, 'reader.js'));
for (const name of [...Object.keys(reader.books), 'calendar', 'editorial']) {
  require(path.join(assets, name.toLowerCase() + '.js'));
}
const { TORAH_TEXT: text, TORAH_CALENDARS: calendars, TORAH_FESTIVAL_GUIDES: holidays } = window;
const index = reader.buildIndex(text);
const search = query => reader.search(index, query);
const saturday = (day, region = 'il') => reader.portions(calendars[region], day).current;

test('all 187 chapters have sequential Hebrew rows and nonempty parallel text', () => {
  const counts = { Genesis: 50, Exodus: 40, Leviticus: 27, Numbers: 36, Deuteronomy: 34 };
  let total = 0;
  for (const [name, book] of Object.entries(text)) {
    assert.equal(Object.keys(book).length, counts[name]);
    for (const chapter of Object.values(book)) chapter.forEach(([number, he, label, zh, en], i) => {
      assert.equal(i + 1, number);
      assert.match(he, /[א-ת]/u);
      assert.match(label, /^\d+:\d+(–\d+)?$/u);
      assert.match(zh, /\p{Script=Han}/u);
      assert.match(en, /[a-z]/i);
      total++;
    });
  }
  assert.equal(total, 5847);
  assert.equal(index.length, 5819);
});

for (const [region, calendar] of Object.entries(calendars)) {
  test(region + ' covers every Shabbat in the advertised date range', () => {
    const saturdays = calendar.weeks.filter(item => item.saturday);
    assert.equal(saturdays.at(0).date, '2025-09-27');
    assert.equal(saturdays.at(-1).date, '2031-09-27');
    assert.equal(saturdays.length, 314);
    for (let i = 0; i < saturdays.length; i++) {
      const date = Date.parse(saturdays[i].date);
      assert.equal(new Date(date).getUTCDay(), 6);
      if (i) assert.equal(date - Date.parse(saturdays[i - 1].date), 604800000);
    }
  });

  test(region + ' reading spans resolve, cover the whole corpus and link to Hebcal', () => {
    const seen = new Set();
    const dates = new Set();
    for (const row of calendar.weeks) {
      assert.ok(!dates.has(row.date));
      dates.add(row.date);
      assert.match(row.href, /^https:\/\/(www\.)?hebcal\.com\//);
      assert.ok(row.refs.length && row.zh && row.he);
      for (const ref of row.refs) {
        const rows = reader.groups(text[ref[0]], ref);
        assert.ok(rows.length > 0, String(ref));
        for (const {book, hebrew} of rows) {
          for (const {chapter, verse} of hebrew) seen.add([book,chapter,verse].join('/'));
        }
      }
    }
    assert.equal(seen.size, 5847);
    for (const f of calendar.festivals) {
      assert.ok(holidays[f.key] && f.start <= f.end);
      assert.match(f.href, /^https:\/\/(www\.)?hebcal\.com\//);
    }
  });
}

test('a Saturday belongs to itself, and Sunday rolls to the following reading', () => {
  const week = saturday('2026-12-22');
  assert.equal(week.date, '2026-12-26');
  assert.equal(week.name, 'Vayechi');
  assert.deepEqual(week.refs, [['Genesis', 47, 28, 50, 26]]);
  assert.equal(saturday('2026-12-26'), week);
  assert.equal(saturday('2026-12-27').name, 'Shemot');
});

test('festival divergence and reunion of the two cycles', () => {
  assert.equal(saturday('2027-06-12').name, 'Nasso');
  assert.equal(saturday('2027-06-12', 'diaspora').name, 'Shavuot II');
  assert.equal(saturday('2027-07-17', 'diaspora').name, 'Chukat-Balak');
  assert.equal(saturday('2027-07-24', 'diaspora').name, saturday('2027-07-24').name);
});

test('no current reading claimed beyond the calendar', () => {
  assert.equal(saturday('2040-01-01'), null);
  assert.equal(saturday('2024-10-01'), null);
});

test('chapter differences use the selected numbering convention', () => {
  assert.deepEqual(search('בראשית 32:1'), search('创世记31章55节'));
  assert.deepEqual(search('创 32：1'), search('בראשית 32:2'));
  assert.deepEqual(search('שמות 7:26'), search('Exodus 8:1'));
  assert.deepEqual(search('ויקרא 5:20'), search('利 6:1'));
  assert.deepEqual(search('דברים 13:1'), search('申命记 12:32'));
});

test('joined verses and the cross-chapter join appear once', () => {
  assert.equal(search('Gen 24:29')[0].hebrew.length, 2);
  assert.deepEqual(search('Genesis 24:30'), search('创24:29'));
  assert.equal(search('出20:16')[0].label, '20:13–16');
  assert.equal(search('Num 26:1')[0].hebrew.length, 2);
  assert.deepEqual(search('במדבר 25:19'), search('במדבר 26:1'));
});

test('Unicode, punctuation, vowels and all three languages', () => {
  const first = search('Gen. 1:1')[0];
  assert.ok(search('起初，神创造').includes(first));
  assert.ok(search('IN THE BEGINNING').includes(first));
  assert.ok(search('בְּרֵאשִׁית').includes(first));
  assert.deepEqual(search('בראשית'), search('בְּרֵאשִׁית'));
  const wolf = search('创49:27')[0];
  for (const word of ['便雅悯','wolf','זאב']) assert.ok(search(word).includes(wolf));
  assert.equal(search('Deut 34').length, 12);
  for (const q of ['', '…', '0', '创 1:0', 'Genesis 51', 'Gen 1:99', '<script>']) assert.deepEqual(search(q), []);
});

test('the public application has no remote runtime, publication or tracking hook', () => {
  const html = fs.readFileSync(path.resolve(assets, '../index.html'), 'utf8');
  for (const [,file] of html.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)) {
    assert.ok(fs.existsSync(path.resolve(assets, '..', file)), file);
  }
  for (const file of ['site.js', 'reader.js']) {
    const script = fs.readFileSync(path.join(assets, file), 'utf8');
    assert.doesNotMatch(script, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/);
  }
});

test('all translation ranges are consecutive and span 5,852 numbered verses', () => {
  let total = 0;
  const next = new Map();
  for (const {group, chapter, from, to} of index) {
    const key = group.book + ' ' + chapter;
    assert.equal(from, next.get(key) ?? 1, key);
    assert.ok(to >= from);
    next.set(key, to + 1);
    total += to - from + 1;
  }
  assert.equal(next.size, 187);
  assert.equal(total, 5852);
});

test('Hebrew rows with one translation label repeat exactly the same translation', () => {
  for (const [book, chapters] of Object.entries(text)) {
    const pairs = new Map();
    for (const [, , label, zh, en] of Object.values(chapters).flat()) {
      if (pairs.has(label)) assert.deepEqual(pairs.get(label), [zh, en], book + ' ' + label);
      pairs.set(label, [zh, en]);
    }
  }
});
