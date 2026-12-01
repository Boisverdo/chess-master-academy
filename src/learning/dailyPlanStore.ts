/**
 * Programme du jour mémorisé (sur cet appareil, pour la journée) : terminer une leçon ne la remplace pas
 * par une autre, elle passe simplement à « terminée ». Les étapes pas encore faites suivent les
 * recommandations à jour.
 */
import { loadCoachData, type CoachData } from '../coach/coachData';
import { dayKey } from '../progress/challenges';
import { mergeSteps, PLAN_SIZE, planProgress, stepDone, toStep, type DailyPlan, type PlanStep } from './dailyPlan';
import { recommend, type Recommendation } from './recommend';

const KEY = 'cma-programme-du-jour';
const VERSION = 1;

interface Stored {
  v: number;
  day: string;
  /** Le programme a été calculé avec un profil (après l'évaluation) : sinon on le recalcule une fois le profil créé. */
  profile: boolean;
  steps: PlanStep[];
}

const ASSESSMENT: Recommendation = { kind: 'assessment', title: 'Évaluation initiale', reason: 'Ton entraînement s’adaptera à ton niveau réel.', link: '/evaluation' };

function read(): Stored | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Stored) : undefined;
    return s && s.v === VERSION && Array.isArray(s.steps) ? s : undefined;
  } catch {
    return undefined;
  }
}

function write(s: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible : le programme sera simplement recalculé */
  }
}

/** Les recommandations du moment, en étapes mesurables (un peu plus que PLAN_SIZE, pour remplacer une étape devenue inutile). */
export function buildSteps(data: Pick<CoachData, 'profile' | 'lessons' | 'openings' | 'stats' | 'habits' | 'drillsDue'>, now: number): PlanStep[] {
  const level = data.profile?.level ?? 'debutant';
  const recs = recommend({ level, lessons: data.lessons, openings: data.openings, themeStats: data.stats, now, habits: data.habits, drillsDue: data.drillsDue.length });
  const all = data.profile ? recs : [ASSESSMENT, ...recs];
  return all.slice(0, PLAN_SIZE + 3).map((r) => toStep(r, { level, drillsDue: data.drillsDue.length }));
}

/** Programme du jour avec son avancement, à partir de données déjà chargées. */
export function dailyPlanFrom(data: CoachData, now = Date.now()): DailyPlan {
  const day = dayKey(now);
  const input = { attempts: data.attempts, lessons: data.lessons, profile: data.profile, now };
  const stored = read();
  const fresh = buildSteps(data, now);
  const steps = stored && stored.day === day && stored.profile === !!data.profile
    ? mergeSteps(stored.steps, fresh, (s) => stepDone(s, input))
    : fresh.slice(0, PLAN_SIZE);
  write({ v: VERSION, day, profile: !!data.profile, steps });
  return planProgress(day, steps, input);
}

export async function loadDailyPlan(now = Date.now()): Promise<DailyPlan> {
  return dailyPlanFrom(await loadCoachData(now), now);
}
