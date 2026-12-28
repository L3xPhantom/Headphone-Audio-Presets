import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { openApp } from './helpers.ts';

for (const [locale, language] of [
  ['ro-RO', 'ro'],
  ['en-GB', 'en'],
  ['es-ES', 'es'],
  ['fr-FR', 'en'],
] as const) {
  test.describe(`browser language ${locale}`, () => {
    test.use({ locale });

    test(`selects ${language}`, async ({ page }) => {
      await openApp(page);
      await expect(page.getByTestId(TEST_IDS.languageSelect)).toHaveValue(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
    });
  });
}

test('a chosen language translates the page and is kept after a reload', async ({ page }) => {
  await openApp(page);
  const select = page.getByTestId(TEST_IDS.languageSelect);
  const reset = page.getByTestId(TEST_IDS.resetButton);
  const english = await reset.innerText();

  await select.selectOption('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(reset).not.toHaveText(english);

  await page.reload();
  await expect(select).toHaveValue('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});
