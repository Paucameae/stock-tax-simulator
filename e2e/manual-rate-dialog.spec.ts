import { test, expect, type Page } from '@playwright/test';

// jsdom has no layout, so only a real browser can prove that a long modal
// stays scrollable. Data is synthetic: 30 distinct past acquisition dates.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function syntheticFidelityCsv(rows: number): string {
  const lines = ["Date d'acquisition,Quantité,Coût total,Coût par action,Valeur actuelle,Gain/Perte,Dispo vente,Dispo transfert,Date attribution,Origine,Période"];
  for (let i = 0; i < rows; i++) {
    const d = new Date(2022, 0, 3 + i * 9);
    const date = `${MONTHS[d.getMonth()]}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`;
    lines.push(`${date},10,300000,30000,400000,100000,${date},${date},${date},DO,Long`);
  }
  lines.push('Les valeurs sont affichées en USD');
  return lines.join('\n');
}

async function openMissingRatesDialog(page: Page) {
  await page.route('https://data-api.ecb.europa.eu/**', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('tab', { name: /Mes données/ }).click();
  await page.locator('input[type="file"][accept=".csv"]').first().setInputFiles({
    name: 'positions.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(syntheticFidelityCsv(30)),
  });
  const dialog = page.getByRole('dialog', { name: 'Taux de change manquants' });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

for (const viewport of [
  { width: 2478, height: 1446 },
  { width: 1280, height: 500 },
]) {
  test(`la fenêtre des taux manquants reste défilable (${viewport.width}×${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const dialog = await openMissingRatesDialog(page);

    const box = await dialog.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);

    const cancel = dialog.getByRole('button', { name: /Annuler l.import/ });
    await cancel.scrollIntoViewIfNeeded();
    await expect(cancel).toBeInViewport();

    // Title reachable again by scrolling the panel itself, not the locked page.
    await dialog.evaluate((el) => { el.scrollTop = 0; });
    await expect(dialog.getByText('Taux de change manquants', { exact: true }).first()).toBeInViewport();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}

test('le clavier atteint le dernier champ et les boutons, et la page reste verrouillée', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  const dialog = await openMissingRatesDialog(page);
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');

  const last = dialog.locator('input[type="number"]').last();
  await last.focus();
  await expect(last).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: /Annuler l.import/ })).toBeFocused();
  await expect(dialog.getByRole('button', { name: /Annuler l.import/ })).toBeInViewport();
});
