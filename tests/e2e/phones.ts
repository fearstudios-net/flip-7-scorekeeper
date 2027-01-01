import { type Browser, type Page, expect } from '@playwright/test';

/** Opens the app on a phone of its own, with its own cookies. */
export async function phone(browser: Browser, path = '/'): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto(path);
  return page;
}

/** Hosts a game as somebody new and returns the code. */
export async function host(page: Page, name: string): Promise<string> {
  await page.getByRole('button', { name: 'Host a game' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Your name').fill(name);
  await sheet.getByRole('button', { name: 'Host a game' }).click();
  await page.waitForURL(/\/\d{5}$/);
  return page.url().slice(-5);
}

export async function join(page: Page, code: string, name: string): Promise<void> {
  await page.getByLabel(/Game code/).fill(code);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the game' }).click();
  await expect(page.getByText('You’re in.')).toBeVisible();
}

/** Taps cards, and modifiers as they are written on the card. */
export async function tap(page: Page, ...cards: (number | string)[]): Promise<void> {
  const sheet = page.getByRole('dialog');
  if (!(await sheet.isVisible())) await page.getByRole('button', { name: /^(Enter|Finish) (my )?cards/ }).click();
  for (const card of cards) await sheet.getByRole('button', { name: String(card), exact: true }).click();
}

export async function bank(page: Page, points: number): Promise<void> {
  await page.getByRole('button', { name: `Bank ${points}`, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function typeScore(page: Page, points: number): Promise<void> {
  await page.getByRole('button', { name: /^Enter (my )?cards/ }).click();
  await page.getByRole('button', { name: 'Type it' }).click();
  await page.getByLabel('Points this round').fill(String(points));
  await bank(page, points);
}

/** A lane of the race, by the player's name. */
export const lane = (page: Page, name: string) => page.locator('.lane', { hasText: name });

/** Nothing sticks out sideways, not even hidden, because iPhones let people drag hidden overflow into view. */
export async function expectLocked(page: Page, where: string): Promise<void> {
  const found = await page.evaluate(() => {
    window.scrollTo(200, window.scrollY);
    const { documentElement: html, body } = document;
    const layers = [...document.querySelectorAll('.sheet-layer')];
    for (const layer of layers) layer.scrollTo(200, 200);
    return {
      sideways: window.scrollX + body.scrollLeft,
      sticksOut: Math.max(html.scrollWidth, body.scrollWidth) - html.clientWidth,
      // The page itself cuts off what runs past its right edge, which nobody can read or tap then.
      cutOff: [...document.querySelectorAll('button, input, h2, strong, small')]
        .filter((element) => !element.closest('.is-scrolling, .sheet-scroll') && element.getBoundingClientRect().right > html.clientWidth)
        .map((element) => element.textContent),
      sheets: layers.reduce((most, layer) => Math.max(most, layer.scrollTop, layer.scrollLeft), 0),
      bounce: getComputedStyle(html).overscrollBehavior,
    };
  });
  expect(found, where).toEqual({ sideways: 0, sticksOut: 0, cutOff: [], sheets: 0, bounce: 'none' });
}
