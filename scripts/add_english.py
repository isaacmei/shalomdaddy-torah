"""Pair the English verses with the translation ranges used by the reader."""

import argparse
import json
from pathlib import Path

from build_content import ASSETS, BOOK_CODES, write_data


def add_english(book, chapters, english):
    verses = {}
    for row in english:
        key = row['chapter'], row['verse']
        if (key in verses or row['book'] != book or row['translation'] != 'WEBU'
                or not row['text'].strip()):
            raise ValueError(f'Invalid or duplicate {book} {key}')
        verses[key] = row['text']
    used = set()
    for chapter in chapters.values():
        for entry in chapter:
            chap, numbers = entry[2].split(':')
            ends = [int(v) for v in numbers.split('–')]
            keys = [(int(chap), n) for n in range(ends[0], ends[-1] + 1)]
            # Retain the complete translated span when CUV joins verses.
            # The reader deduplicates adjacent rows with this same label.
            entry[4:] = [' '.join(verses[key] for key in keys)]
            used.update(keys)
    if used != set(verses):
        raise ValueError(f'Unpaired English text in {book}: {set(verses) - used}')
    return chapters


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Directory with Genesis.json through Deuteronomy.json')
    source = parser.parse_args().source
    output = []
    for book in BOOK_CODES:
        path = ASSETS / f'{book.lower()}.js'
        prefix = 'window.TORAH_TEXT[' + json.dumps(book) + '] = '
        text = path.read_text(encoding='utf-8').strip().removeprefix(prefix).removesuffix(';')
        english = json.loads((source / f'{book}.json').read_text(encoding='utf-8'))
        output.append((path, prefix, add_english(book, json.loads(text), english)))
    for path, prefix, data in output:
        write_data(path, prefix, data)


if __name__ == '__main__':
    main()
