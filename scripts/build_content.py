"""Build data from OSHB Torah XML, eBible cmn-cu89s USFM, and Hebcal JSON exports."""

import argparse
from collections import defaultdict
from datetime import date, timedelta
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit
import xml.etree.ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public' / 'assets'
NS = {'osis': 'http://www.bibletechnologies.net/2003/OSIS/namespace'}
BOOK_CODES = {
    'Genesis': ('Gen', 'GEN', '创世记'),
    'Exodus': ('Exod', 'EXO', '出埃及记'),
    'Leviticus': ('Lev', 'LEV', '利未记'),
    'Numbers': ('Num', 'NUM', '民数记'),
    'Deuteronomy': ('Deut', 'DEU', '申命记'),
}
READING_NAMES = {
    'Bereshit': '起初', 'Noach': '挪亚', 'Lech-Lecha': '离开本地',
    'Vayera': '向他显现', 'Chayei Sara': '撒拉的一生', 'Toldot': '以撒的后代',
    'Vayetzei': '雅各启程', 'Vayishlach': '雅各差遣使者', 'Vayeshev': '约瑟的梦',
    'Miketz': '两年之后', 'Vayigash': '犹大上前', 'Vayechi': '雅各最后的日子',
    'Shemot': '众人的名字', 'Vaera': '我曾显现', 'Bo': '往法老那里去',
    'Beshalach': '法老放人', 'Yitro': '叶忒罗', 'Mishpatim': '律例',
    'Terumah': '献礼', 'Tetzaveh': '你要吩咐', 'Ki Tisa': '清点人数',
    'Vayakhel': '摩西召集会众', 'Pekudei': '会幕的账目',
    'Vayikra': '他呼唤', 'Tzav': '你要命令', 'Shmini': '第八日',
    'Tazria': '生养', 'Metzora': '皮肤病的洁净礼', 'Achrei Mot': '在他们死后',
    'Kedoshim': '你们要圣洁', 'Emor': '你要告诉', 'Behar': '在西奈山上',
    'Bechukotai': '遵行我的律例',
    'Bamidbar': '在旷野', 'Nasso': '核点人数', 'Beha’alotcha': '点灯的时候',
    'Sh’lach': '差派探子', 'Korach': '可拉', 'Chukat': '律法的条例',
    'Balak': '巴勒', 'Pinchas': '非尼哈', 'Matot': '各支派', 'Masei': '行程',
    'Devarim': '摩西的话', 'Vaetchanan': '我恳求', 'Eikev': '如果你们听从',
    'Re’eh': '你看', 'Shoftim': '审判官', 'Ki Teitzei': '你出去时',
    'Ki Tavo': '进入那地', 'Nitzavim': '你们今日站立', 'Vayeilech': '摩西前去',
    'Ha’azinu': '侧耳听', 'Vezot Haberakhah': '这是祝福',
}
COMBINED = {
    'Achrei Mot-Kedoshim': ('Achrei Mot', 'Kedoshim'),
    'Behar-Bechukotai': ('Behar', 'Bechukotai'),
    'Chukat-Balak': ('Chukat', 'Balak'),
    'Matot-Masei': ('Matot', 'Masei'),
    'Nitzavim-Vayeilech': ('Nitzavim', 'Vayeilech'),
    'Tazria-Metzora': ('Tazria', 'Metzora'),
    'Vayakhel-Pekudei': ('Vayakhel', 'Pekudei'),
}
MONTHS = {
    'Tishrei': '提斯利月', 'Cheshvan': '赫什万月', 'Kislev': '基斯流月',
    'Tevet': '提别月', 'Sh’vat': '细罢特月', 'Shvat': '细罢特月',
    'Adar': '亚达月', 'Adar I': '第一亚达月', 'Adar II': '第二亚达月',
    'Nisan': '尼散月', 'Iyyar': '以雅珥月', 'Sivan': '西弯月', 'Tamuz': '搭模斯月',
    'Av': '亚笔月', 'Elul': '以禄月',
}


