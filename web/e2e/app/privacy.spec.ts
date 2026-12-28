import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { loadTone, openApp, play, seconds } from './helpers.ts';

// The shared fixture fails on any foreign request or request body, in every test.
test('loading and playing a file sends nothing anywhere', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'self'/,
  );

  const requests: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('blob:')) requests.push(request.url());
  });
  await loadTone(page, 440, 4);
  await play(page);
  await expect.poll(() => seconds(page)).toBeGreaterThan(1);
  await page.getByTestId(TEST_IDS.playButton).click();
  // Everything the page needs was loaded before the file was chosen, apart from late assets.
  expect(requests.filter((url) => !/\.(js|css|woff2|svg|png|ico)$/.test(url))).toEqual([]);
});
