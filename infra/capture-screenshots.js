// Playwright snippet used to (re)generate docs/screenshots.
// Usage: with db, api and web running and the demo seed loaded, run via
// Playwright's `page` (e.g. the Playwright MCP run-code tool).
async (outer) => {
  // Fresh context with service workers blocked so every capture uses the current build.
  const browser = outer.context().browser();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
  const dir = 'C:/Users/Nischay/F4/docs/screenshots/';
  const BASE = 'http://localhost:3000';
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/login');
  await page.fill('input[type=email]', 'priya@demo.pantrypilot.app');
  await page.fill('input[type=password]', 'demo1234');
  await page.click('form button');
  await page.waitForURL(BASE + '/');

  const go = async (p, url, sel) => { await p.goto(BASE + url); await p.waitForSelector(sel, { timeout: 15000 }); await p.waitForTimeout(800); };
  const shots = [
    ['/', 'dashboard', 'text=Needs attention'],
    ['/list', 'list', 'text=Estimated bill'],
    ['/pantry', 'pantry-heat', 'text=Expiry heat'],
    ['/recipes', 'recipes', 'text=ingredients in pantry'],
    ['/prices', 'prices', 'text=Cheapest seen'],
    ['/household', 'household', 'text=Daily digests'],
  ];
  for (const [url, name, sel] of shots) { await go(page, url, sel); await page.screenshot({ path: dir + 'desktop-' + name + '.png' }); }
  await go(page, '/pantry', 'text=By item'); await page.click('text=By item'); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
  await page.screenshot({ path: dir + 'desktop-pantry-items.png' });
  await go(page, '/scan', 'text=Try a sample receipt'); await page.click('text=Try a sample receipt'); await page.waitForSelector('text=to pantry'); await page.waitForTimeout(500);
  await page.screenshot({ path: dir + 'desktop-scan-receipt.png' });
  await page.click('button:has-text("Barcode")'); await page.waitForTimeout(300); await page.click('button:has-text("8901058851298")'); await page.waitForSelector('text=Maggi'); await page.waitForTimeout(500);
  await page.screenshot({ path: dir + 'desktop-scan-barcode.png' });

  const ls = await page.evaluate(() => ({ t: localStorage.getItem('pp_token'), h: localStorage.getItem('pp_household'), u: localStorage.getItem('pp_user') }));
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await ctx.newPage();
  await m.goto(BASE + '/login');
  await m.evaluate((ls) => { localStorage.setItem('pp_token', ls.t); localStorage.setItem('pp_household', ls.h); localStorage.setItem('pp_user', ls.u); }, ls);
  for (const [url, name, sel] of shots.slice(0, 4)) { await go(m, url, sel); await m.screenshot({ path: dir + 'mobile-' + name + '.png' }); }
  await go(m, '/scan', 'text=Try a sample receipt'); await m.click('text=Try a sample receipt'); await m.waitForSelector('text=to pantry'); await m.waitForTimeout(500);
  await m.screenshot({ path: dir + 'mobile-scan.png' });
  await m.evaluate(() => localStorage.clear());
  await go(m, '/login', 'text=Welcome back'); await m.screenshot({ path: dir + 'mobile-login.png' });
  await ctx.close();

  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const l = await ctx2.newPage(); await go(l, '/login', 'text=Welcome back');
  await l.screenshot({ path: dir + 'desktop-login.png' }); await ctx2.close();
  await page.context().close();
  return 'ok';
}
