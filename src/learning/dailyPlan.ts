/**
 * Programme du jour : les premières recommandations de la séance, chacune avec un objectif chiffré,
 * une durée indicative et un critère de fin clair (« quand est-ce que j'ai fini ? »).
 * Le programme est figé pour la journée : une étape terminée reste affichée (cochée) au lieu
 * d'être remplacée par une autre. L'avancement est recalculé à partir des données réelles du jour.
 * Fonctions pures, testées.
 */
import { dayKey } from '../progress/challenges';
import type { Attempt, Level, LessonProgress, Profile } from '../storage/db';
import { findLesson } from './lessons';
import { isExercise } from './lessons/types';
import { reviewTarget, type Recommendation } from './recommend';

/** Nombre d'étapes du programme du jour (le reste est facultatif). */
export const PLAN_SIZE = 3;

/** Ce qui compte pour l'avancement d'une étape. */
export type Measure =
  | { type: 'assessment' }
  | { type: 'puzzles'; theme?: string }
  | { type: 'drills' }
  | { type: 'lesson'; id: string; need?: number }
  | { type: 'opening'; id?: string };

export interface PlanStep {
  kind: Recommendation['kind'];
  title: string;
  reason: string;
  link: string;
  measure: Measure;
  /** Quantité à faire (exercices, positions, leçon…). */
  target: number;
  /** « exercices », « positions », « leçon »… (accordé avec target). */
  unit: string;
  /** Durée indicative en minutes. */
  minutes: number;
  /** Critère de fin, en une phrase. */
  doneWhen: string;
}

export interface StepProgress extends PlanStep {
  done: number;
  complete: boolean;
  /** Où reprendre (leçon commencée). */
  detail?: string;
}

export interface DailyPlan {
  day: string;
  steps: StepProgress[];
  /** Durée totale indicative. */
  minutes: number;
  completed: number;
  /** Première étape pas encore terminée. */
  next?: StepProgress;
  finished: boolean;
}

