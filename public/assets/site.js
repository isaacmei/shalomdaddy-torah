'use strict';

const calendars = window.TORAH_CALENDARS;
const guides = window.TORAH_GUIDES;
const festivals = window.TORAH_FESTIVAL_GUIDES;
const corpus = window.TORAH_TEXT;

const names = Object.fromEntries(Object.entries(TorahReader.books).map(([key, aliases]) => [key, aliases[0]]));
const localCopy = location.protocol === 'file:';
const days = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' });
const today = days.format(new Date());
const PAGE_SIZE = 8;
const $ = id => document.getElementById(id);
const drafts = new Map();

const state = {
  region: 'il',
  date: '',
  lang: 'all',
  passage: 0,
  expanded: false,
  year: null,
  page: 0,
  showFestivals: false,
};
let shareTimer;

function getStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function weeks() {
  return calendars[state.region].weeks;
}

function shabbatWeeks() {
  return weeks().filter(week => week.saturday);
}

function thisWeek() {
  return TorahReader.portions(calendars[state.region], today).current;
}

function suggestedWeek() {
  return TorahReader.portions(calendars[state.region], today).suggested;
}

function selectedWeek() {
  return weeks().find(week => week.date === state.date);
}

function originalDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

function dateText(date, withYear = false) {
  const { y, m, d } = originalDate(date);
  return `${withYear ? `${y} 年 ` : ''}${m} 月 ${d} 日`;
}

function shortDate(date) {
  const { m, d } = originalDate(date);
  return `${m}.${String(d).padStart(2, '0')}`;
}

function refNumbers(ref) {
  const [, fromChapter, first, toChapter, last] = ref;
  const start = `${fromChapter}:${first}`;
  if (fromChapter !== toChapter) return `${start}–${toChapter}:${last}`;
  return first === last ? start : `${start}–${last}`;
}

function refText(ref) {
  return `${names[ref[0]]} ${refNumbers(ref)}`;
}

function linkToWeek(week, section = 'reading') {
  const url = new URL(localCopy ? 'https://shalomdaddytorah.site/' : location.href);
  url.search = '';
  url.searchParams.set('date', week.date);
  url.searchParams.set('calendar', state.region);
  url.hash = section;
  return url;
}

function setWeek(date, scroll = false) {
  const week = weeks().find(candidate => candidate.date === date);
  if (!week) return;
  state.date = week.date;
  state.passage = 0;
  state.expanded = false;
  const current = new URL(location.href);
  current.searchParams.set('calendar', state.region);
  current.searchParams.set('date', week.date);
  if (scroll) current.hash = 'reading';
  if (!localCopy && current.href !== location.href) history.pushState(null, '', current);
  if (state.year !== week.year || !$('calendar-search').value) {
    $('calendar-search').value = '';
    locateCalendarPage(week);
  }
  renderHeader();
  renderReading();
  renderGuide();
  renderNotes();
  renderCalendar();
  if (scroll) $('reading').scrollIntoView({ block: 'start' });
}

function weeklyGuide(week) {
  return guides[week.name];
}

function sourceLinks(items) {
  return items.map(item => {
    const link = el('a', 'text-action', item.title + ' ↗');
    try {
      const url = new URL(item.url);
      if (url.protocol !== 'https:') return el('span', '', item.title);
      link.href = url.href;
    } catch {
      return el('span', '', item.title);
    }
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  });
}

