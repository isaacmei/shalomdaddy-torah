# ShalomDaddy Torah · 每周托拉

Read the five books of the Torah in **Hebrew, Simplified Chinese and English**. Compare verse numbers, look up a phrase without typing Hebrew vowels, and switch between the Israel and Diaspora reading schedules.

This is the standalone edition of the reader from [ShalomDaddy](https://shalomdaddytorah.site/). Its Chinese interface, full texts and reading calendars work offline. The public site has a separate release cycle and editorial content.

[中文说明](#中文说明) · [Text sources and licensing](NOTICE.md) · [Contributing](CONTRIBUTING.md)

## Start reading

Download the source ZIP, extract it, and open [public/index.html](public/index.html) in a modern browser. Keep the assets folder beside the HTML file. No sign-in, package installation, API key or server is required.

1. Open **查经文** in the top navigation. Try one of the queries below.
2. Choose **三语对照** for three languages, **中希对照** for Chinese and Hebrew, or a single language.
3. Choose **展开全段** to read the complete passage. Some dates include multiple readings. Use **选择经段** to switch between them.
4. Select **以色列历** for Israel or **海外历** for the Diaspora. The two calendars can differ on the same Saturday.

| Query | What to look for |
| --- | --- |
| `创 49:27`, `Gen 49:27`, `בראשית 49:27` | The blessing of Benjamin in parallel |
| `便雅悯`, `Benjamin`, `בנימין` | Occurrences of each spelling throughout the Torah |
| `בראשית 32:1` and `Genesis 31:55` | Two numbering systems for the same passage |
| `Exodus 20:16` | A single Hebrew reading row aligned with a four-verse translation span |

The index uses substring matching, with punctuation, spacing, case and combining marks normalized. It does not perform semantic search. Hebrew book names select Hebrew numbering. Chinese and English names select translation numbering. Where a translation joins verses, the reader shows the full span.

## Dates and privacy

The default week ends on the next Saturday, including today if it is Saturday, using the Shanghai civil date at page load. Both tables cover every Shabbat from 27 September 2025 through 27 September 2031, plus selected festival readings. The final Hebrew year is partial. Outside this range the app labels the nearest entry as an archive. For candle lighting or local sunset times, consult a local calendar.

Notes are saved to browser storage for the selected date and portion. Select **保存笔记** before exporting with **导出全部笔记**. Moving the HTML file, clearing site data or using private browsing can affect saved notes. Export a text backup before changing devices. The reader makes no background requests. Links to external study resources require a connection. In a local file the share button copies a link to the corresponding week on the public site, without local paths or notes.

## Development

Node.js 20 or newer is sufficient. All tests and the packaging step use the standard library.

```sh
npm test
npm run build
```

The build produces `dist/ShalomDaddy-Torah.html`, including the photograph, all texts and both calendars. To serve the web version, publish the **contents of public/** on a static host, including subdirectory hosts. For a local preview with Python, run `python -m http.server 8000 --bind 127.0.0.1 --directory public`.

- [reader.js](public/assets/reader.js) handles normalization, verse grouping, reference parsing and calendar selection.
- [site.js](public/assets/site.js) handles the interface and local notes.
- [editorial.js](public/assets/editorial.js) contains selected Chinese study guides. Other weeks have a short reading prompt.
- [Data maintenance](DATA.md) describes the source formats, rebuild steps and validation.

The MIT license applies to the software. See [NOTICE.md](NOTICE.md) for third-party material, including the Hebcal attribution.

## 中文说明

**每周托拉**提供摩西五经的希伯来原文、简体中文和英文对照。下载并解压源码后，用浏览器打开 `public/index.html` 即可阅读。整套经文、日历和检索都能离线使用。

- **本周经文**按北京时间选择本周六。切换以色列历与海外历，可以对照同一天的不同安排。日历覆盖 2025 年 9 月 27 日至 2031 年 9 月 27 日的每个安息日。
- **查经文**支持输入「创世记 49:27」「创 49:27」「Gen 49:27」，也可以搜「便雅悯」或「בנימין」。中文和英文卷名按译本节号查询，希伯来卷名按原文节号查询。
- **全年读经**可以按希伯来历年份、日期、卷名或经段名筛选。遇到节期附加经段，请在阅读区切换经段。
- **共读笔记**保存在当前浏览器。先保存，再点「导出全部笔记」备份。更换设备、移动文件或清理浏览器数据前，请先导出。
- **离线单文件**可用 Node.js 20 或更高版本运行 `npm run build` 生成。程序无需安装依赖。原站的在线编辑功能和读者资料不包含在本项目中。

经文、历法与图片来源见 [NOTICE.md](NOTICE.md)。欢迎通过 Issue 提交带卷名、章节、日期和地区的勘误。