/** Exercices tactiques par jour selon le niveau : assez pour progresser, pas au point de s'épuiser. */
export function puzzleTarget(level: Level): number {
  return level === 'debutant-absolu' ? 6 : level === 'debutant' ? 8 : 10;
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** Transforme une recommandation en étape mesurable. */
export function toStep(r: Recommendation, ctx: { level: Level; drillsDue: number }): PlanStep {
  const base = { kind: r.kind, title: r.title, reason: r.reason, link: r.link };
  if (r.link === '/evaluation') {
    return { ...base, measure: { type: 'assessment' }, target: 1, unit: 'évaluation', minutes: 10, doneWhen: 'Terminé quand tu as répondu à toutes les questions de l’évaluation.' };
  }
  if (r.kind === 'drill') {
    const n = Math.max(1, Math.min(ctx.drillsDue, 5));
    return { ...base, title: `Retravailler ${n} ${plural(n, 'position', 'positions')} de tes parties`, measure: { type: 'drills' }, target: n, unit: plural(n, 'position', 'positions'), minutes: n * 2, doneWhen: `Terminé après ${n} ${plural(n, 'position travaillée', 'positions travaillées')}, réussie${n > 1 ? 's' : ''} ou non.` };
  }
  if (r.link.startsWith('/tactiques')) {
    const theme = new URLSearchParams(r.link.split('?')[1] ?? '').get('theme') ?? undefined;
    const n = puzzleTarget(ctx.level);
    return {
      ...base,
      measure: theme ? { type: 'puzzles', theme } : { type: 'puzzles' },
      target: n,
      unit: 'exercices',
      minutes: Math.round(n * 1.5),
      doneWhen: `Terminé après ${n} exercices${theme ? ' de ce thème' : ''}, réussis ou non. Inutile d’en faire plus : passe à l’étape suivante.`,
    };
  }
  if (r.link.startsWith('/lecons/')) {
    const id = r.link.slice('/lecons/'.length);
    const lesson = findLesson(id);
    const minutes = lesson?.minutes ?? 10;
    if (r.review && lesson) {
      const total = lesson.steps.filter(isExercise).length;
      const need = reviewTarget(total);
      return { ...base, measure: { type: 'lesson', id, need }, target: 1, unit: 'leçon', minutes, doneWhen: `Terminé quand tu finis la leçon avec au moins ${need} ${plural(need, 'exercice réussi', 'exercices réussis')} du premier coup sur ${total}, sans indice ni aide.` };
    }
    return { ...base, measure: { type: 'lesson', id }, target: 1, unit: 'leçon', minutes, doneWhen: 'Terminé quand tu arrives à l’écran « Leçon terminée ».' };
  }
  if (r.link.startsWith('/ouvertures/')) {
    return { ...base, measure: { type: 'opening', id: r.link.slice('/ouvertures/'.length) }, target: 1, unit: 'révision', minutes: 5, doneWhen: 'Terminé quand tu as rejoué la ligne jusqu’au bout (« Ligne terminée »).' };
  }
  // Ouvertures en général ou habitude sans exercice précis : une révision d'ouverture.
  return { ...base, measure: { type: 'opening' }, target: 1, unit: 'révision', minutes: 5, doneWhen: 'Terminé quand tu as rejoué une ligne d’ouverture jusqu’au bout.' };
}

export interface ProgressInput {
  attempts: readonly Attempt[];
  lessons: ReadonlyMap<string, LessonProgress>;
  profile?: Profile;
  now: number;
}

/** Quantité déjà faite aujourd'hui pour une étape. */
export function stepDone(step: PlanStep, input: ProgressInput): number {
  const today = dayKey(input.now);
  const isToday = (t: number | undefined) => t !== undefined && dayKey(t) === today;
  const todays = input.attempts.filter((a) => isToday(a.at));
  const m = step.measure;
  switch (m.type) {
    case 'assessment':
      return isToday(input.profile?.assessment?.completedAt) || todays.some((a) => a.kind === 'assessment') ? 1 : 0;
    case 'puzzles':
      return todays.filter((a) => a.kind === 'puzzle' && (!m.theme || a.themes.includes(m.theme))).length;
    case 'drills':
      return todays.filter((a) => a.kind === 'drill').length;
    case 'lesson': {
      const p = input.lessons.get(m.id);
      return p?.status === 'done' && isToday(p.completedAt) && (m.need === undefined || p.correct >= m.need) ? 1 : 0;
    }
    case 'opening':
      return todays.some((a) => a.kind === 'opening' && (!m.id || a.refId === m.id)) ? 1 : 0;
  }
}

/**
 * Programme du jour à jour : une étape faite ou commencée aujourd'hui garde sa place ; une étape pas encore
 * commencée reste si elle est toujours recommandée, sinon elle cède la place à la recommandation suivante
 * (ex. une leçon commencée entre-temps). Le programme garde au plus PLAN_SIZE étapes.
 */
export function mergeSteps(stored: readonly PlanStep[], fresh: readonly PlanStep[], doneToday: (s: PlanStep) => number): PlanStep[] {
  const used = new Set<string>();
  // Une étape commencée (ex. 4 exercices sur 10) ou faite ne change pas en cours de route.
  const kept = (s: PlanStep) => doneToday(s) > 0;
  const pool = fresh.filter((f) => !stored.some((s) => s.link === f.link && kept(s)));
  const take = () => {
    const f = pool.find((x) => !used.has(x.link));
    if (f) used.add(f.link);
    return f;
  };
  const out: PlanStep[] = [];
  for (const s of stored) {
    if (kept(s)) {
      out.push(s);
      used.add(s.link);
      continue;
    }
    const same = pool.find((f) => f.link === s.link && !used.has(f.link));
    if (same) {
      used.add(same.link);
      out.push(same);
    } else {
      const f = take();
      if (f) out.push(f);
    }
  }
  while (out.length < PLAN_SIZE) {
    const f = take();
    if (!f) break;
    out.push(f);
  }
  return out.slice(0, PLAN_SIZE);
}

/** Avancement du programme du jour. */
export function planProgress(day: string, steps: readonly PlanStep[], input: ProgressInput): DailyPlan {
  const out = steps.map((s) => {
    const done = Math.min(stepDone(s, input), s.target);
    const complete = done >= s.target;
    const lp = s.measure.type === 'lesson' ? input.lessons.get(s.measure.id) : undefined;
    const steps = s.measure.type === 'lesson' ? findLesson(s.measure.id)?.steps.length : undefined;
    const detail = !complete && lp?.status === 'in-progress' && steps ? `reprise à l’étape ${Math.min(lp.step + 1, steps)} sur ${steps}` : undefined;
    return { ...s, done, complete, ...(detail ? { detail } : {}) };
  });
  const next = out.find((s) => !s.complete);
  return {
    day,
    steps: out,
    minutes: out.reduce((n, s) => n + s.minutes, 0),
    completed: out.filter((s) => s.complete).length,
    next,
    finished: !next,
  };
}

/** Étape du programme qui correspond à la page des exercices tactiques (thème choisi ou entraînement adapté). */
export function puzzleStep(plan: DailyPlan | undefined, theme: string): StepProgress | undefined {
  return plan?.steps.find((s) => s.measure.type === 'puzzles' && (s.measure.theme ?? '') === theme);
}

/** « 10 exercices · ≈ 15 min » */
export const stepGoal = (s: PlanStep) => `${s.target > 1 ? `${s.target} ` : '1 '}${s.unit} · ≈ ${s.minutes} min`;