function renderHeader() {
  const active = selectedWeek();
  const current = thisWeek();
  const { m, d } = originalDate(active.date);
  const guide = weeklyGuide(active);
  $('outside').hidden = Boolean(current);
  $('outside').textContent = current ? '' : '当前日期超出内置日历范围，正在查阅存档。可在全年读经表中选择其他日期。';
  $('current-nav').textContent = current ? '本周经文' : '经文存档';
  document.title = active.zh + ' · ' + active.name + ' | ShalomDaddy Torah';
  const when = !current || active.date < current.date ? '历次经文' : '即将阅读';
  $('hero-kicker').textContent = active.date === current?.date ? '本周经文' : when;
  $('hero-title').textContent = active.zh;
  $('hero-he').textContent = guide?.he ?? active.he;
  $('hero-en').textContent = active.name;
  $('hero-intro').textContent = guide?.summary ?? (
    active.portion ? `本段选自《${names[active.refs[0][0]]}》${refNumbers(active.refs[0])}。` : '按节期读经表阅读当日特别经段。'
  );
  $('week-day').textContent = d;
  $('week-month').textContent = `${m} 月`;
  $('week-date').dateTime = active.date;
  $('week-date').textContent = `${dateText(active.date, true)} · ${active.saturday ? '安息日' : '节期读经'}`;
  $('week-hdate').textContent = `希伯来历 ${active.year} 年 · ${active.month} ${active.day} 日`;
  $('return-week').hidden = !current || current.date === active.date;
  $('previous').disabled = !shabbatWeeks().some(week => week.date < active.date);
  $('next').disabled = !shabbatWeeks().some(week => week.date > active.date);
  $('share-detail').hidden = true;
  $('share').lastChild.textContent = ' 分享';
  renderUpcoming();
}

function renderUpcoming() {
  const future = weeks().filter(week => week.date > state.date).slice(0, 3);
  const rows = future.map(week => {
    const item = el('a', 'upcoming-row');
    item.href = linkToWeek(week);
    item.dataset.week = week.date;
    const title = el('span');
    title.append(el('strong', '', week.zh), el('small', '', refText(week.refs[0])));
    const arrow = el('span', 'arrow', '→');
    arrow.setAttribute('aria-hidden', 'true');
    item.append(el('span', 'upcoming-date', shortDate(week.date)), title, arrow);
    return item;
  });
  $('upcoming').replaceChildren(...rows);
  $('upcoming-heading').closest('section').hidden = !rows.length;
}

function verseLine(number, text, language) {
  const line = el('div', 'verse-version');
  const verse = el('p', 'verse-' + language, text);
  verse.lang = language === 'zh' ? 'zh-CN' : language;
  if (language === 'he') verse.dir = 'rtl';
  line.append(el('span', 'verse-num', number), verse);
  return line;
}

function verseBlock(group, lang) {
  const block = el('div', 'verse-group');
  if (['he', 'both', 'all'].includes(lang)) {
    for (const item of group.hebrew) {
      block.append(verseLine(item.chapter + ':' + item.verse, item.he, 'he'));
    }
  }
  if (['zh', 'both', 'all'].includes(lang)) block.append(verseLine(group.label, group.zh, 'zh'));
  if (['en', 'all'].includes(lang)) block.append(verseLine(group.label, group.en, 'en'));
  return block;
}

function buildVerses(ref) {
  const result = document.createDocumentFragment();
  const groups = TorahReader.groups(corpus[ref[0]], ref);
  let chapter;
  for (const group of state.expanded ? groups : groups.slice(0, 2)) {
    const next = ['zh', 'en'].includes(state.lang) ? Number(group.label.split(':')[0]) : group.hebrew[0].chapter;
    if (state.expanded && next !== chapter) {
      chapter = next;
      result.append(el('h3', 'chapter-heading', '第 ' + chapter + ' 章'));
    }
    result.append(verseBlock(group, state.lang));
  }
  return result;
}

function renderPassageSelector(refs) {
  const container = $('range-switch');
  container.hidden = refs.length === 1;
  if (container.hidden) return;
  const label = el('label', '', '选择经段');
  label.htmlFor = 'passage';
  const select = el('select');
  select.id = 'passage';
  refs.forEach((ref, index) => {
    const option = el('option', '', refText(ref));
    option.value = index;
    select.append(option);
  });
  select.value = state.passage;
  select.addEventListener('change', () => {
    state.passage = Number(select.value);
    state.expanded = false;
    renderReading();
    $('passage').focus();
  });
  container.replaceChildren(label, select);
}

function renderReading() {
  const week = selectedWeek();
  const ref = week.refs[state.passage];
  const verseArea = $('verse-area');
  const heading = $('reading-heading');
  const expand = $('expand');
  heading.replaceChildren(document.createTextNode(`${names[ref[0]]} `), el('span', '', refNumbers(ref)));
  $('reading-reference').href = week.href;
  renderPassageSelector(week.refs);
  expand.setAttribute('aria-expanded', state.expanded);
  expand.textContent = state.expanded ? '收起全段' : '展开全段';
  $('reader-note').textContent = '经段按希伯来文编号。中文与英文保留译本节号，合节处一并显示。';
  verseArea.replaceChildren(buildVerses(ref));
  verseArea.setAttribute('aria-busy', 'false');
}

