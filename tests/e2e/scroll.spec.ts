import { type Page, expect, test } from '@playwright/test';
import { bank, host, join, phone, tap, typeScore } from './phones.ts';

/** Nothing sticks out sideways, not even hidden, because iPhones let people drag hidden overflow into view. */
async function expectLocked(page: Page, where: string): Promise<void> {
  const found = await page.evaluate(() => {
    window.scrollTo(200, window.scrollY);
    const { documentElement: html, body } = document;
    const layers = [...document.querySelectorAll('.sheet-layer')];
    for (const layer of layers) layer.scrollTo(200, 200);
    return {
      sideways: window.scrollX + body.scrollLeft,
      sticksOut: Math.max(html.scrollWidth, body.scrollWidth) - html.clientWidth,
      sheets: layers.reduce((most, layer) => Math.max(most, layer.scrollTop, layer.scrollLeft), 0),
      bounce: getComputedStyle(html).overscrollBehavior,
    };
  });
  expect(found, where).toEqual({ sideways: 0, sticksOut: 0, sheets: 0, bounce: 'none' });
}

test('no page can be dragged past its edges', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  for (const page of [ana, ben]) await page.setViewportSize({ width: 320, height: 568 });
  await expectLocked(ana, 'home');
  const code = await host(ana, 'Ana');
  await expectLocked(ana, 'lobby');
  await ana.getByRole('button', { name: /QR code.*Enlarge/ }).click();
  await expectLocked(ana, 'QR code');
  await ana.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await join(ben, code, 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await tap(ana, 0, 1, 2, 3, 4, 5, 6);
  await expectLocked(ana, 'cards');
  // The page behind a sheet stays where it is, and the sheet can still be scrolled.
  await ana.locator('.sheet-body').hover();
  await ana.mouse.wheel(0, 2000);
  await expect.poll(() => ana.locator('.sheet-body').evaluate((body) => body.scrollTop)).toBeGreaterThan(0);
  expect(await ana.evaluate(() => window.scrollY)).toBe(0);
  await bank(ana, 36);
  await expect(ben.getByText('flipped 7!')).toBeVisible();
  await expectLocked(ben, 'table');
  await typeScore(ben, 10);
  await typeScore(ana, 199);
  await typeScore(ben, 9);
  await expect(ben.getByRole('heading', { name: 'Ana wins!' })).toBeVisible();
  await expectLocked(ben, 'result');
  // Up and down still works.
  await ben.evaluate(() => window.scrollTo(0, 100));
  expect(await ben.evaluate(() => window.scrollY)).toBe(100);
  for (const path of ['/', '/history', '/players', '/you']) {
    await ben.goto(path);
    await expect(ben.locator('.tabs')).toBeVisible();
    await expectLocked(ben, path);
  }
});

test('a long game does not stick out once its score sheet scrolls to the last rounds', async ({ browser }) => {
  test.setTimeout(120_000);
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  for (const page of [ana, ben]) await page.setViewportSize({ width: 320, height: 568 });
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  // More rounds than fit across, so the sheet scrolls to the latest ones. Hidden words in its headings stayed
  // behind, past the right edge, and an iPhone zoomed the whole page out to show them.
  for (let round = 1; round < 10; round++) {
    await typeScore(ana, 5);
    await typeScore(ben, 1);
  }
  await expectLocked(ben, 'table after nine rounds');
  await typeScore(ana, 200);
  await typeScore(ben, 1);
  await expect(ben.getByRole('heading', { name: 'Ana wins!' })).toBeVisible();
  expect(await ben.locator('.sheet-scroll').evaluate((box) => box.scrollLeft)).toBeGreaterThan(0);
  await expectLocked(ben, 'result of a long game');
});
