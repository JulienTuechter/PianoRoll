import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Musiktheorie' }).click();
});

test('Quintenzirkel: Tonart wählen zeigt die richtigen Vorzeichen', async ({ page }) => {
  const signature = page.getByTestId('signature');
  await expect(signature).toHaveText('keine');
  await page.getByRole('radio', { name: 'A-Dur' }).click();
  await expect(signature).toHaveText('3 Kreuze: F♯ C♯ G♯');
  await page.screenshot({ path: 'test-results/theory-circle.png' });

  // Pfeiltasten: eine Quinte weiter, dann nach innen zur Paralleltonart
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'E-Dur' })).toBeFocused();
  await expect(signature).toHaveText('4 Kreuze: F♯ C♯ G♯ D♯');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'c♯-Moll' })).toHaveAttribute('aria-checked', 'true');
  await expect(signature).toHaveText('4 Kreuze: F♯ C♯ G♯ D♯');
});

test('löst Aufgaben per Klick, Computertastatur und Kreis und merkt sich den Fortschritt', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Aufgaben', exact: true }).click();
  const task = page.getByTestId('task');
  const status = task.getByRole('status');
  await expect(task.getByRole('heading')).toHaveText('Wie viele Vorzeichen hat A-Dur?');
  await task.getByRole('button', { name: '3 Kreuze' }).click();
  await expect(status).toContainText('Richtig.');
  await task.getByRole('button', { name: 'Weiter' }).click();

  // Falsch, mit Begründung, dann weiter
  await task.getByRole('button', { name: '3 Kreuze' }).click();
  await expect(status).toContainText('3 Bs (♭): B♭, E♭, A♭');
  await task.getByRole('button', { name: 'Weiter' }).click();

  // D-Dur auf der Computertastatur: D E F♯ G A B C♯ D
  await expect(task.getByRole('heading')).toContainText('D-Dur-Tonleiter');
  for (const code of ['KeyX', 'KeyC', 'KeyG', 'KeyB', 'KeyN', 'KeyM', 'Digit2', 'KeyW'])
    await page.keyboard.press(code);
  await expect(status).toContainText('Richtig.');
  await task.getByRole('button', { name: 'Weiter' }).click();

  // E-Dur auf dem Kreis, nur mit der Tastatur
  await page.getByRole('radio', { name: 'C-Dur' }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(status).toBeEmpty();
  await page.keyboard.press('Space');
  await expect(status).toContainText('Richtig.');
  await task.getByRole('button', { name: 'Lektion abschließen' }).click();
  await expect(page.getByText('3 von 4 im ersten Versuch richtig')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Musiktheorie' }).click();
  await expect(page.getByRole('button', { name: /Tonarten und Vorzeichen/ })).toContainText('75 % richtig');
});

test('„Hier üben“ übernimmt die Tonart, die Stufe im freien Spiel führt zurück zur Lektion', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'G-Dur' }).click();
  await page.getByRole('button', { name: 'Hier üben' }).click();
  await expect(page.locator('.harmony-bar')).toContainText('G-Dur');

  // D7 = V7 in G-Dur, im Stil Klassik
  await page.getByLabel('Stil').first().selectOption('classical');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const keys = ['KeyX', 'KeyG', 'KeyN', 'KeyQ'];
  for (const k of keys) await page.keyboard.down(k);
  await expect(page.locator('.hb-symbol')).toHaveText('D7');
  for (const k of keys) await page.keyboard.up(k);
  await page.screenshot({ path: 'test-results/free-play.png' });
  await page.locator('.harmony-bar').getByRole('button', { name: 'Was bedeutet V7?' }).click();
  await expect(page.getByText('V7 in G-Dur ist D7, Funktion: Dominante.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Septakkorde' })).toBeVisible();
});

test('freies Spiel: Powerchord mit zwei Tasten, Terz bleibt unbenannt', async ({ page }) => {
  await page.getByRole('button', { name: 'Zurück zum Spielen' }).click();
  await page.getByRole('button', { name: 'Frei spielen' }).first().click();
  await page.keyboard.down('KeyZ');
  await page.keyboard.down('KeyB');
  await expect(page.locator('.hb-symbol')).toHaveText('C5');
  await page.keyboard.up('KeyZ');
  await page.keyboard.up('KeyB');
  await page.keyboard.down('KeyZ');
  await page.keyboard.down('KeyC');
  await expect(page.getByText('Zwei Töne, mehrdeutig')).toBeVisible();
  await page.keyboard.up('KeyZ');
  await page.keyboard.up('KeyC');
  await expect(page.locator('.hb-symbol')).toHaveText('C5');
});