def hebrew_text(xml_path):
    chapters = defaultdict(dict)
    for verse in ET.parse(xml_path).findall('.//osis:verse', NS):
        _, chapter, number = verse.attrib['osisID'].split('.')
        chunks = []
        for node in verse:
            marker = node.get('type')
            if node.tag.endswith('}w'):
                word = ''.join(node.itertext()).replace('/', '').strip()
                if chunks and not chunks[-1].endswith('־'):
                    chunks.append(' ')
                chunks.append(word)
            elif marker in ('x-maqqef', 'x-sof-pasuq'):
                chunks.append(node.text)
            elif marker in ('x-paseq', 'x-reversednun'):
                chunks.append(' ' + node.text)
        raw = ''.join(chunks).strip()
        chapters[int(chapter)][int(number)] = re.sub(r'[\u0591-\u05AF]', '', raw)
    return chapters


def chinese_text(zip_file, code):
    filename = next(name for name in zip_file.namelist() if f'-{code}cmn-' in name)
    chapters = defaultdict(dict)
    chapter, start, end, lines = 0, 0, 0, []

    def save_verse():
        if not start:
            return
        raw = ''.join(lines)
        raw = re.sub(r'\\(?:f|x)\s.*?\\(?:f|x)\*', '', raw)
        raw = re.sub(r'\\\+?(?:pn|add|nd|wj|qt|it|bd|em)\*? ?', '', raw)
        raw = re.sub(r'[ \t]+', ' ', raw).strip()
        if not raw or '\\' in raw:
            raise ValueError(f'Unexpected USFM text at {code} {chapter}:{start} {raw!r}')
        label = f'{chapter}:{start}' if start == end else f'{chapter}:{start}–{end}'
        for number in range(start, end + 1):
            chapters[chapter][number] = (label, raw)

    for line in zip_file.read(filename).decode('utf-8-sig').splitlines():
        line = line.strip()
        chapter_marker = re.fullmatch(r'\\c\s+(\d+)', line)
        verse_marker = re.match(r'\\v\s+(\d+)(?:-(\d+))?\s*(.*)', line)
        if chapter_marker:
            save_verse()
            chapter = int(chapter_marker[1])
            start, end, lines = 0, 0, []
        elif verse_marker:
            save_verse()
            start, end = int(verse_marker[1]), int(verse_marker[2] or verse_marker[1])
            lines = [verse_marker[3]]
        elif start:
            continuation = re.match(r'\\(?:q\d*|m|p|li\d*)\s+(.+)', line)
            if continuation:
                lines.append(continuation[1])
            elif line and not line.startswith('\\'):
                lines.append(line)
    save_verse()
    return chapters


def chinese_slot(book, chapter, verse):
    # Hebrew versus Chinese chapter divisions. Chinese joined verses are handled by the USFM parser.
    if book == 'Genesis' and chapter == 32:
        return (31, 55) if verse == 1 else (32, verse - 1)
    if book == 'Exodus':
        if chapter == 7 and verse >= 26:
            return 8, verse - 25
        if chapter == 8:
            return 8, verse + 4
        if chapter == 21 and verse == 37:
            return 22, 1
        if chapter == 22:
            return 22, verse + 1
    if book == 'Leviticus':
        if chapter == 5 and verse >= 20:
            return 6, verse - 19
        if chapter == 6:
            return 6, verse + 7
    if book == 'Numbers':
        if chapter == 17:
            return (16, verse + 35) if verse <= 15 else (17, verse - 15)
        if chapter == 25 and verse == 19:
            return 26, 1
        if chapter == 30:
            return (29, 40) if verse == 1 else (30, verse - 1)
    if book == 'Deuteronomy':
        if chapter == 13:
            return (12, 32) if verse == 1 else (13, verse - 1)
        if chapter == 23:
            return (22, 30) if verse == 1 else (23, verse - 1)
        if chapter == 28 and verse == 69:
            return 29, 1
        if chapter == 29:
            return 29, verse + 1
    return chapter, verse


