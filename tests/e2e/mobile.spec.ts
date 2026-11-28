import { expect, test } from '@playwright/test';
import { freshBoard, squareCenter } from './helpers';

test('téléphone : menu, échiquier tactile et pas de défilement horizontal', async ({ page }) => {
  await freshBoard(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  const a = await squareCenter(page, 'e2');
  const b = await squareCenter(page, 'e4');
  await page.touchscreen.tap(a.x, a.y);
  await page.touchscreen.tap(b.x, b.y);
  await expect(page.locator('[data-ply]')).toHaveCount(1);
  await expect(page.locator('[data-ply]')).toHaveText(['e4']);

  await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  await page.getByRole('link', { name: 'Paramètres' }).click();
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
});

// Menu en tiroir : fermé, ses liens sont inaccessibles ; ouvert, le reste de la page est inerte.
test('téléphone : le menu se comporte comme une fenêtre modale', async ({ page }) => {
  await page.goto('./');
  await page.locator('main').waitFor();
  const menuBtn = page.getByRole('button', { name: 'Ouvrir le menu' });

  // Fermé : aucun lien du menu n'est exposé ni atteignable avec Tab.
  expect(await page.evaluate(() => (document.getElementById('menu-principal') as HTMLElement).inert)).toBe(true);
  await menuBtn.focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('#menu-principal'))).toBe(false);

  // Ouvert : le focus entre dans le tiroir et la page derrière devient inerte.
  await menuBtn.click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fermer le menu' })).toBeFocused();
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(true);

  // Échap ferme et rend le focus au bouton ☰.
  await page.keyboard.press('Escape');
  await expect(menuBtn).toBeFocused();
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(false);

  // Le voile sombre ferme aussi le menu.
  await menuBtn.click();
  await page.mouse.click(380, 400);
  await expect(menuBtn).toBeFocused();
});

// Chaque écran doit tenir dans la largeur du téléphone (défaut trouvé sur « Jouer » après publication).
const SCREENS = ['./', './#/echiquier', './#/lecons', './#/lecons/regles-roque', './#/tactiques', './#/ouvertures',
  './#/ouvertures/italienne', './#/jouer', './#/analyse', './#/chesscom', './#/lichess', './#/entrainement', './#/entrainement?mode=finales', './#/entrainement?mode=erreurs', './#/entraineur', './#/progression',
  './#/parametres', './#/evaluation', './#/apprentissage'];
test('téléphone : aucun écran ne déborde horizontalement', async ({ page }) => {
  const wide: string[] = [];
  for (const url of SCREENS) {
    await page.goto(url);
    await page.locator('main').waitFor();
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) wide.push(`${url} (+${overflow} px)`);
  }
  expect(wide).toEqual([]);
});

// Navigation tactile : cibles d'au moins 40 px et champs à 16 px (sinon l'iPhone zoome pendant la saisie).
test('téléphone : boutons faciles à toucher et champs sans zoom automatique', async ({ page }) => {
  const problems: string[] = [];
  for (const url of ['./', './#/tactiques', './#/jouer', './#/analyse', './#/ouvertures/italienne', './#/parametres', './#/echiquier']) {
    await page.goto(url);
    await page.locator('main').waitFor();
    await page.waitForTimeout(300);
    problems.push(
      ...(await page.evaluate(() => {
        const out: string[] = [];
        const vw = document.documentElement.clientWidth;
        for (const el of document.querySelectorAll<HTMLElement>('main button, main a, main select, main input, main textarea')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || r.left >= vw || el.closest('cg-board, .cg-wrap')) continue;
          if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue;
          const name = `${location.hash || '/'} « ${(el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30)} »`;
          if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
            if ((el.closest('label') ?? el).getBoundingClientRect().height < 40) out.push(`case trop petite ${name}`);
            continue;
          }
          if (r.height < 40) out.push(`cible de ${Math.round(r.height)} px ${name}`);
          if (el.matches('select, textarea, input:not([type=file])') && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`champ < 16 px ${name}`);
        }
        return out;
      })),
    );
  }
  expect(problems).toEqual([]);
});

