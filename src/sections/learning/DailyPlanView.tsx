import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { stepGoal, type DailyPlan, type StepProgress } from '../../learning/dailyPlan';
import { loadDailyPlan } from '../../learning/dailyPlanStore';
import { useData } from '../../ui/useData';

/**
 * « Ta séance du jour » : les étapes dans l'ordre, chacune avec ce qu'il faut faire, combien de temps
 * et quand c'est fini. L'étape en cours est mise en avant ; les étapes faites sont cochées.
 */
export function DailyPlanList({ plan, footer }: { plan: DailyPlan; footer?: ReactNode }) {
  return (
    <section className="panel plan" data-testid="daily-plan">
      <div className="plan-head">
        <h2 className="panel-title">Ta séance du jour</h2>
        <span className="pill" data-testid="plan-summary">
          <strong>{plan.completed} / {plan.steps.length}</strong> étapes · ≈ {plan.minutes} min
        </span>
      </div>
      {plan.finished ? (
        <p className="feedback ok" data-testid="plan-finished">
          Séance du jour terminée ! Tu peux t’arrêter là : un nouveau programme t’attend demain. Tu veux continuer ? Tout le reste est en accès libre.
        </p>
      ) : (
        <p className="muted small plan-howto">Fais les étapes dans l’ordre. Chacune indique quoi faire, combien de temps y passer et quand passer à la suivante.</p>
      )}
      <ol className="plan-steps">
        {plan.steps.map((s, i) => (
          <PlanStepItem key={s.link + s.title} step={s} index={i} current={s === plan.next} />
        ))}
      </ol>
      {footer}
    </section>
  );
}

function PlanStepItem({ step: s, index, current }: { step: StepProgress; index: number; current: boolean }) {
  return (
    <li className={`plan-step${s.complete ? ' done' : ''}${current ? ' current' : ''}`} data-testid="plan-step" data-complete={s.complete}>
      <Link to={s.link} className="rec plan-rec">
        <span className="plan-num" aria-hidden="true">{s.complete ? '✓' : index + 1}</span>
        <span className="plan-body">
          <strong>{s.title}</strong>
          <span className="plan-goal">
            {stepGoal(s)}
            {s.target > 1 && <> · <b data-testid="plan-count">{s.done} / {s.target}</b></>}
            {s.detail && <> · <b>{s.detail}</b></>}
          </span>
          {s.target > 1 && !s.complete && (
            <span className="bar" aria-hidden="true"><span style={{ width: `${(s.done / s.target) * 100}%` }} /></span>
          )}
          <span className="muted small plan-when">{s.complete ? 'Étape terminée ✓' : s.doneWhen}</span>
          {!s.complete && <span className="muted small plan-why">{s.reason}</span>}
        </span>
        {current && <span className="btn btn-primary btn-small plan-go">{s.done > 0 || s.detail ? 'Continuer' : 'Commencer'}</span>}
      </Link>
    </li>
  );
}

/** Après l'étape suivante : un bouton vers elle, ou la fin de la séance. */
function NextLink({ plan, primary = true }: { plan: DailyPlan; primary?: boolean }) {
  if (!plan.next) {
    return <Link to="/" className={`btn${primary ? ' btn-primary' : ''}`} data-testid="plan-next">Séance terminée : retour à l’accueil</Link>;
  }
  return (
    <Link to={plan.next.link} className={`btn${primary ? ' btn-primary' : ''}`} data-testid="plan-next">
      Suite de ta séance : {plan.next.title}
    </Link>
  );
}

/**
 * Barre « séance du jour » des exercices tactiques : combien en faire, où j'en suis, quand m'arrêter.
 * `step` est l'étape qui correspond au thème affiché ; `other` une étape d'exercices sur un autre thème.
 */
export function PuzzlePlanBar({ plan, step, other, onUseTheme }: { plan: DailyPlan; step?: StepProgress; other?: StepProgress; onUseTheme: (theme: string) => void }) {
  if (step) {
    const i = plan.steps.indexOf(step) + 1;
    return (
      <div className={`plan-bar${step.complete ? ' done' : ''}`} data-testid="plan-bar" data-complete={step.complete}>
        <div className="plan-bar-line">
          <span className="muted small">Séance<span className="plan-bar-step"> du jour · étape {i} / {plan.steps.length}</span></span>
          <strong data-testid="plan-bar-count">{step.done} / {step.target} exercices</strong>
        </div>
        <span className="bar" aria-hidden="true"><span style={{ width: `${(step.done / step.target) * 100}%` }} /></span>
        {step.complete ? (
          <p className="small plan-bar-note">Objectif atteint : tu peux arrêter les exercices pour aujourd’hui.</p>
        ) : (
          <p className="muted small plan-bar-note">≈ {step.minutes} min au total. Arrête-toi après le {step.target}<sup>e</sup>, réussi ou non.</p>
        )}
      </div>
    );
  }
  if (other && !other.complete && other.measure.type === 'puzzles' && other.measure.theme) {
    const theme = other.measure.theme;
    return (
      <div className="plan-bar plan-bar-other" data-testid="plan-bar-other">
        <p className="small plan-bar-note">Séance du jour : <strong>{other.title}</strong> ({other.done} / {other.target})</p>
        <button type="button" className="btn btn-small" onClick={() => onUseTheme(theme)} data-testid="plan-use-theme">Y aller</button>
      </div>
    );
  }
  return null;
}

/** Bouton vers la suite de la séance (barre du bas des exercices). */
export function PlanNextButton({ plan }: { plan: DailyPlan }) {
  return <NextLink plan={plan} />;
}

/** Message de fin d'étape. */
export function PlanStepDoneNote({ plan }: { plan: DailyPlan }) {
  return (
    <p className="feedback ok" data-testid="plan-step-done">
      {plan.next ? 'Objectif atteint : tu peux arrêter les exercices pour aujourd’hui et passer à la suite de ta séance.' : 'Objectif atteint : toute ta séance du jour est faite. Bravo !'}
    </p>
  );
}

/** Après une leçon ou une ouverture qui valide l'étape : message et bouton vers la suite. */
export function PlanStepDone({ plan }: { plan: DailyPlan }) {
  return (
    <div className="plan-done" data-testid="plan-step-done">
      <p className="feedback ok">{plan.next ? 'Étape de ta séance terminée. Passe à la suite :' : 'Toute ta séance du jour est faite. Bravo !'}</p>
      <NextLink plan={plan} />
    </div>
  );
}

/**
 * Fin d'une leçon ou d'une ligne d'ouverture : si cette activité était une étape de la séance du jour,
 * dire si elle est validée et mener à l'étape suivante.
 */
export function PlanAfterActivity({ link }: { link: string }) {
  const { data: plan } = useData(() => loadDailyPlan(), [link]);
  if (!plan) return null;
  const step = plan.steps.find((s) => s.link === link) ?? (link.startsWith('/ouvertures/') ? plan.steps.find((s) => s.measure.type === 'opening' && !s.measure.id) : undefined);
  if (!step) return null;
  if (!step.complete) {
    return <p className="muted small" data-testid="plan-step-pending">Étape de ta séance du jour pas encore validée. {step.doneWhen}</p>;
  }
  return <PlanStepDone plan={plan} />;
}
