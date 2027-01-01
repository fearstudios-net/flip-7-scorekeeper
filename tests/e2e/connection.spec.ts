import { expect, test } from '@playwright/test';
import { bank, host, join, lane, phone, tap } from './phones.ts';

test('a hand survives a reload, and is sent once the connection is back', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();

  await tap(ben, 8, 9);
  await expect(lane(ana, 'Ben').locator('.lane-pending')).toHaveText('+17');
  await ben.reload();
  await ben.getByRole('button', { name: 'Finish my cards, 17 so far' }).click();

  await ben.context().setOffline(true);
  await ben.getByRole('button', { name: 'Bank 17' }).click();
  await expect(ben.getByRole('button', { name: 'Waiting for a connection' })).toBeVisible();
  await ben.waitForTimeout(8000);
  await ben.context().setOffline(false);
  await expect(ben.getByText('You banked 17.')).toBeVisible({ timeout: 12_000 });
  await expect(ben.getByRole('dialog')).toHaveCount(0);
});

test('an answer that is not from the game server does not end the game', async ({ browser }) => {
  const [ana, ben] = await Promise.all([phone(browser), phone(browser)]);
  await join(ben, await host(ana, 'Ana'), 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await expect(ben.getByRole('button', { name: 'Enter my cards' })).toBeVisible();

  // A proxy that has lost the server, then the sign-in page of a hotel's Wi-Fi.
  const proxyPage = { status: 404, contentType: 'text/plain', body: '404 page not found' };
  const signInPage = { status: 200, contentType: 'text/html', body: '<h1>Welcome to our Wi-Fi</h1>' };
  let answer = proxyPage;
  await ben.route('**/api/**', (route) => route.fulfill(answer));
  await ben.reload();
  await expect(ben.getByText('Can’t reach the game server. Still trying.')).toBeVisible({ timeout: 8000 });
  answer = signInPage;
  await ben.waitForTimeout(1500);
  await expect(ben.getByText('Can’t reach the game server. Still trying.')).toBeVisible();
  await ben.unroute('**/api/**');
  await expect(ben.getByRole('button', { name: 'Enter my cards' })).toBeVisible({ timeout: 12_000 });
});

test('late arrivals start with the next round, and a seat can move to another phone', async ({ browser }) => {
  const [ana, ben, cleo] = await Promise.all([phone(browser), phone(browser), phone(browser)]);
  const code = await host(ana, 'Ana');
  await join(ben, code, 'Ben');
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await tap(ana, 10);
  await bank(ana, 10);

  await cleo.goto(`/${code}`);
  await cleo.getByLabel('Your name').fill('Cleo');
  await cleo.getByRole('button', { name: 'Join the game' }).click();
  await expect(lane(cleo, 'Cleo')).toContainText('In from the next round');
  await tap(ben, 11);
  await bank(ben, 11);
  await expect(cleo.getByRole('button', { name: 'Enter my cards' })).toBeVisible();

  // Ben's battery dies, and he carries on with a borrowed phone.
  await ben.context().close();
  const borrowed = await phone(browser, `/${code}`);
  await borrowed.getByRole('button', { name: 'I’m already in this game' }).click();
  await borrowed.getByRole('button', { name: 'Ben' }).click();
  await tap(borrowed, 5);
  await bank(borrowed, 5);
  await expect(lane(ana, 'Ben').locator('.lane-pending')).toHaveText('+5');

  // The host leaves for good. Somebody else takes over and can end the round.
  await ana.context().close();
  await cleo.getByRole('button', { name: 'Game menu' }).click();
  await cleo.getByRole('button', { name: 'Take over from Ana' }).click();
  await expect(cleo.getByRole('dialog')).toHaveCount(0);
  await expect(cleo.getByRole('button', { name: 'Enter my cards' })).toBeVisible();
  await tap(cleo, 12);
  await bank(cleo, 12);
  await cleo.getByRole('button', { name: 'End the round' }).click();
  await cleo.getByRole('dialog').getByRole('button', { name: 'End the round' }).click();
  await expect(borrowed.getByRole('heading', { name: 'Round 3' })).toBeVisible();
});

test('a wrong code says so and leaves room for another try', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Game code/).fill('99999');
  await expect(page.getByText('No game has that code. Check it with the host.')).toBeVisible();
  await expect(page.getByLabel(/Game code/)).toHaveValue('');
});
