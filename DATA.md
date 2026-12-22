# Maintaining the text and calendars

The checked-in data work without any source downloads. Rebuilding the data is optional. Keep raw downloads outside the repository and review source terms on every update.

## Parallel text

Each chapter contains ordered arrays with five fields.

| Position | Field |
| --- | --- |
| 0 | Hebrew reading verse number, beginning at 1 |
| 1 | Hebrew text with vowels |
| 2 | Translation label, such as `24:29–30` |
| 3 | Chinese text for the label |
| 4 | English text for the same range |

Hebrew row numbers and translation labels can diverge. Several consecutive rows can share a single translated passage. The reader groups them before display and search. In particular, the last Hebrew row of Numbers 25 shares a translation with the first of Numbers 26. Do not join the books by array index.

To refresh just the English layer, obtain the five book JSON files from the [pinned dataset](https://github.com/ringletech/webu-open-bible/tree/44ce9156b77649adf11c0bbcee89c1d80e2c1f1c/json/books). For example, save `genesis/genesis.json` as `Genesis.json` in a local inputs directory. Use the same naming pattern for Exodus, Leviticus, Numbers and Deuteronomy. Run the following with Python 3.10 or newer.

```sh
python scripts/add_english.py ../inputs
npm test
npm run build
```

The importer checks the translation identifier, book, unique references and full English coverage before writing. It can be rerun against already enriched books.

## Refreshing the base corpus

For a complete refresh use an inputs directory containing the five English files above plus the following source material.

- OSIS XML from [Open Scriptures](https://github.com/openscriptures/morphhb/tree/master/wlc) named `Gen.xml`, `Exod.xml`, `Lev.xml`, `Num.xml` and `Deut.xml`.
- [Simplified CUV USFM](https://ebible.org/bible/details.php?id=cmn-cu89s) saved as `cuv-eb.zip`.
- JSON exports of the [Hebcal Jewish Calendar API](https://www.hebcal.com/home/195/jewish-calendar-rest-api) named `il-*.json` for Israel and `diaspora-*.json` for the Diaspora. Include weekly readings, major holidays, Hebrew dates and Torah reading ranges. Each export must have an items array with date, title, category, Hebrew title, hdate and link. Reading events also need leyning.torah. Include complete weeks at the boundaries.

```sh
python scripts/build_content.py ../inputs
python scripts/add_english.py ../inputs
npm test
npm run build
```

The first step writes four-field rows and both calendars. Always run the English step before packaging. The original Hebrew, Chinese and calendar inputs were sourced from the public ShalomDaddy reader. Their upstream releases were not pinned, so fresh exports can differ. Review changed rows and festival dates, then update coverage assertions and documentation together. The exported holiday dates are for study planning and do not calculate local sunset.
