import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const url = process.argv[2] || 'http://localhost:5174/';
const dir = '/tmp/claude-1000/-home-cihad-Projects-reporter/e4d38604-5d23-4d83-9522-82efedf7cb32/scratchpad/downloads';
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const client = await page.target().createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });

await page.goto(url, { waitUntil: 'networkidle0' });

async function clickExport(label) {
  await page.evaluate(() => {
    [...document.querySelectorAll('.topbar .btn')].find((b) => b.textContent.includes('Export'))?.click();
  });
  await new Promise((r) => setTimeout(r, 150));
  await page.evaluate((lbl) => {
    [...document.querySelectorAll('.menu .menu-item')].find((b) => b.textContent.includes(lbl))?.click();
  }, label);
  await new Promise((r) => setTimeout(r, 1500));
}

for (const [label, name] of [['HTML', 'html'], ['Excel', 'xlsx'], ['PNG', 'png'], ['PDF', 'pdf']]) {
  await clickExport(label);
  console.log(`Exported ${name}`);
}
await new Promise((r) => setTimeout(r, 1500));

console.log('Errors:', errors.length ? errors : 'none');
console.log('Files:', readdirSync(dir));
await browser.close();
