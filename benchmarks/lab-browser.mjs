/* Plays one round of the challenge and runs one lesson in a real browser. Start `npm start` first. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.BASE_URL ?? 'http://127.0.0.1:5173/', browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errors = [];
/** Share of the lung picture that is brighter than the background, read in the same frame that drew it. */
const lit = (page, i = 0) => page.evaluate(i => new Promise(done => requestAnimationFrame(() => { const c = document.querySelectorAll('.lung')[i], o = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }), g = o.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, o.width, o.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 120) n++; done(n / (d.length / 4)); })), i);
try {
  await Promise.all([[390, 844], [1280, 900]].map(async ([width, height]) => {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: 'dark' }); page.on('pageerror', e => errors.push(`${width}: ${e.message}`));
    await page.goto(url); await page.waitForTimeout(1500); await page.locator('.stage').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    assert.ok(await lit(page) > .3, `${width}: the lung is drawn`);
    await page.locator('#play-controls input').first().focus(); await page.keyboard.press('ArrowRight'); await page.click('#lock'); assert.match(await page.innerText('#verdict'), /The target for this lung was PEEP \d+/);
    await page.click('#verdict button'); await page.click('#lock'); await page.click('#verdict button'); assert.ok(await page.locator('.covered').count(), 'the third lung is hidden');
    await page.click('#lock'); await page.click('[data-view-link=guide]'); await page.waitForSelector('#guide', { state: 'visible' }); await page.click('[data-view-link=play]'); await page.waitForSelector('#play', { state: 'visible' });
    assert.match(await page.innerText('#round'), /4 of 5/, `${width}: a scored patient is not played again`);
    await page.click('#lock'); await page.click('#verdict button'); await page.click('#lock'); await page.click('#verdict button'); assert.equal(await page.locator('#results tbody tr').count(), 5);
    await page.click('#skip-lesson'); await page.waitForSelector('.lesson', { state: 'visible' }); assert.ok(await page.locator('.stage').first().isVisible(), `${width}: the lungs show in a lesson opened from the results`);
    await page.goto(`${url}#baby`); assert.ok(await page.locator('.reads .key').first().isVisible(), `${width}: the lesson shows the measurement it asks about`);
    await page.goto(`${url}#eit`); await page.click('#choices button'); await page.click('#apply'); await page.waitForSelector('#answer .lead', { timeout: 40000 });
    const fits = await page.evaluate(() => { const maps = [...document.querySelectorAll('.eit .map')].map(m => m.getBoundingClientRect()); return document.documentElement.scrollWidth <= innerWidth && maps.every((a, i) => maps.every((b, j) => i >= j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)); });
    assert.ok(fits, `${width}: EIT maps do not overlap and the page does not scroll sideways`);
    await page.click('#t-compare'); await page.waitForFunction(() => document.querySelectorAll('#compare .moved').length > 3, null, { timeout: 15000 }); // the comparison updates with each full breath
    await page.close();
  }));
  assert.deepEqual(errors, []); console.log('Lab browser check passed.');
} finally { await browser.close(); }