def make_book(book, hebrew, chinese):
    output = {}
    translations_used = set()
    for chapter, verses in hebrew.items():
        # The public Hebcal references count four commandments as one verse in these chapters.
        merged = {('Exodus', 20): 13, ('Deuteronomy', 5): 17}.get((book, chapter))
        output[chapter] = []
        for number, original in verses.items():
            if merged and merged < number <= merged + 3:
                continue
            number_list = list(range(number, number + 4)) if number == merged else [number]
            canonical = number - 3 if merged and number > merged else number
            slots = [chinese_slot(book, chapter, verse) for verse in number_list]
            translations_used.update(slots)
            translated = [chinese[translated_chapter][v] for translated_chapter, v in slots]
            label, text = translated[0]
            if len(translated) > 1:
                label += '–' + translated[-1][0].split(':')[-1]
                text = ' '.join(translation[1] for translation in translated)
                original = ' '.join(verses[verse] for verse in number_list)
            output[chapter].append([canonical, original, label, text])
    all_translations = {(chapter, verse) for chapter, verses in chinese.items() for verse in verses}
    assert translations_used == all_translations, (book, all_translations - translations_used)
    return output


def reading_name(title, region):
    if title in READING_NAMES:
        return READING_NAMES[title]
    if title in COMBINED:
        return '、'.join(READING_NAMES[part] for part in COMBINED[title])
    if title.startswith('Rosh Hashana'):
        return '犹太新年'
    if title.startswith('Sukkot'):
        return '住棚节' + ('中间日' if '(CH' in title else '')
    if title.startswith('Pesach'):
        return '逾越节' + ('中间日' if '(CH' in title else '')
    if title.startswith('Shavuot'):
        return '七七节'
    if title == 'Yom Kippur':
        return '赎罪日'
    if title == 'Shmini Atzeret':
        return '严肃会与托拉欢庆节' if region == 'il' else '第八日严肃会'
    if title == 'Simchat Torah':
        return '托拉欢庆节'
    raise ValueError(f'Unknown reading: {title}')


def reading_ranges(raw):
    ranges = []
    for part in raw.split('; '):
        match = re.fullmatch(r'([A-Za-z ]+) (\d.*)', part)
        if not match:
            raise ValueError(f'Unknown reference: {part}')
        book, verses = match.groups()
        if book not in BOOK_CODES:
            continue  # Liturgical readings from other biblical books remain in the source link.
        for span in verses.split(', '):
            full = re.fullmatch(r'(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?', span)
            if not full:
                raise ValueError(f'Unknown verse range: {span}')
            chapter, verse, end_chapter, end_verse = full.groups()
            ranges.append([book, int(chapter), int(verse), int(end_chapter or chapter), int(end_verse or verse)])
    return ranges


def parse_hebrew_date(raw):
    day, remainder = raw.split(' ', 1)
    month, year = remainder.rsplit(' ', 1)
    return int(day), MONTHS[month.replace("'", "’")], int(year)


def clean_link(raw):
    parsed = urlsplit(raw)
    return urlunsplit(parsed._replace(query='i=on' if 'i=on' in parsed.query else ''))


