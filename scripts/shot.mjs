import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:5174/';
const out = process.argv[3] || '/tmp/shot.png';
const theme = process.argv[4]; // optional: 'dark'

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
if (theme === 'dark') {
  // Click the theme toggle (moon/sun icon, last icon-btn in topbar).
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.topbar .icon-btn')];
    btns[btns.length - 1]?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
}
if (theme === 'flow') {
  await page.evaluate(() => {
    document.querySelector('[title="Flow / data pipeline editor"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 700));
}
if (theme === 'preview') {
  await page.evaluate(() => {
    [...document.querySelectorAll('.topbar .btn')].find((b) => b.textContent.includes('Preview'))?.click();
  });
  await new Promise((r) => setTimeout(r, 900));
}
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: out });
console.log('Console errors:', errors.length ? errors : 'none');
console.log('Saved', out);
await browser.close();
