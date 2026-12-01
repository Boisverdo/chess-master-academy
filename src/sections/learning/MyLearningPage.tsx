import { Link } from 'react-router-dom';
import { ALL_LESSONS } from '../../learning/lessons';
import { recommend } from '../../learning/recommend';
import { themeLabel } from '../../learning/puzzles/themes';
import { loadCoachData } from '../../coach/coachData';
import { dailyPlanFrom } from '../../learning/dailyPlanStore';
import { DailyPlanList } from './DailyPlanView';
import { LEVEL_LABELS } from '../../storage/db';
import { weakThemes } from '../../storage/learning';
import { Fold } from '../../ui/Fold';
import { useData } from '../../ui/useData';
import { PHONE_QUERY, useMediaQuery } from '../../ui/useMediaQuery';


export function MyLearningPage() {
  const { data } = useData(() => loadCoachData());
  const phone = useMediaQuery(PHONE_QUERY);
  if (!data) return <div className="page"><h1>Mon apprentissage</h1><p className="muted">Chargement…</p></div>;
  const { profile, lessons, openings, puzzleAttempts, stats, habits, drillsDue } = data;

  if (!profile) {
    return (
      <div className="page">
        <h1>Mon apprentissage</h1>
        <section className="hero">
          <p className="lead">Commence par une courte évaluation : ton entraîneur saura par où commencer et adaptera les exercices à ton niveau.</p>
          <Link to="/evaluation" className="btn btn-primary btn-large" data-testid="start-assessment">Commencer l’évaluation (10 min)</Link>
        </section>
      </div>
    );
  }

  const recs = recommend({ level: profile.level, lessons, openings, themeStats: stats, now: Date.now(), habits, drillsDue: drillsDue.length });
  const lessonsDone = ALL_LESSONS.filter((l) => lessons.get(l.id)?.status === 'done').length;
  const solved = puzzleAttempts.filter((a) => a.success).length;
  const weak = weakThemes(stats);
  const a = profile.assessment;

  const statsGrid = (
    <div className="summary-grid">
      <div className="stat-card">
        <span className="muted small">Niveau</span>
        <strong data-testid="profile-level">{LEVEL_LABELS[profile.level]}</strong>
        {a && <span className="muted small">Évalué le {new Date(a.completedAt).toLocaleDateString('fr-FR')}</span>}
      </div>
      <div className="stat-card">
        <span className="muted small">Cote d’exercices (estimation)</span>
        <strong>{profile.tactics.rating}</strong>
        <span className="muted small">{profile.tactics.count} exercice{profile.tactics.count > 1 ? 's' : ''} joué{profile.tactics.count > 1 ? 's' : ''}</span>
      </div>
      <div className="stat-card">
        <span className="muted small">Leçons terminées</span>
        <strong>{lessonsDone} / {ALL_LESSONS.length}</strong>
      </div>
      <div className="stat-card">
        <span className="muted small">Exercices réussis</span>
        <strong>{solved}</strong>
        <span className="muted small">Ouvertures pratiquées : {openings.length}</span>
      </div>
    </div>
  );
  const plan = dailyPlanFrom(data);
  const extra = recs.filter((r) => !plan.steps.some((s) => s.link === r.link));
  const session = (
    <DailyPlanList
      plan={plan}
      footer={extra.length > 0 && (
        <details className="plan-extra" data-testid="recommendations">
          <summary>Pour aller plus loin (facultatif) · {extra.length}</summary>
          <ol className="recs">
            {extra.map((r) => (
              <li key={r.link + r.title}>
                <Link to={r.link} className="rec">
                  <strong>{r.title}</strong>
                  <span className="muted small">{r.reason}</span>
                </Link>
              </li>
            ))}
          </ol>
        </details>
      )}
    />
  );
  const work = (
    <Fold title="Points à travailler" summary={weak.length ? `${weak.length} thème${weak.length > 1 ? 's' : ''}` : 'aucun confirmé'} testId="learning-weak">
      {weak.length ? (
        <ul>
          {weak.map((w) => (
            <li key={w.theme}>
              {themeLabel(w.theme)} : {Math.round(w.rate * 100)} % de réussite sans indice ({w.attempts} essais)
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Aucune faiblesse confirmée pour l’instant. Il faut au moins 5 essais sur un thème avant de conclure : une erreur isolée n’est pas une habitude.</p>
      )}
    </Fold>
  );
  const profileBox = (
    <Fold title="Ton profil" summary={LEVEL_LABELS[profile.level]}>
      {profile.goals.length > 0 && <p><strong>Objectifs :</strong> {profile.goals.join(' · ')}</p>}
      {a?.estimate && (
        <p>
          <strong>Fourchette indicative à l’évaluation :</strong> {a.estimate.low} – {a.estimate.high} <span className="muted small">(estimation, pas un Elo officiel)</span>
        </p>
      )}
      <Link to="/evaluation" className="btn btn-small">Refaire l’évaluation</Link>
    </Fold>
  );

  // Téléphone : la séance d'abord ; niveau, chiffres, points à travailler et profil se déplient au toucher.
  if (phone) {
    return (
      <div className="page phone-stack">
        <h1 className="title-in-topbar">Mon apprentissage</h1>
        {session}
        <Fold title="Tes chiffres" summary={<>{LEVEL_LABELS[profile.level]} · cote {profile.tactics.rating}</>} testId="learning-stats">
          {statsGrid}
        </Fold>
        {work}
        {profileBox}
      </div>
    );
  }

  return (
    <div className="page page-wide">
      <h1>Mon apprentissage</h1>
      {statsGrid}
      {session}
      <div className="two-cols">
        {work}
        {profileBox}
      </div>
    </div>
  );
}
