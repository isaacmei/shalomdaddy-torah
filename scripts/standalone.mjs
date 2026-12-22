// Produce a single self-contained HTML file that also works under file://.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = (file, encoding = 'utf8') => readFileSync(new URL('../public/' + file, import.meta.url), encoding);
const embed = (file, mime) => 'data:image/' + mime + ';base64,' + read('assets/' + file, 'base64');
const css = read('assets/site.css').replace('torah-scroll.webp', () => embed('torah-scroll.webp', 'webp'));
const scripts = [];
let html = read('index.html')
  .replace('assets/mark.png', () => embed('mark.png', 'png'))
  .replace('<link rel="stylesheet" href="assets/site.css">', () => '<style>\n' + css + '\n</style>')
  .replace(/<script src="(assets\/[\w.-]+\.js)" defer><\/script>\s*/g, (_, path) => {
    scripts.push('<script>\n' + read(path).replace(/<\/script/gi, '<\\/script') + '\n</script>');
    return '\n';
  });
if (html.includes('src="assets/') || !scripts.length || !css.includes('data:image/webp')) {
  throw new Error('Check for missing assets before packaging');
}
const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8');
html = html.replace('</body>', () => '<!--\n' + license + '-->\n' + scripts.join('\n') + '\n</body>');
const output = new URL('../dist/', import.meta.url);
mkdirSync(output, {recursive: true});
writeFileSync(new URL('ShalomDaddy-Torah.html', output), html);
console.log('Built dist/ShalomDaddy-Torah.html');
