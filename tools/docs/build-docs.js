// Builds the two PDF manuals from their HTML sources (docs/src) with the app's own Electron:
//   node_modules/.bin/electron tools/docs/build-docs.js            (Linux: xvfb-run -a … --no-sandbox)
// Writes docs/TACTIQ-ANALYST-User-Guide.pdf and docs/TACTIQ-ANALYST-Documentation.pdf.
// Two passes: the first finds the page of every heading (pdftotext, if installed) for the contents list,
// the second prints with those page numbers. Without pdftotext the contents list has no page numbers.
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), SRC = path.join(ROOT, 'docs', 'src'), OUT = path.join(ROOT, 'docs');
const VERSION = require(path.join(ROOT, 'package.json')).version;
const BOOKS = [
  { src: 'user-guide.html', out: 'TACTIQ-ANALYST-User-Guide.pdf', title: 'User Guide' },
  { src: 'documentation.html', out: 'TACTIQ-ANALYST-Documentation.pdf', title: 'Documentation' }
];
const only = process.argv.find(a => a.startsWith('--only='));

const PDF_OPTS = {
  printBackground: true, pageSize: 'A4', generateDocumentOutline: true, preferCSSPageSize: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="width:100%;font:8px Arial,sans-serif;color:#8a94a3;padding:0 14mm;display:flex;justify-content:space-between">
    <span>TACTIQ ANALYST ${VERSION}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  margins: { marginType: 'custom', top: 0.55, bottom: 0.6, left: 0.55, right: 0.55 }
};
// one window per book: load, print, put the page numbers into the contents list, print again
let win = null;
async function openBook(file) {
  // one window for every book (a second window's first load was stopped by Chromium)
  const w = win || (win = new BrowserWindow({ show: false, width: 1240, height: 1754, webPreferences: { sandbox: true } }));
  await w.loadFile(file);
  await w.webContents.executeJavaScript(`(async () => {
    document.querySelectorAll('[data-version]').forEach(e => e.textContent = ${JSON.stringify(VERSION)});
    await document.fonts.ready;
    await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    return true; })()`);
  return w;
}
async function setPages(w, toc) {
  await w.webContents.executeJavaScript(`(() => { const toc = ${JSON.stringify(toc)};
    document.querySelectorAll('.toc a[href^="#"]').forEach(a => { const s = a.querySelector('.pg'); if (s) s.textContent = toc[a.getAttribute('href').slice(1)] || ''; }); return true; })()`);
}
// heading id → page number: find each heading's text in the page texts of the first print
function pagesOf(pdf, file) {
  let pages;
  try {
    const tmp = path.join(os.tmpdir(), 'tq-docs-' + process.pid + '.pdf'); fs.writeFileSync(tmp, pdf);
    const txt = execFileSync('pdftotext', ['-layout', tmp, '-'], { maxBuffer: 64 << 20 }).toString(); fs.unlinkSync(tmp);
    pages = txt.split('\f').map(p => p.split('\n').map(l => l.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean));
  } catch (e) { console.log('  (no pdftotext – contents without page numbers)'); return {}; }
  const html = fs.readFileSync(file, 'utf8'), map = {};
  // the contents list itself is skipped: the body starts at the page with the hidden marker "tqbodystart"
  const body = pages.findIndex(p => p.some(l => l.includes('tqbodystart')));
  const re = /<h([12])[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g; let m, from = Math.max(0, body);
  // a heading is a line of its own: its words (a chapter number or a version badge around them allowed)
  const isHead = (l, key) => { const x = l.replace(/^\d+\s*/, ''); return x === key || x.startsWith(key + ' '); };
  while ((m = re.exec(html))) {
    const words = m[3].replace(/<span class="new">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    let hit = -1;
    for (let i = from; i < pages.length && hit < 0; i++) if (pages[i].some(l => isHead(l, words))) hit = i;
    if (hit < 0) for (let i = from; i < pages.length && hit < 0; i++) if (pages[i].some(l => l.includes(words.slice(0, 40)))) hit = i;
    if (hit >= 0) { map[m[2]] = hit + 1; from = hit; } else console.log('  heading not found: ' + words);
  }
  return map;
}
app.whenReady().then(async () => {
  try {
    for (const b of BOOKS) {
      if (only && !b.src.startsWith(only.slice(7))) continue;
      // <!--#include ref/x.html--> pulls in the reference tables made by dump-ref.js
      const src = fs.readFileSync(path.join(SRC, b.src), 'utf8').replace(/<!--#include ([\w./-]+)-->/g, (m, f) => fs.readFileSync(path.join(SRC, f), 'utf8'));
      const file = path.join(SRC, '_build-' + b.src); fs.writeFileSync(file, src);
      const w = await openBook(file);
      const first = await w.webContents.printToPDF(PDF_OPTS);
      const toc = pagesOf(first, file);
      let pdf = first;
      if (Object.keys(toc).length) { await setPages(w, toc); pdf = await w.webContents.printToPDF(PDF_OPTS); }
      fs.unlinkSync(file);
      fs.writeFileSync(path.join(OUT, b.out), pdf);
      console.log(`${b.out}: ${(pdf.length / 1048576).toFixed(1)} MB, ${Object.keys(toc).length} headings numbered`);
    }
  } catch (e) { console.error(e); process.exitCode = 1; }
  app.quit();
});
