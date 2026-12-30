// node tools/bake_crowd.cjs   (serve Playwright con Chromium)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const mt = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => fs.readFile(path.join(ROOT, path.normalize(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': mt[path.extname(q.url)] || 'application/octet-stream' }); r.end(d); }));
srv.listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => { console.log(e.message, e.stack); process.exit(1); }); p.on('console', m => /GPU|GL /.test(m.text()) || console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/tools/bake_crowd.html`); await p.waitForFunction('window.READY', null, { timeout: 55000 }); const o = await p.evaluate('OUT');
  for (const k of ['color', 'mask']) { const d = Buffer.from(o[k].split(',')[1], 'base64'); fs.writeFileSync(path.join(ROOT, `assets/crowd_${k}.webp`), d); console.log(k, d.length); } await b.close(); srv.close();
});