function renderGuide() {
  const week = selectedWeek();
  const guide = weeklyGuide(week);
  const [book, start, first] = week.refs[0];
  $('guide-heading').textContent = guide?.title ?? `${week.zh}怎么读？`;
  $('guide-intro').textContent = guide?.intro ?? `从《${names[book]}》${start}:${first} 开始读。先把起头的几节连起来读，留意人物如何出场，或经文把哪些话语和行动放在一起。`;
  const points = (guide?.points ?? []).map(([title, detail]) => {
    const point = el('div', 'guide-point');
    point.append(el('h3', '', title), el('p', '', detail));
    return point;
  });
  $('guide-points').replaceChildren(...points);
  const sourceItems = guide?.sources ?? [];
  $('guide-sources').hidden = !sourceItems.length;
  $('guide-sources').replaceChildren(...sourceLinks(sourceItems));
  $('guide-reference').hidden = sourceItems.length > 0;
  $('guide-reference').href = guide?.href ?? week.href;
  $('note-prompt').textContent = guide?.prompt ?? '这段经文里，你想再读的是哪一句？留下节号和你的问题。';
}

function noteKey() {
  const week = selectedWeek();
  return `shalomdaddy/torah/notes/${week.date}/${week.name}`;
}

function renderNotes() {
  $('note').value = drafts.get(noteKey()) ?? getStored(noteKey()) ?? '';
  $('note-status').textContent = drafts.has(noteKey()) ? '有未保存的修改' : '仅保存在这台设备';
}

function showYears() {
  const items = weeks();
  const years = [...new Set(items.map(week => week.year))];
  $('calendar-year').replaceChildren(...years.map(year => {
    const option = el('option', '', `希伯来历 ${year} 年${year === years.at(-1) ? "（部分）" : ""}`);
    option.value = year;
    return option;
  }));
  $('calendar-year').value = state.year;
}

function normalized(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0591-\u05c7\u0300-\u036f\u2019'\s]/g, '');
}

function rowMatches(week, search) {
  const titles = week.refs.flatMap(ref => [refText(ref), ref[0], TorahReader.books[ref[0]][2]]);
  const combined = [week.zh, week.name, week.he, week.date, dateText(week.date), ...titles].join(' ');
  return normalized(combined).includes(search);
}

function renderCalendar() {
  const query = normalized($('calendar-search').value.trim());
  const rows = weeks().filter(week => week.year === state.year && (!query || rowMatches(week, query)));
  const maxPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  state.page = Math.min(state.page, maxPage);
  const renderRow = week => {
    const tr = el('tr', week.date === state.date ? 'current-row' : '');
    const readingName = el('td');
    readingName.append(el('strong', '', week.zh), el('small', '', week.portion ? week.name : '节期经段'));
    const dateCell = el('td', '', dateText(week.date, true));
    const actionCell = el('td');
    const link = el('a', 'plain-button', '阅读 →');
    link.href = linkToWeek(week);
    link.dataset.week = week.date;
    link.setAttribute('aria-label', `阅读${week.zh}，${dateText(week.date, true)}`);
    actionCell.append(link);
    tr.append(dateCell, readingName, el('td', 'range-column', refText(week.refs[0])), actionCell);
    return tr;
  };
  const start = state.page * PAGE_SIZE;
  $('calendar-body').replaceChildren(...rows.slice(start, start + PAGE_SIZE).map(renderRow));
  $('calendar-empty').hidden = rows.length > 0;
  $('calendar-page').textContent = rows.length ? `${state.page + 1} / ${maxPage + 1} 页 · ${rows.length} 条` : '0 条';
  $('calendar-prev').disabled = !state.page;
  $('calendar-next').disabled = state.page >= maxPage;
}

function locateCalendarPage(week) {
  state.year = week.year;
  const index = weeks().filter(row => row.year === week.year).findIndex(row => row.date === week.date);
  state.page = Math.max(0, Math.floor(index / PAGE_SIZE));
  showYears();
}

