import { describe, expect, it } from 'vitest';
import { DAY_MS, dayKey } from '../progress/challenges';
import type { Attempt, LessonProgress } from '../storage/db';
import { planProgress, puzzleStep, puzzleTarget, toStep, type PlanStep } from './dailyPlan';
import { ALL_LESSONS } from './lessons';
import { isExercise } from './lessons/types';
import type { Recommendation } from './recommend';

const T0 = new Date(2026, 11, 1, 15, 0, 0).getTime();
const day = dayKey(T0);
const att = (over: Partial<Attempt>): Attempt => ({ kind: 'puzzle', refId: 'x', themes: ['fourchette'], success: false, hints: 0, at: T0, ...over });
const rec = (link: string, over: Partial<Recommendation> = {}): Recommendation => ({ kind: 'tactics', title: 't', reason: 'r', link, ...over });
const ctx = { level: 'intermediaire' as const, drillsDue: 0 };
const progress = (steps: PlanStep[], attempts: Attempt[] = [], lessons = new Map<string, LessonProgress>()) => planProgress(day, steps, { attempts, lessons, now: T0 });

describe('programme du jour', () => {
  it('exercices tactiques : un nombre fixe selon le niveau, une durée et un critère de fin', () => {
    expect(puzzleTarget('debutant-absolu')).toBe(6);
    expect(puzzleTarget('debutant')).toBe(8);
    expect(puzzleTarget('avance')).toBe(10);
    const s = toStep(rec('/tactiques'), ctx);
    expect(s).toMatchObject({ target: 10, unit: 'exercices', minutes: 15, measure: { type: 'puzzles' } });
    expect(s.doneWhen).toContain('Terminé après 10 exercices');
    expect(toStep(rec('/tactiques?theme=fourchette'), ctx).measure).toEqual({ type: 'puzzles', theme: 'fourchette' });
  });

  it('compte les exercices du jour (réussis ou non), seulement du thème demandé, et plafonne à l’objectif', () => {
    const any = toStep(rec('/tactiques'), ctx);
    const fork = toStep(rec('/tactiques?theme=fourchette'), ctx);
    const attempts = [att({}), att({ success: true }), att({ themes: ['clouage'] }), att({ at: T0 - DAY_MS }), att({ kind: 'puzzle-review' })];
    const p = progress([any, fork], attempts);
    expect(p.steps.map((s) => s.done)).toEqual([3, 2]);
    const full = progress([any], Array.from({ length: 14 }, () => att({})));
    expect(full.steps[0]).toMatchObject({ done: 10, complete: true });
    expect(full.finished).toBe(true);
  });

  it('leçon : terminée aujourd’hui ; leçon à revoir : terminée aujourd’hui avec le score demandé', () => {
    const lesson = ALL_LESSONS.find((l) => l.steps.filter(isExercise).length >= 3)!;
    const total = lesson.steps.filter(isExercise).length;
    const plain = toStep(rec(`/lecons/${lesson.id}`, { kind: 'lesson' }), ctx);
    const review = toStep(rec(`/lecons/${lesson.id}`, { kind: 'lesson', review: true }), ctx);
    expect(plain).toMatchObject({ target: 1, unit: 'leçon', minutes: lesson.minutes });
    const need = (review.measure as { need: number }).need;
    expect(need).toBe(Math.ceil(total * 0.7 - 1e-9));
    expect(review.doneWhen).toContain(`au moins ${need}`);

    const lp = (over: Partial<LessonProgress>) => new Map([[lesson.id, { lessonId: lesson.id, status: 'done', step: 0, correct: total, total, updatedAt: T0, completedAt: T0, ...over } as LessonProgress]]);
    expect(progress([plain], [], lp({})).steps[0]!.complete).toBe(true);
    expect(progress([plain], [], lp({ completedAt: T0 - DAY_MS })).steps[0]!.complete).toBe(false);
    expect(progress([plain], [], lp({ status: 'in-progress', completedAt: undefined })).steps[0]!.complete).toBe(false);
    expect(progress([review], [], lp({ correct: need - 1 })).steps[0]!.complete).toBe(false);
    expect(progress([review], [], lp({ correct: need })).steps[0]!.complete).toBe(true);
  });

  it('ouverture, positions de mes parties et évaluation', () => {
    const op = toStep(rec('/ouvertures/italienne', { kind: 'opening' }), ctx);
    expect(progress([op], [att({ kind: 'opening', refId: 'espagnole' })]).steps[0]!.complete).toBe(false);
    expect(progress([op], [att({ kind: 'opening', refId: 'italienne' })]).steps[0]!.complete).toBe(true);

    const drills = toStep(rec('/entraineur', { kind: 'drill' }), { level: 'debutant', drillsDue: 9 });
    expect(drills).toMatchObject({ target: 5, minutes: 10, title: 'Retravailler 5 positions de tes parties' });
    expect(progress([drills], [att({ kind: 'drill' }), att({ kind: 'drill' })]).steps[0]!.done).toBe(2);

    const assess = toStep(rec('/evaluation', { kind: 'assessment' }), ctx);
    expect(progress([assess], [att({ kind: 'assessment' })]).steps[0]!.complete).toBe(true);
  });

  it('étape suivante, durée totale et correspondance avec la page des exercices', () => {
    const steps = [toStep(rec('/ouvertures/italienne', { kind: 'opening' }), ctx), toStep(rec('/tactiques?theme=fourchette'), ctx)];
    const p = progress(steps, [att({ kind: 'opening', refId: 'italienne' })]);
    expect(p).toMatchObject({ completed: 1, minutes: 20, finished: false });
    expect(p.next).toBe(p.steps[1]);
    expect(puzzleStep(p, 'fourchette')).toBe(p.steps[1]);
    expect(puzzleStep(p, '')).toBeUndefined();
  });
});

describe('programme du jour : mise à jour dans la journée', () => {
  const a = toStep(rec('/lecons/a', { kind: 'lesson' }), ctx);
  const b = toStep(rec('/tactiques'), ctx);
  const c = toStep(rec('/ouvertures/italienne', { kind: 'opening' }), ctx);
  const d = toStep(rec('/lecons/d', { kind: 'lesson' }), ctx);
  const links = (s: PlanStep[]) => s.map((x) => x.link);

  it('une étape faite ou commencée reste à sa place, même si elle n’est plus recommandée', async () => {
    const { mergeSteps } = await import('./dailyPlan');
    // La leçon a est terminée : les recommandations proposent maintenant d à sa place.
    expect(links(mergeSteps([a, b, c], [d, b, c], (s) => (s === a ? 1 : 0)))).toEqual(['/lecons/a', '/tactiques', '/ouvertures/italienne']);
  });

  it('une étape pas faite et plus recommandée cède la place à la suivante', async () => {
    const { mergeSteps } = await import('./dailyPlan');
    expect(links(mergeSteps([a, b, c], [d, b, c], () => 0))).toEqual(['/lecons/d', '/tactiques', '/ouvertures/italienne']);
    expect(links(mergeSteps([a], [a, b, c], () => 0))).toEqual(['/lecons/a', '/tactiques', '/ouvertures/italienne']);
  });
});
