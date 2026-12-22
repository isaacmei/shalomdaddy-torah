'use strict';

// One implementation for the offline reader, plain script tags and Node tests.
const TorahReader = (() => {
  const books = {
    Genesis: ['创世记', '创', 'בראשית', 'gen', 'gn'],
    Exodus: ['出埃及记', '出', 'שמות', 'ex', 'exod', 'exo'],
    Leviticus: ['利未记', '利', 'ויקרא', 'lev', 'lv'],
    Numbers: ['民数记', '民', 'במדבר', 'num', 'nm'],
    Deuteronomy: ['申命记', '申', 'דברים', 'deut', 'dt', 'deu'],
  };

  function normalize(value) {
    return value.toLowerCase().normalize('NFKD').replace(/[\p{M}\p{P}\s]/gu, '');
  }

  function reference(input) {
    const parts = input.normalize('NFKC').trim().match(/^(.+?)\s*(\d{1,3})(?:\s*[:章]\s*(\d{1,3})\s*节?|章)?$/u);
    if (!parts) return null;
    const name = normalize(parts[1]);
    const book = Object.keys(books).find(k => [k, ...books[k]].some(alias => normalize(alias) === name));
    if (!book) return null;
    // Hebrew book names address the Hebrew numbering. Other aliases use CUV / WEBU.
    return { book, hebrew: name === books[book][2], chapter: Number(parts[2]),
      verse: parts[3] === undefined ? null : Number(parts[3]) };
  }

  function portions(cal, iso) {
    const rows = cal.weeks.filter(row => row.saturday);
    const inRange = iso >= shift(rows[0].date, -6) && iso <= rows.at(-1).date;
    const suggested = rows.find(row => row.date >= iso) || rows.at(-1);
    return { current: inRange ? suggested : null, suggested };
  }

  function shift(iso, days) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  // Slices use Hebrew versification. Adjacent rows can share a translation
  // label, even across a chapter boundary (Numbers 25:19 and 26:1).
  function groups(chapters, range) {
    const [book, startChapter, first, endChapter, last] = range;
    const result = [];
    for (let c = startChapter; c <= endChapter; c++) {
      const start = c === startChapter ? first : 1;
      const end = c === endChapter ? last : chapters[c].length;
      for (let n = start; n <= end; n++) {
        const [verse, he, label, zh, en] = chapters[c][n - 1];
        if (result.at(-1)?.label !== label) {
          result.push({book, hebrew: [], label, zh, en});
        }
        result.at(-1).hebrew.push({chapter: c, verse, he});
      }
    }
    return result;
  }

  function buildIndex(corpus) {
    const index = [];
    for (const book of Object.keys(books)) {
      const chapters = corpus[book];
      const end = Object.keys(chapters).length;
      for (const group of groups(chapters, [book, 1, 1, end, chapters[end].length])) {
        const [ch, span] = group.label.split(':');
        const numbers = span.split('–').map(Number);
        index.push({ group, chapter: Number(ch), from: numbers[0], to: numbers.at(-1),
          fields: [group.zh, group.en, group.hebrew.map(item => item.he).join(' ')].map(normalize) });
      }
    }
    return index;
  }

  function search(index, input) {
    const ref = reference(input);
    const term = normalize(input);
    if (!term) return [];
    return index.filter(({group, chapter, from, to, fields}) => {
      if (!ref) return fields.some(text => text.includes(term));
      if (ref.book !== group.book) return false;
      if (ref.hebrew) return group.hebrew.some(row =>
        row.chapter === ref.chapter && (ref.verse === null || row.verse === ref.verse));
      return ref.chapter === chapter && (ref.verse === null || (ref.verse >= from && ref.verse <= to));
    }).map(item => item.group);
  }

  return { books, normalize, reference, portions, groups, buildIndex, search };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TorahReader;
if (typeof window !== 'undefined') window.TORAH_TEXT = {};