function renderFestivals() {
  const upcoming = calendars[state.region].festivals.filter(festival => festival.end >= today);
  const cards = upcoming.slice(0, state.showFestivals ? 8 : 3).map(festival => {
    const guide = festivals[festival.key];
    const card = el('article', 'card festival-card');
    const date = el('time', '', `${dateText(festival.start, true)}傍晚 – ${dateText(festival.end)}晚`);
    date.dateTime = festival.start;
    const heading = el('h3', '', guide.title);
    const hebrew = el('bdi', 'festival-hebrew', guide.he);
    hebrew.lang = 'he';
    hebrew.dir = 'rtl';
    heading.append(hebrew);
    const link = el('a', 'text-action', '节期日期 ↗');
    link.href = festival.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    card.append(date, heading, el('p', '', guide.text), link);
    return card;
  });
  $('festival-subtitle').textContent = `按${state.region === 'il' ? '以色列历' : '海外历'}查看接下来的节期。时间按当地傍晚标示。`;
  $('festival-list').replaceChildren(...cards);
  if (!cards.length) $('festival-list').append(el('p', 'muted', '当前日历范围内的节期已结束。'));
  $('festival-more').hidden = upcoming.length <= 3;
  $('festival-more').setAttribute('aria-expanded', state.showFestivals);
  $('festival-more').textContent = state.showFestivals ? '收起节期 ↑' : '显示更多节期 ↓';
}

function restoreFromUrl() {
  const locationParams = new URL(location.href).searchParams;
  state.region = locationParams.get('calendar') === 'diaspora' ? 'diaspora' : 'il';
  const selected = weeks().find(week => week.date === locationParams.get('date'));
  const week = selected ?? suggestedWeek();
  state.date = week.date;
  state.passage = 0;
  state.expanded = false;
  $('region').value = state.region;
  $('calendar-search').value = '';
  locateCalendarPage(week);
  renderHeader();
  renderReading();
  renderGuide();
  renderNotes();
  renderCalendar();
  renderFestivals();
}

function stepWeek(direction) {
  const nearby = shabbatWeeks().filter(week => direction < 0 ? week.date < state.date : week.date > state.date);
  const target = direction < 0 ? nearby[nearby.length - 1] : nearby[0];
  if (target) setWeek(target.date);
}

$('region').addEventListener('change', event => {
  state.region = event.target.value;
  const week = selectedWeek() ?? weeks().find(candidate => candidate.saturday && candidate.date > state.date)
    ?? suggestedWeek();
  $('calendar-search').value = '';
  locateCalendarPage(week);
  setWeek(week.date);
  renderFestivals();
});
$('previous').addEventListener('click', () => stepWeek(-1));
$('next').addEventListener('click', () => stepWeek(1));
$('return-week').addEventListener('click', () => setWeek(thisWeek().date));
$('current-nav').addEventListener('click', event => {
  if (!thisWeek()) return;
  event.preventDefault();
  locateCalendarPage(thisWeek());
  $('calendar-search').value = '';
  setWeek(thisWeek().date, true);
});
$('brand').addEventListener('click', () => {
  if (thisWeek() && state.date !== thisWeek().date) setWeek(thisWeek().date);
});
$('share').addEventListener('click', async () => {
  const url = linkToWeek(selectedWeek()).href;
  $('share-detail').querySelector('label').textContent = localCopy ? '主站对应周次的链接' : '这周的阅读链接';
  const button = $('share');
  clearTimeout(shareTimer);
  try {
    await navigator.clipboard.writeText(url);
    button.lastChild.textContent = localCopy ? ' 已复制主站链接' : ' 已复制';
    $('live-status').textContent = '本周经文链接已复制。';
    shareTimer = setTimeout(() => { button.lastChild.textContent = ' 分享'; }, 2400);
  } catch {
    $('share-detail').hidden = false;
    $('share-url').value = url;
    $('share-url').select();
  }
});
$('expand').addEventListener('click', () => {
  state.expanded = !state.expanded;
  renderReading();
  $('reading').scrollIntoView({ block: 'start' });
});
document.querySelector('.view-switch').addEventListener('change', event => {
  state.lang = event.target.value;
  renderReading();
});
$('note').addEventListener('input', event => {
  drafts.set(noteKey(), event.target.value);
  $('note-status').textContent = '有未保存的修改';
});
$('note-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = $('note').value.trim();
  const key = noteKey();
  try {
    if (text) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
    drafts.delete(key);
    $('note-status').textContent = text ? '已保存到这台设备' : '此周笔记已清空';
  } catch {
    $('note-status').textContent = '此浏览器暂时无法保存笔记';
  }
});
$('calendar-year').addEventListener('change', event => {
  state.year = Number(event.target.value);
  state.page = 0;
  renderCalendar();
});
$('calendar-search').addEventListener('input', () => {
  state.page = 0;
  renderCalendar();
});
$('calendar-prev').addEventListener('click', () => { state.page--; renderCalendar(); });
$('calendar-next').addEventListener('click', () => { state.page++; renderCalendar(); });
$('festival-more').addEventListener('click', () => {
  state.showFestivals = !state.showFestivals;
  renderFestivals();
});
document.addEventListener('click', event => {
  const target = event.target.closest('[data-week]');
  if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  setWeek(target.dataset.week, true);
});
if (!localCopy) window.addEventListener('popstate', () => {
  const params = new URL(location.href).searchParams;
  const cal = params.get('calendar') === 'diaspora' ? 'diaspora' : 'il';
  const date = params.get('date') || TorahReader.portions(calendars[cal], today).suggested.date;
  if (cal !== state.region || date !== state.date) restoreFromUrl();
});
restoreFromUrl();