test('téléphone : vibration à chaque coup (réglable) et couleurs d’échiquier', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __vib: unknown[] }).__vib = [];
    Object.defineProperty(navigator, 'vibrate', { value: (p: unknown) => ((window as unknown as { __vib: unknown[] }).__vib.push(p), true) });
  });
  await freshBoard(page);
  const tap = async (sq: string) => { const c = await squareCenter(page, sq); await page.touchscreen.tap(c.x, c.y); };
  await tap('e2'); await tap('e4');
  await expect(page.locator('[data-ply]')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib)).toEqual([12]);

  await page.goto('./#/parametres');
  await page.getByTestId('setting-vibration').uncheck();
  await page.getByTestId('setting-board-theme').selectOption('bois');
  await expect(page.getByTestId('board-swatch').locator('.dark').first()).toHaveCSS('background-color', 'rgb(169, 124, 86)');
  await page.goto('./#/echiquier');
  await expect(page.getByTestId('board').locator('cg-board')).toHaveCSS('background-color', 'rgb(236, 216, 180)');
  await tap('e7'); await tap('e5');
  await expect(page.locator('[data-ply]')).toHaveCount(2);
  expect(await page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib)).toHaveLength(1);
});

test('téléphone à l’horizontale : échiquier et coups côte à côte, sans débordement', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  for (const url of ['./#/echiquier', './#/jouer', './#/lecons/regles-roque', './#/tactiques', './#/ouvertures/italienne']) {
    await page.goto(url);
    await page.locator('main').waitFor();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), url).toBeLessThanOrEqual(0);
  }
  await page.goto('./#/echiquier');
  const board = await page.getByTestId('board').boundingBox();
  const moves = await page.locator('.side-panel').boundingBox();
  expect(board!.height).toBeLessThanOrEqual(390);
  expect(board!.height).toBeGreaterThan(250);
  expect(moves!.x).toBeGreaterThan(board!.x + board!.width - 1); // à droite de l'échiquier
});

