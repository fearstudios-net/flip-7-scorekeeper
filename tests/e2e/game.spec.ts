import { type Locator, expect, test } from '@playwright/test';
import { bank, host, join, lane, phone, tap, typeScore } from './phones.ts';

test('a whole game, with everybody entering their own cards', async ({ browser }) => {
  const [ana, ben, cleo] = await Promise.all([phone(browser), phone(browser), phone(browser)]);
  const code = await host(ana, 'Ana');
  await join(ben, code, 'Ben');
  await join(cleo, code, 'Cleo');
  await expect(ana.locator('.seat-name')).toHaveText(['Ana (you)', 'Ben', 'Cleo']);
  await expect(ana.getByRole('heading', { name: 'Game code' })).toBeVisible();
  await expect(ana.getByText(`Enter ${code} at`)).toBeVisible();

  await ana.getByRole('button', { name: 'Start the game' }).click();
  await tap(ana, 12, 7, '+4', '×2');

  // The others see Ana's cards before Ana banks them.
  await expect(lane(ben, 'Ana').locator('.lane-pending')).toHaveText('+42');
  await expect(lane(ben, 'Ana').locator('.mini')).toHaveText(['7', '12', '+4', '×2']);
  await bank(ana, 42);

  await tap(ben, 0, 1, 2, 3, 4, 5, 6);
  await bank(ben, 36);
  await expect(cleo.getByText('flipped 7!')).toBeVisible();

  // Cleo taps Busted by accident and takes it back, which leaves the cards alone.
  await tap(cleo, 5, 9, 'Busted');
  await expect(cleo.getByRole('button', { name: 'Bank the bust' })).toBeVisible();
  await expect(lane(ana, 'Cleo').locator('.lane-pending')).toHaveText('Bust');
  await tap(cleo, 'Busted');
  await expect(cleo.getByRole('button', { name: 'Bank 14' })).toBeVisible();
  await expect(lane(ana, 'Cleo').locator('.lane-pending')).toHaveText('+14');

  // A real bust needs no cards, but it does have to be banked.
  await tap(cleo, 5, 9, 'Busted');
  await expect(cleo.getByRole('list', { name: '0 of 7 number cards' })).toBeVisible();
  await cleo.getByRole('button', { name: 'Close' }).click();
  await cleo.getByRole('button', { name: 'Bank my bust' }).click();
  await cleo.getByRole('button', { name: 'Bank the bust' }).click();
  for (const page of [ana, ben, cleo]) {
    await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible();
    await expect(page.locator('.lane-name')).toHaveText(['Ana', 'Ben', 'Cleo']);
    await expect(page.locator('.lane-total')).toHaveText(['42', '36', '0']);
  }

  await typeScore(ana, 158);
  await typeScore(ben, 20);
  await typeScore(cleo, 9);
  for (const page of [ana, ben, cleo]) await expect(page.getByRole('heading', { name: 'Ana wins!' })).toBeVisible();

  // The score sheet has a line for each person and a column for each round.
  await expect(ben.getByRole('columnheader', { name: /^Round \d/ })).toHaveCount(2);
  await expect(ben.getByRole('row', { name: /Ana/ }).getByRole('cell')).toHaveText(['42×2', '158', '200Made it']);
  await expect(ben.getByRole('row', { name: /Cleo/ }).getByRole('cell')).toHaveText(['Bust', '9', '9191 to go']);

  // Ben's last round was entered wrong. Fixing it changes the winner on every phone.
  await ben.getByRole('button', { name: 'Ben, round 2: 20' }).click();
  await ben.getByLabel('Points this round').fill('170');
  await ben.getByRole('button', { name: 'Save 170' }).click();
  for (const page of [ana, ben, cleo]) await expect(page.getByRole('heading', { name: 'Ben wins!' })).toBeVisible();

  await ana.getByRole('button', { name: 'Play again' }).click();
  await expect(cleo.getByRole('heading', { name: 'Round 1' })).toBeVisible();

  // The finished game is in everybody's history.
  await cleo.goto('/history');
  await expect(cleo.getByText('You came 3rd')).toBeVisible();
  await cleo.goto('/players');
  await expect(cleo.locator('.league-name strong')).toHaveText(['Ben', 'Ana', 'Cleo']);
});

test('the QR code opens big enough to scan from across the table', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  const code = await host(ana, 'Ana');
  const small = ana.getByRole('button', { name: /QR code.*Enlarge/ });
  const big = ana.getByRole('dialog', { name: 'Scan to join' });
  await small.click();
  await expect(big.getByText(`Or enter ${code} at`)).toBeVisible();
  expect((await big.getByRole('img', { name: /QR code/ }).boundingBox())!.width).toBeGreaterThan(ana.viewportSize()!.width * 0.85);

  // It stays open while people join.
  await join(ben, code, 'Ben');
  await expect(ana.locator('.seat-name')).toHaveText(['Ana (you)', 'Ben']);
  await expect(big).toBeVisible();
  await big.getByRole('button', { name: 'Close' }).click();
  await expect(big).toHaveCount(0);

  // During a game it lies on top of the invitation, and closing it leads back there.
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await ana.getByRole('button', { name: `Game code ${code}` }).click();
  await small.click();
  await expect(big).toBeVisible();
  await ana.keyboard.press('Escape');
  await expect(big).toHaveCount(0);
  await ana.getByRole('dialog', { name: 'Invite people' }).getByRole('button', { name: 'Close' }).click();
  await tap(ana, 12);
  await bank(ana, 12);
});

