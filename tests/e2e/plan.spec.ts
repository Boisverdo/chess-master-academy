import { expect, test, type Page } from '@playwright/test';

/** Ajoute directement des données dans la base locale (profil, essais d'exercices). */
async function seed(page: Page, puzzles: number) {
  await page.evaluate(async (n) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('chess-master-academy');
      open.onsuccess = () => {
        const tx = open.result.transaction(['profile', 'attempts'], 'readwrite');
        tx.objectStore('profile').put({ id: 'me', createdAt: Date.now(), level: 'debutant', experience: 'rarement', goals: [], tactics: { rating: 900, count: n } });
        for (let i = 0; i < n; i++) tx.objectStore('attempts').add({ kind: 'puzzle', refId: `seed-${i}`, themes: ['fourchette'], success: true, hints: 0, at: Date.now() });
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  }, puzzles);
}

/** Séance du jour : chaque étape dit quoi faire, combien de temps, et quand c'est fini ; les exercices disent quand s'arrêter. */
test('séance du jour : objectifs chiffrés, durée, et signal d’arrêt des exercices', async ({ page }) => {
  await page.goto('./');
  await seed(page, 0);
  await page.goto('./');

  const plan = page.getByTestId('daily-plan');
  await expect(plan.getByTestId('plan-step')).toHaveCount(3);
  await expect(page.getByTestId('plan-summary')).toContainText('0 / 3');
  await expect(page.getByTestId('plan-summary')).toContainText('min');
  const tactics = plan.getByTestId('plan-step').filter({ hasText: 'Exercices' });
  await expect(tactics).toContainText('8 exercices · ≈ 12 min · 0 / 8'); // niveau débutant : 8 exercices
  await expect(tactics).toContainText('Terminé après 8 exercices');

  // Page des exercices : le compteur de la séance et la consigne d'arrêt.
  await page.goto('./#/tactiques');
  const bar = page.getByTestId('plan-bar');
  await expect(bar).toContainText('0 / 8 exercices');
  await expect(bar).toContainText('Arrête-toi après le 8');
  await page.getByRole('button', { name: 'Voir la solution' }).click();
  await expect(bar).toContainText('1 / 8 exercices');
  await expect(page.getByTestId('plan-step-done')).toHaveCount(0);
  await expect(page.getByTestId('next-puzzle')).toHaveText('Exercice suivant');

  // 7 exercices de plus : au 8e, l'objectif est atteint et le bouton principal mène à la suite de la séance.
  await seed(page, 6);
  await page.reload();
  await expect(bar).toContainText('7 / 8 exercices');
  await page.getByRole('button', { name: 'Voir la solution' }).click();
  await expect(bar).toContainText('8 / 8 exercices');
  await expect(bar).toContainText('Objectif atteint');
  await expect(page.getByTestId('plan-step-done')).toContainText('tu peux arrêter les exercices');
  await expect(page.getByTestId('plan-next')).toContainText('Suite de ta séance');
  await expect(page.getByTestId('next-puzzle')).toHaveText('Continuer les exercices (facultatif)');

  // L'accueil coche l'étape, sans la remplacer.
  await page.goto('./');
  await expect(page.getByTestId('plan-summary')).toContainText('1 / 3');
  await expect(plan.getByTestId('plan-step').filter({ hasText: 'Exercices' })).toHaveAttribute('data-complete', 'true');
});