const dialog = $('lookup');
const searchHelp = '支持中文、英文和希伯来文。用中文或英文卷名查译本节号，用希伯来卷名查原文节号。';
const batchSize = 12;
let searchIndex;
let matches = [];
let cursor = 0;
$('lookup-info').textContent = searchHelp;
$('open-search').addEventListener('click', () => {
  dialog.showModal();
  $('query').focus();
});
$('close-search').addEventListener('click', () => dialog.close());

function showBatch() {
  const end = Math.min(cursor + batchSize, matches.length);
  const fragment = document.createDocumentFragment();
  for (; cursor < end; cursor++) {
    const group = matches[cursor];
    const entry = el('article', 'match');
    const header = el('div', 'match-header');
    header.append(el('h3', '', names[group.book] + ' ' + group.label));
    header.append(el('span', '', group.book));
    entry.append(header, verseBlock(group, 'all'));
    fragment.append(entry);
  }
  $('matches').append(fragment);
  $('lookup-info').textContent = matches.length
    ? '共 ' + matches.length + ' 处，已显示 ' + cursor + ' 处。标题使用中文译本节号。'
    : '没有找到相符的经文。请检查卷名或换一个关键词。';
  $('more-matches').hidden = cursor >= matches.length;
}

function runSearch() {
  const query = $('query').value.trim();
  $('matches').replaceChildren();
  dialog.scrollTop = 0;
  $('more-matches').hidden = true;
  if (!TorahReader.normalize(query)) {
    $('lookup-info').textContent = searchHelp;
    return;
  }
  searchIndex ??= TorahReader.buildIndex(corpus);
  matches = TorahReader.search(searchIndex, query);
  cursor = 0;
  showBatch();
}
$('more-matches').addEventListener('click', showBatch);
$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  runSearch();
});
$('query').addEventListener('input', () => {
  if (!$('query').value) runSearch();
});
for (const btn of dialog.querySelectorAll('[data-query]')) {
  btn.addEventListener('click', () => {
    $('query').value = btn.dataset.query;
    runSearch();
  });
}

$('export-notes').addEventListener('click', () => {
  const notes = new Map();
  const prefix = 'shalomdaddy/torah/notes/';
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) notes.set(key.slice(prefix.length), localStorage.getItem(key));
    }
  } catch {
    $('note-status').textContent = '无法读取本地笔记，请先复制笔记文字。';
    return;
  }
  if (!notes.size) {
    $('note-status').textContent = '没有已保存的笔记，请先保存。';
    return;
  }
  const body = [...notes].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key.replace('/', ' · ') + '\n' + value).join('\n\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', body], { type: 'text/plain;charset=utf-8' }));
  const anchor = el('a');
  anchor.download = 'ShalomDaddy-Notes-' + today + '.txt';
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('note-status').textContent = '已导出 ' + notes.size + ' 篇已保存的笔记。';
});