test('téléphone : « Exercice suivant » toujours à portée de pouce, puis remonte en haut du nouvel exercice', async ({ page }) => {
  await page.goto('./#/tactiques');
  await page.getByRole('button', { name: 'Voir la solution' }).click();
  const id = await page.locator('.puzzle-meta').getAttribute('data-puzzle-id');
  // Le bouton est visible dès le verdict, puis reste collé en bas de l'écran pendant la lecture de la solution.
  const next = page.getByTestId('next-puzzle');
  const visible = async () => {
    const b = (await next.boundingBox())!;
    const h = (await page.locator('.tabbar').boundingBox())!.y; // au-dessus de la barre d'onglets
    return b.y >= 0 && b.y + b.height <= h + 1;
  };
  await expect(page.getByTestId('feedback')).toBeVisible();
  expect(await visible()).toBe(true);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  expect(await visible()).toBe(true);
  expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await next.tap();
  await expect(page.locator('.puzzle-meta')).not.toHaveAttribute('data-puzzle-id', id!);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('téléphone : accueil épuré sur un seul écran, progression repliée derrière un bouton', async ({ page }) => {
  // Un joueur qui a commencé : une leçon entamée.
  await page.goto('./#/lecons/regles-pat');
  await page.getByTestId('lesson-next').click();
  await page.goto('./');
  await expect(page.getByTestId('home-resume')).toContainText('Le pat');

  // Tout tient sur l'écran : pas de défilement, pas de grille « Explorer ».
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await expect(page.locator('.home-explore')).toHaveCount(0);
  await expect(page.getByTestId('home-daily')).toBeInViewport();

  // Les statistiques sont repliées ; un toucher sur « Ma progression » les affiche.
  const progress = page.getByTestId('home-progress');
  await expect(page.getByTestId('home-streak-sum')).toHaveText('1');
  await expect(page.getByTestId('home-stats')).toBeHidden();
  await progress.locator('summary').tap();
  await expect(page.getByTestId('home-stats')).toBeVisible();
  await expect(page.getByTestId('home-streak')).toHaveText('1 jour');
  await progress.getByRole('link', { name: 'Statistiques détaillées' }).tap();
  await expect(page).toHaveURL(/#\/progression$/);
});

test('téléphone : barre d’onglets en bas, page en cours indiquée, consigne d’exercice visible sans défiler', async ({ page }) => {
  await page.goto('./');
  const tabs = page.getByRole('navigation', { name: 'Raccourcis' });
  await expect(tabs).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page');

  await tabs.getByRole('link', { name: 'Exercices' }).tap();
  await expect(page).toHaveURL(/#\/tactiques$/);
  await expect(tabs.getByRole('link', { name: 'Exercices' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.topbar')).toContainText('Exercices tactiques');
  // L'échiquier et la consigne tiennent au-dessus de la barre d'onglets.
  const prompt = page.getByTestId('puzzle-prompt');
  await expect(prompt).toBeVisible();
  const promptBox = (await prompt.boundingBox())!;
  const barBox = (await tabs.boundingBox())!;
  expect(promptBox.y + promptBox.height).toBeLessThanOrEqual(barBox.y);

  await tabs.getByRole('link', { name: 'Progrès' }).tap();
  await expect(page).toHaveURL(/#\/progression$/);
});

test('ordinateur : pas de barre d’onglets, accueil complet', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  await expect(page.getByRole('navigation', { name: 'Raccourcis' })).toBeHidden();
});

test('téléphone : « Ma progression » — menu déroulant, chiffres clés visibles, détails repliés', async ({ page }) => {
  await page.goto('./#/progression');
  const view = page.getByTestId('progress-view');
  await expect(view).toHaveValue('tableau');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.getByTestId('dashboard')).toContainText('Fourchette Elo indicative');
  // Le reste est replié ; un toucher l'ouvre.
  const more = page.getByTestId('dashboard-more');
  await expect(more.getByText('Temps d’apprentissage')).toBeHidden();
  await more.locator('summary').tap();
  await expect(more.getByText('Temps d’apprentissage')).toBeVisible();

  await view.selectOption('examens');
  await expect(page).toHaveURL(/onglet=examens/);
  await expect(page.getByTestId('exam-examen-regles')).toBeVisible();
  const badges = page.getByTestId('badges');
  await expect(badges.locator('.badge-list')).toBeHidden();
  await badges.locator('summary').tap();
  await expect(badges.locator('.badge-list')).toBeVisible();

  await view.selectOption('defis');
  await expect(page.getByTestId('daily')).toBeVisible();
  await expect(page.getByTestId('objectives').locator('summary')).toContainText('atteints');
});

test('téléphone : « Mon apprentissage » — la séance d’abord, le reste replié', async ({ page }) => {
  // Un profil existe (évaluation faite).
  await page.goto('./');
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('chess-master-academy');
      open.onsuccess = () => {
        const tx = open.result.transaction('profile', 'readwrite');
        tx.objectStore('profile').put({ id: 'me', createdAt: Date.now(), level: 'debutant', experience: 'rarement', goals: [], tactics: { rating: 900, count: 0 } });
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  });
  await page.goto('./#/apprentissage');
  const recs = page.getByTestId('recommendations');
  await expect(recs).toBeInViewport();
  const stats = page.getByTestId('learning-stats');
  await expect(stats.locator('summary')).toContainText('Débutant');
  await expect(page.getByTestId('profile-level')).toBeHidden();
  await stats.locator('summary').tap();
  await expect(page.getByTestId('profile-level')).toHaveText('Débutant');
  // Recommandations au-dessus des panneaux repliés.
  expect((await recs.boundingBox())!.y).toBeLessThan((await stats.boundingBox())!.y);
});

test('téléphone : leçons et ouvertures en sections repliables, réglages de partie compacts', async ({ page }) => {
  // Leçons : un module par section ; le premier module à faire est ouvert, les autres repliés.
  await page.goto('./#/lecons');
  const regles = page.getByTestId('course-regles');
  await expect(regles).toHaveAttribute('open', '');
  await expect(regles.locator('summary')).toContainText('0 / ');
  await expect(page.getByTestId('course-finales')).not.toHaveAttribute('open', '');
  await page.getByTestId('course-finales').locator('summary').tap();
  await expect(page.getByRole('link', { name: /Les mats élémentaires/ })).toBeVisible();

  // Ouvertures : Blancs ouverts, Noirs repliés ; la description longue n'est pas affichée.
  await page.goto('./#/ouvertures');
  await expect(page.getByTestId('openings-white')).toHaveAttribute('open', '');
  await expect(page.getByTestId('openings-black')).not.toHaveAttribute('open', '');
  await expect(page.locator('.opening-summary').first()).toBeHidden();

  // Jouer : description du niveau choisi seulement, bouton « Commencer » toujours à portée de pouce.
  await page.goto('./#/jouer');
  await expect(page.locator('.level-grid .choice .muted').first()).toBeHidden();
  await expect(page.locator('.level-desc')).toBeVisible();
  const start = (await page.getByTestId('start-game').boundingBox())!;
  const bar = (await page.locator('.tabbar').boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(bar.y + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