test('a tie goes to one more round', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await typeScore(ana, 200);
  await typeScore(ben, 200);
  await expect(ben.getByText('Waiting for Ana to decide')).toBeVisible();
  await ana.getByRole('button', { name: 'One more round' }).click();
  await typeScore(ana, 5);
  await typeScore(ben, 6);
  await expect(ana.getByRole('heading', { name: 'Ben wins!' })).toBeVisible();
});

test('the same people meet again without a code', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await typeScore(ana, 200);
  await typeScore(ben, 10);
  await expect(ben.getByRole('heading', { name: 'Ana wins!' })).toBeVisible();

  await Promise.all([ana.goto('/'), ben.goto('/')]);
  await ben.getByRole('button', { name: /Ana.*Last played today/ }).click();
  await expect(ben.getByRole('heading', { name: 'Your game' })).toBeVisible();
  await ana.reload();
  await ana.getByRole('link', { name: /Ben’s game.*You’re invited/ }).click();
  await ana.getByRole('button', { name: 'Join the game' }).click();
  await expect(ben.locator('.seat-name')).toHaveText(['Ben (you)', 'Ana']);
});

test('somebody without a phone plays along, and Brutal mode lets a Flip 7 hurt', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Add someone without a phone' }).click();
  await ana.getByLabel('Their name').fill('Oma');
  await ana.getByRole('button', { name: 'Add to the game' }).click();
  await ana.getByRole('button', { name: 'With a Vengeance' }).click();
  await ana.getByRole('switch', { name: /Brutal mode/ }).click();
  await expect(ben.getByText('Brutal deck')).toBeVisible();
  await ana.getByRole('button', { name: 'Start the game' }).click();

  await tap(ana, 13, 13, '−6');
  await bank(ana, 20);
  await ana.getByRole('button', { name: 'Enter cards for Oma' }).click();
  await tap(ana, 1, 2, 3, 4, 5, 6, 7);
  await ana.getByLabel('Use the 15 points').selectOption('Take 15 off Ben');
  await bank(ana, 28);
  await ben.getByRole('button', { name: 'Enter my cards' }).click();
  await ben.getByRole('button', { name: 'Busted' }).click();
  await tap(ben, '−4');
  await ben.getByRole('button', { name: 'Bank the bust, −4' }).click();
  await expect(ana.locator('.lane-name')).toHaveText(['Oma', 'Ana', 'Ben']);
  await expect(ana.locator('.lane-total')).toHaveText(['28', '20', '−19']);
});

test('the border of a sheet stays where it is while cards are tapped', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await ana.setViewportSize({ width: 390, height: 664 });
  // Safari leaves out a border that is only a picture, without a line under it, as soon as something near it moves.
  const line = (selector: string) =>
    ana.locator(selector).evaluate((element) => {
      const { borderTopWidth, borderTopStyle, borderTopColor } = getComputedStyle(element, '::before');
      return `${borderTopWidth} ${borderTopStyle} ${borderTopColor}`;
    });
  const yellow = '1px solid rgb(250, 222, 53)';
  expect(await line('.home')).toBe(yellow);

  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await ana.getByRole('button', { name: 'Enter my cards' }).click();
  expect(await line('.sheet')).toBe(yellow);

  const sheet = ana.locator('.sheet');
  const edge = () => sheet.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map(({ finished }) => finished));
    return element.getBoundingClientRect().top;
  });
  const before = await edge();
  // From no cards to some, and from two digits to three.
  for (const card of [12, 11, 10, 9, '×2', 8]) {
    await tap(ana, card);
    expect(await edge(), `after the ${card}`).toBe(before);
  }
  await bank(ana, 100);
});

test('only the card that was tapped pops up, and the others stay still', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'With a Vengeance' }).click();
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await ana.getByRole('button', { name: 'Enter my cards' }).click();

  /** Writes down each card that pops up in there from now on. */
  const popsIn = (place: Locator) =>
    place.evaluateHandle((element) => {
      const seen: string[] = [];
      element.addEventListener('animationstart', ({ target }) => {
        if ((target as Element).matches('.card')) seen.push((target as Element).textContent!);
      });
      return seen;
    });
  const total = ana.getByRole('list', { name: 'number cards' });
  const race = lane(ben, 'Ana');
  const pops = await Promise.all([popsIn(total), popsIn(race)]);

  // Lower cards come in front of the others, 13 can be there twice, and the second tap on the 9 takes it away.
  const hands: [tapped: number, held: string][] = [[13, '13'], [9, '9 13'], [13, '9 13 13'], [5, '5 9 13 13'], [9, '5 13 13'], [7, '5 7 13 13']];
  for (const [tapped, held] of hands) {
    await tap(ana, tapped);
    await expect(total.locator('.card')).toHaveText(held.split(' '));
    await expect(race.locator('.mini')).toHaveText(held.split(' '));
  }
  for (const seen of pops) await expect.poll(() => seen.jsonValue()).toEqual(['13', '9', '13', '5', '7']);
});
