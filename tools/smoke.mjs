import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isAllowedPreviewFile } from './preview.mjs';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

async function checkRemoteUrl(baseUrl) {
  const expected = readFileSync(new URL('../version.js', import.meta.url), 'utf8').match(/RELEASE\s*=\s*'([^']+)'/)?.[1] || '';
  const target = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const [home, ver, offline] = await Promise.all([
    fetch(target),
    fetch(target + 'version.js'),
    fetch(target + 'offline.html')
  ]);
  const issues = [];
  if (!home.ok) issues.push(`index HTTP ${home.status}`);
  if (!ver.ok) issues.push(`version.js HTTP ${ver.status}`);
  if (!offline.ok) issues.push(`offline.html HTTP ${offline.status}`);
  const verText = ver.ok ? await ver.text() : '';
  if (expected && !verText.includes(expected)) issues.push(`version mismatch: expected ${expected}`);
  if (issues.length) {
    console.error('FAIL pages-smoke:', issues.join('; '));
    process.exit(1);
  }
  console.log(`PASS pages-smoke: ${target} (${expected || 'ok'}, index/version/offline 200)`);
}

async function runBrowserSmoke() {
  let playwright;
  try {
    playwright = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
  } catch {
    console.error('FAIL smoke: playwright not installed. Run inside GitHub Actions or set PLAYWRIGHT_PATH.');
    process.exit(1);
  }

  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (isAllowedPreviewFile(file)) {
      try {
        const data = await readFile(new URL('../' + file, import.meta.url));
        res.writeHead(200, { 'Content-Type': types[extname(file)] || 'text/plain; charset=utf-8' });
        res.end(data);
        return;
      } catch { /* fallthrough 404 */ }
    }
    res.writeHead(404).end();
  });

  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  const launchOptions = {
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  };
  if (process.env.TEST_BROWSER) launchOptions.channel = process.env.TEST_BROWSER;

  const browser = await playwright.chromium.launch(launchOptions);
  const failures = [];
  const viewports = [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'mobile', width: 390, height: 844 },
    { name: 'landscape', width: 844, height: 390 }
  ];

  try {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'zh-TW' });
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${port}` });
      const page = await ctx.newPage();
      page.on('console', msg => { if (msg.type() === 'error') failures.push(`[${vp.name}] console.error: ${msg.text()}`); });
      page.on('pageerror', err => failures.push(`[${vp.name}] pageerror: ${err.message}`));
      page.on('response', res => { if (res.status() >= 400) failures.push(`[${vp.name}] HTTP ${res.status()}: ${res.url()}`); });
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#shutter:enabled', { timeout: 8000 });
      const check = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const shutter = document.getElementById('shutter').getBoundingClientRect();
        const help = document.getElementById('help').getBoundingClientRect();
        const inView = r => r.top >= -1 && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
        return { overflow, shutterOk: inView(shutter), helpOk: inView(help) && help.width >= 44 && help.height >= 44 };
      });
      if (check.overflow) failures.push(`[${vp.name}] horizontal overflow detected`);
      if (!check.shutterOk) failures.push(`[${vp.name}] #shutter out of viewport`);
      if (!check.helpOk) failures.push(`[${vp.name}] #help out of viewport or <44px`);
      await ctx.close();
    }

    // Core interaction, corrupt JSON degradation, R053 share toast, shortcuts & localStorage reload.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW' });
    await ctx.addInitScript(() => {
      window.__copied = '';
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async text => { window.__copied = text; } },
        configurable: true
      });
    });
    const page = await ctx.newPage();
    page.on('console', msg => { if (msg.type() === 'error') failures.push(`[core] console.error: ${msg.text()}`); });
    page.on('pageerror', err => failures.push(`[core] pageerror: ${err.message}`));
    page.on('response', res => { if (res.status() >= 400) failures.push(`[core] HTTP ${res.status()}: ${res.url()}`); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#shutter:enabled', { timeout: 8000 });
    await page.evaluate(() => localStorage.setItem('same-frame.prefs', '{corrupt-json'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#shutter:enabled', { timeout: 8000 });
    await page.keyboard.press('?');
    if (!await page.locator('#info[open]').isVisible()) failures.push('[core] ? shortcut did not open #info');
    const beforeY = await page.locator('.pref').evaluate(n => n.getBoundingClientRect().top);
    await page.locator('#shareApp').click();
    await page.waitForSelector('#shareAppStatus.visible', { timeout: 2000 });
    const afterY = await page.locator('.pref').evaluate(n => n.getBoundingClientRect().top);
    if (Math.abs(afterY - beforeY) > 1) failures.push(`[core] share toast shifted layout (${beforeY} -> ${afterY})`);
    const copied = await page.evaluate(() => window.__copied);
    if (!copied.startsWith('https://peterkuo.github.io/same-frame/?lang=')) failures.push(`[core] bad share url: ${copied}`);
    await page.locator('#opacity').evaluate(n => { n.value = '45'; n.dispatchEvent(new Event('input')); n.dispatchEvent(new Event('change')); });
    await page.keyboard.press('Escape');
    if (await page.locator('#info[open]').isVisible()) failures.push('[core] Esc did not close #info');
    await page.locator('#shutter').click();
    await page.waitForSelector('#ghost:visible', { timeout: 4000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('total').textContent === '1', { timeout: 4000 });
    if (await page.locator('#opacity').inputValue() !== '45') failures.push('[core] opacity did not persist after reload');
    await page.goto(pathToFileURL(resolve('offline.html')).href, { waitUntil: 'domcontentloaded' });
    if (!await page.locator('#shareApp').count()) failures.push('[offline] missing #shareApp');
    if (await page.locator('#versions').count()) failures.push('[offline] #versions must not be in offline.html');
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`FAIL smoke (${failures.length} issues):\n` + failures.join('\n'));
    process.exit(1);
  }
  console.log('PASS smoke: desktop/mobile/landscape + core/share/toast/corrupt-JSON/reload/offline (0 errors, 0 overflow)');
}

const urlFlag = process.argv.indexOf('--url');
if (urlFlag !== -1 && process.argv[urlFlag + 1]) {
  await checkRemoteUrl(process.argv[urlFlag + 1]);
} else {
  await runBrowserSmoke();
}
