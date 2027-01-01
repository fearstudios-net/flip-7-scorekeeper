import { type Locator, type Page, expect, test } from '@playwright/test';
import { bank, expectLocked, host, phone, tap, typeScore } from './phones.ts';

/** What Safari leaves for the page on an iPhone SE and on a newer iPhone that are set to show everything larger, on
    a small Android phone, and on an iPhone SE as it is. */
const screens = [
  { width: 320, height: 454 },
  { width: 320, height: 530 },
  { width: 360, height: 560 },
  { width: 375, height: 553 },
];

/** Checks something on every one of the small screens, from the top of the page. */
async function onEach(page: Page, check: (where: string) => Promise<void>): Promise<void> {
  for (const screen of screens) {
    await page.setViewportSize(screen);
    await page.evaluate(() => window.scrollTo(0, 0));
    await check(`${screen.width} by ${screen.height}`);
  }
}

/** All of them are there from edge to edge, without scrolling to them. */
async function expectInView(all: Locator, where: string): Promise<void> {
  expect(await all.count(), where).toBeGreaterThan(0);
  for (const one of await all.all()) await expect(one, where).toBeInViewport({ ratio: 0.99 });
}

/** The first one ends before the second one begins, which floats over the page. */
async function expectAbove(first: Locator, second: Locator, where: string): Promise<void> {
  // More than once, because either may still be sliding into place.
  await expect(async () => {
    const [upper, lower] = [(await first.boundingBox())!, (await second.boundingBox())!];
    expect(upper.y + upper.height, where).toBeLessThanOrEqual(lower.y);
  }).toPass({ timeout: 5000 });
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Hosts a game for two people without a phone, whose names are long. */
async function hostForTwo(page: Page): Promise<void> {
  await host(page, 'Ana');
  for (const name of ['Maximilian', 'Bartholomew']) {
    await button(page, 'Add someone without a phone').click();
    await page.getByLabel('Their name').fill(name);
    await button(page, 'Add to the game').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
}

test('a small screen shows how to host a game, and all of the game details', async ({ browser }) => {
  const ana = await phone(browser);
  await onEach(ana, (where) => expectAbove(button(ana, 'Host a game'), ana.locator('.tabs'), where));
  await hostForTwo(ana);
  await onEach(ana, (where) => expectLocked(ana, where));
});

test('a small screen shows everybody in the race, and everything that is needed to end a hand', async ({ browser }) => {
  const ana = await phone(browser);
  const sheet = ana.getByRole('dialog');
  await hostForTwo(ana);
  await button(ana, 'With a Vengeance').click();
  await ana.getByRole('switch', { name: /Brutal mode/ }).click();
  await button(ana, 'Start the game').click();
  await expect(button(ana, 'Enter my cards')).toBeVisible();
  await onEach(ana, (where) => expectAbove(ana.locator('.lane').last(), button(ana, 'Enter my cards'), where));

  await button(ana, 'Game menu').click();
  await onEach(ana, (where) => expectInView(sheet.getByRole('button'), `menu, ${where}`));
  await button(ana, 'Close').click();

  // The sheet is at its highest with a Flip 7 in Brutal mode, which asks who the 15 points are for.
  await tap(ana, 1, 2, 3, 4, 5, 6, 7);
  await onEach(ana, async (where) => {
    await expectInView(sheet.getByRole('button'), `cards, ${where}`);
    await expectInView(sheet.getByLabel('Use the 15 points'), `cards, ${where}`);
  });
  await bank(ana, 43);
});

test('a keyboard on a small screen covers neither the field nor the buttons', async ({ browser }) => {
  const ana = await phone(browser);
  const sheet = ana.getByRole('dialog');
  // A phone's keyboard covers the page without making it any lower. Only the visual viewport tells, so this stands
  // in for it.
  await ana.addInitScript(() => {
    Object.defineProperty(window, 'visualViewport', { value: Object.assign(new EventTarget(), { scale: 1, offsetTop: 0, height: innerHeight }) });
  });
  await ana.reload();
  /** Leaves this much of the page above the keyboard. */
  const keyboard = (left: number) =>
    ana.evaluate((height) => Object.assign(window.visualViewport!, { height }).dispatchEvent(new Event('resize')), left);
  const expectLeft = async (all: Locator, left: number) => {
    await expectInView(all, `${left} left`);
    for (const one of await all.all()) await expect.poll(async () => (await one.boundingBox())!.y + (await one.boundingBox())!.height).toBeLessThanOrEqual(left);
  };

  await host(ana, 'Ana');
  await button(ana, 'Add someone without a phone').click();
  for (const [screen, left] of [[screens[0]!, 238], [screens[1]!, 314]] as const) {
    await ana.setViewportSize(screen);
    await keyboard(left);
    await expectLeft(button(ana, 'Add to the game'), left);
    await expectAbove(ana.getByLabel('Their name'), button(ana, 'Add to the game'), `${left} left`);
    await keyboard(screen.height);
  }
  await ana.getByLabel('Their name').fill('Bartholomew');
  await button(ana, 'Add to the game').click();
  await button(ana, 'Start the game').click();

  await button(ana, 'Enter my cards').click();
  await button(ana, 'Type it').click();
  const points = ana.getByLabel('Points this round');
  await points.fill('200');
  for (const [screen, left] of [[screens[0]!, 238], [screens[1]!, 314]] as const) {
    await ana.setViewportSize(screen);
    await keyboard(left);
    await expectLeft(points, left);
    await expectLeft(sheet.getByRole('button'), left);
    await keyboard(screen.height);
  }
  await bank(ana, 200);

  // Afterwards, the pages about players have room for long names.
  await typeScore(ana, 1);
  await expect(ana.getByRole('heading', { name: 'Ana wins!' })).toBeVisible();
  const cutOff = (names: string) =>
    ana.locator(names).evaluateAll((all) => all.map((name) => (name.scrollWidth > name.clientWidth ? `${name.textContent} is cut off` : name.textContent)));
  await ana.goto('/players');
  await expect.poll(() => cutOff('.league-name strong')).toEqual(['Ana', 'Bartholomew']);
  await ana.locator('.league-row', { hasText: 'Ana' }).click();
  await expect.poll(() => cutOff('.rival-text strong')).toEqual(['Bartholomew']);
});