def make_festivals(events):
    festival_specs = {
        'chanukah': (r'^Chanukah: 1 Candle$', r'^Chanukah: 8th Day$', False),
        'purim': (r'^Purim$', r'^Purim$', True),
        'pesach': (r'^Pesach I$', r'^Pesach (?:VII|VIII)$', True),
        'shavuot': (r'^Shavuot(?: I)?$', r'^Shavuot(?: I| II)?$', True),
        'rosh': (r'^Rosh Hashana \d+$', r'^Rosh Hashana II$', True),
        'kippur': (r'^Yom Kippur$', r'^Yom Kippur$', True),
        'sukkot': (r'^Sukkot I$', r'^Sukkot VII \(Hoshana Raba\)$', True),
        'simchat': (r'^Shmini Atzeret$', r'^(?:Shmini Atzeret|Simchat Torah)$', True),
    }
    result = []
    for key, (start_pattern, end_pattern, previous_evening) in festival_specs.items():
        matches = [i for i, item in enumerate(events) if re.fullmatch(start_pattern, item['title'])]
        for i in matches:
            first = events[i]
            first_date = date.fromisoformat(first['date'])
            nearby = [item for item in events[i:] if item['date'] <= (first_date + timedelta(days=9)).isoformat()]
            end = next((item for item in reversed(nearby) if re.fullmatch(end_pattern, item['title'])), first)
            start = (first_date - timedelta(days=int(previous_evening))).isoformat()
            result.append({'key': key, 'start': start, 'end': end['date'], 'href': clean_link(end.get('link', first['link']))})
    return sorted(result, key=lambda festival: festival['start'])


def make_calendar(source, region, books):
    all_events = {}
    for path in sorted(source.glob(f'{region}-*.json')):
        for item in json.loads(path.read_text(encoding='utf-8'))['items']:
            all_events[item['date'], item['title']] = item
    events = sorted(all_events.values(), key=lambda event: event['date'])
    rows = {}
    for item in events:
        title = item['title']
        saturday = date.fromisoformat(item['date']).weekday() == 5
        is_portion = item['category'] == 'parashat'
        is_festival = item['category'] == 'holiday' and (item.get('yomtov') or '(CH' in title)
        closes_cycle = title == ('Shmini Atzeret' if region == 'il' else 'Simchat Torah')
        raw_range = item.get('leyning', {}).get('torah')
        if not raw_range or not ((saturday and (is_portion or is_festival)) or closes_cycle):
            continue
        if item['date'] in rows and not is_portion:
            continue
        reading = title.removeprefix('Parashat ')
        hd, hm, hy = parse_hebrew_date(item['hdate'])
        refs = reading_ranges(raw_range)
        assert refs, (region, reading, raw_range)
        for book, cs, vs, ce, ve in refs:
            assert vs <= len(books[book][cs]) and ve <= len(books[book][ce]), (region, raw_range)
        rows[item['date']] = {
            'date': item['date'], 'day': hd, 'month': hm, 'year': hy,
            'name': reading, 'zh': reading_name(reading, region),
            'he': item['hebrew'].removeprefix('פרשת '),
            'refs': refs, 'href': clean_link(item['link']),
            'portion': is_portion, 'saturday': saturday,
        }
    ordered = list(rows.values())
    shabbat_dates = [date.fromisoformat(row['date']) for row in ordered if row['saturday']]
    assert all(end - start == timedelta(days=7) for start, end in zip(shabbat_dates, shabbat_dates[1:])), region
    return {'weeks': ordered, 'festivals': make_festivals(events)}


def write_data(path, prefix, data):
    path.write_text(prefix + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Directory with the source downloads')
    args = parser.parse_args()
    with ZipFile(args.source / 'cuv-eb.zip') as chinese_archive:
        books = {
            name: make_book(name, hebrew_text(args.source / (xml + '.xml')), chinese_text(chinese_archive, usfm))
            for name, (xml, usfm, _) in BOOK_CODES.items()
        }
    calendars = {region: make_calendar(args.source, region, books) for region in ('il', 'diaspora')}
    for name, data in books.items():
        write_data(ASSETS / f'{name.lower()}.js', 'window.TORAH_TEXT[' + json.dumps(name) + '] = ', data)
    write_data(ASSETS / 'calendar.js', 'window.TORAH_CALENDARS = ', calendars)
    print('Paired Torah chapters:', {name: len(chapters) for name, chapters in books.items()})
    print('Calendar rows:', {region: len(cal['weeks']) for region, cal in calendars.items()})


if __name__ == '__main__':
    main()
