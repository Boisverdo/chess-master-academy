import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { archiveLabel, normalizeUsername, safeChessComUrl, type ChessComProfile, type ChessComStats } from '../../integrations/chesscom/client';
import { importMonths, TIME_CLASS_LABELS, type ImportSummary, type TimeClass } from '../../integrations/chesscom/importer';
import { chessComClient } from '../../integrations/chesscom/service';
import type { IntegrationRecord } from '../../storage/db';
import { disconnectIntegration, existingExternalIds, getIntegration, saveGameRecord, saveIntegration } from '../../storage/repo';
import { Modal } from '../../ui/Modal';
import { AutoImportPanel, BatchAnalysisPanel, errText, SummaryLine, toggle } from '../integrations/shared';
import { useData } from '../../ui/useData';
import { Fold } from '../../ui/Fold';


export function ChessComPage() {
  const { data: integration } = useData(() => getIntegration().then((i) => i ?? null));
  return (
    <div className="page page-wide">
      <h1 className="title-in-topbar">Chess.com et mes parties</h1>
      <p className="lead page-intro">Importe tes parties publiques Chess.com pour que ton entraîneur les analyse. Cette liaison est facultative : tout le reste de l’application fonctionne sans elle.</p>
      {integration === undefined ? <p className="muted">Chargement…</p> : integration === null ? <Connect /> : <Connected integration={integration} />}
    </div>
  );
}

function Connect() {
  const [username, setUsername] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ profile: ChessComProfile; stats: ChessComStats } | null>(null);

  const search = async () => {
    setError(null);
    setFound(null);
    setBusy(true);
    try {
      const u = normalizeUsername(username);
      const profile = await chessComClient().profile(u);
      const stats = await chessComClient().stats(u);
      setFound({ profile, stats });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="two-cols">
      <section className="panel">
        <h2 className="panel-title">Lier mon pseudo Chess.com</h2>
        <label className="field">
          <span>Ton pseudo Chess.com</span>
          <input className="text-input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" spellCheck={false} placeholder="ex. MonPseudo" data-testid="chesscom-username" />
        </label>
        <label className="check consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="chesscom-consent" />
          <span>J’accepte que l’application interroge l’API publique de Chess.com pour ce pseudo (profil, statistiques et parties publiques, en lecture seule) et enregistre ces données sur cet appareil.</span>
        </label>
        <button type="button" className="btn btn-primary" disabled={!consent || !username.trim() || busy} onClick={search} data-testid="chesscom-search">
          {busy ? 'Recherche…' : 'Rechercher mon profil'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {found && (
          <div className="found" data-testid="chesscom-found">
            <p>
              Profil trouvé : <strong>{found.profile.username}</strong>
              {found.profile.name ? ` (${found.profile.name})` : ''}
              {found.profile.joined ? `, membre depuis ${new Date(found.profile.joined * 1000).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : ''}.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="chesscom-confirm"
              onClick={() => saveIntegration({ id: 'chesscom', username: found.profile.username.toLowerCase(), consentAt: Date.now(), profile: found.profile, stats: found.stats, refreshedAt: Date.now() })}
            >
              C’est bien moi
            </button>{' '}
            <button type="button" className="btn" onClick={() => setFound(null)}>Ce n’est pas moi</button>
          </div>
        )}
      </section>
      <Fold title="Ce que fait (et ne fait pas) cette liaison" summary="lecture seule, sans mot de passe">
        <ul>
          <li><strong>Lecture seule</strong> : l’API publique de Chess.com ne permet aucune action sur ton compte.</li>
          <li><strong>Aucun mot de passe</strong> : ni Chess.com, ni Google. Ton seul pseudo suffit, car les parties sont publiques.</li>
          <li><strong>Connexion avec Google</strong> : elle sert à ouvrir ta session sur le site Chess.com. Chess.com ne propose pas aux applications externes de l’utiliser, et ce n’est pas nécessaire ici.</li>
          <li><strong>Données stockées sur cet appareil</strong>, jamais ailleurs. Tu peux tout supprimer à tout moment.</li>
          <li><strong>Requêtes une par une</strong>, conformément aux règles de Chess.com ; les mois déjà téléchargés ne sont pas redemandés.</li>
        </ul>
        <p className="muted small">Autre possibilité, sans aucune requête : télécharge tes parties au format PGN depuis l’historique de Chess.com, puis importe le fichier dans <Link to="/analyse">Analyse des parties</Link>.</p>
      </Fold>
    </div>
  );
}

const CLASSES: TimeClass[] = ['rapid', 'blitz', 'bullet', 'daily'];

function Connected({ integration }: { integration: IntegrationRecord }) {
  const profile = integration.profile as ChessComProfile | undefined;
  const stats = (integration.stats ?? {}) as ChessComStats;
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [archives, setArchives] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [classes, setClasses] = useState<Set<string>>(new Set(['rapid', 'blitz', 'daily']));
  const [ratedOnly, setRatedOnly] = useState(false);
  const [importing, setImporting] = useState<{ month: string; done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleteGames, setDeleteGames] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const refresh = async () => {
    setError(null);
    setRefreshing(true);
    try {
      const p = await chessComClient().profile(integration.username);
      const s = await chessComClient().stats(integration.username);
      await saveIntegration({ ...integration, profile: p, stats: s, refreshedAt: Date.now() });
    } catch (e) {
      setError(errText(e));
    } finally {
      setRefreshing(false);
    }
  };

  const loadArchives = async () => {
    setError(null);
    try {
      const list = (await chessComClient().archives(integration.username)).reverse();
      setArchives(list);
      setSelected(new Set(list.slice(0, 3)));
    } catch (e) {
      setError(errText(e));
    }
  };

  const runImport = async () => {
    setError(null);
    setSummary(null);
    abort.current = new AbortController();
    const urls = (archives ?? []).filter((u) => selected.has(u));
    setImporting({ month: '', done: 0, total: urls.length });
    try {
      const s = await importMonths(chessComClient(), integration.username, urls, { timeClasses: classes, ratedOnly }, {
        existing: await existingExternalIds(),
        save: (r) => saveGameRecord(r),
        signal: abort.current.signal,
        onProgress: (p) => setImporting({ month: p.month, done: p.done, total: p.total }),
      });
      setSummary(s);
      await saveIntegration({ ...integration, lastImportAt: Date.now() });
    } catch (e) {
      setError(errText(e));
    } finally {
      setImporting(null);
    }
  };

  return (
    <>
      <div className="two-cols">
        <section className="panel" data-testid="chesscom-profile">
          <h2 className="panel-title">Profil lié</h2>
          <p>
            <strong>{profile?.username ?? integration.username}</strong>
            {profile?.title ? ` · ${profile.title}` : ''}
            {safeChessComUrl(profile?.url) && (
              <> · <a href={safeChessComUrl(profile?.url)!} target="_blank" rel="noopener noreferrer">voir sur Chess.com</a></>
            )}
          </p>
          <table className="summary-table">
            <thead>
              <tr><th>Cadence</th><th>Cote actuelle</th><th>Meilleure</th><th>V / N / D</th></tr>
            </thead>
            <tbody>
              {(['chess_rapid', 'chess_blitz', 'chess_bullet', 'chess_daily'] as const).map((k) => {
                const b = stats[k];
                if (!b) return null;
                return (
                  <tr key={k}>
                    <th>{TIME_CLASS_LABELS[k.replace('chess_', '') as TimeClass]}</th>
                    <td>{b.last?.rating ?? '—'}</td>
                    <td>{b.best?.rating ?? '—'}</td>
                    <td>{b.record ? `${b.record.win} / ${b.record.draw} / ${b.record.loss}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Cotes officielles de Chess.com (données publiques), relevées le {integration.refreshedAt ? new Date(integration.refreshedAt).toLocaleDateString('fr-FR') : '—'}. Elles ne se comparent pas directement à ta cote d’exercices dans cette application.</p>
          <div className="row">
            <button type="button" className="btn btn-small" onClick={refresh} disabled={refreshing}>{refreshing ? 'Actualisation…' : 'Actualiser'}</button>
            <button type="button" className="btn btn-small" onClick={() => setConfirm(true)}>Délier ce compte</button>
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Importer mes parties</h2>
          {!archives ? (
            <button type="button" className="btn btn-primary" onClick={loadArchives} data-testid="chesscom-archives">Afficher les mois disponibles</button>
          ) : archives.length === 0 ? (
            <p className="muted">Aucune partie publique sur ce compte.</p>
          ) : (
            <>
              <div className="month-list" role="group" aria-label="Mois à importer">
                {archives.map((u) => (
                  <label key={u} className="check">
                    <input type="checkbox" checked={selected.has(u)} onChange={() => setSelected(toggle(selected, u))} />
                    <span>{archiveLabel(u).label}</span>
                  </label>
                ))}
              </div>
              <p className="small"><strong>Cadences :</strong></p>
              <div className="chips">
                {CLASSES.map((c) => (
                  <button key={c} type="button" className={`chip${classes.has(c) ? ' active' : ''}`} aria-pressed={classes.has(c)} onClick={() => setClasses(toggle(classes, c))}>{TIME_CLASS_LABELS[c]}</button>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" checked={ratedOnly} onChange={(e) => setRatedOnly(e.target.checked)} />
                <span>Parties classées seulement</span>
              </label>
              {importing ? (
                <div>
                  <p className="muted" data-testid="chesscom-import-progress">Import : {importing.done} / {importing.total} mois {importing.month && `(${importing.month})`}</p>
                  <button type="button" className="btn btn-small" onClick={() => abort.current?.abort()}>Interrompre</button>
                </div>
              ) : (
                <button type="button" className="btn btn-primary" disabled={!selected.size || !classes.size} onClick={runImport} data-testid="chesscom-import">
                  Importer {selected.size} mois
                </button>
              )}
              <p className="muted small">Les parties en Chess960 ou autres variantes sont ignorées. Les parties déjà importées ne sont pas dupliquées.</p>
            </>
          )}
          {summary && <SummaryLine summary={summary} testId="chesscom-summary" />}
        </section>
      </div>

      <AutoImportPanel
        integration={integration}
        prefix="chesscom"
        service="Chess.com"
        scope="seulement les mois récents"
        classes={CLASSES}
        labels={TIME_CLASS_LABELS}
        defaults={['rapid', 'blitz', 'daily']}
        run={(force) => import('../../integrations/chesscom/autoRunner').then(({ autoImportNow }) => autoImportNow(force))}
      />

      <BatchAnalysisPanel source="chesscom" label="Chess.com" />
      {error && <p className="error" role="alert">{error}</p>}

      <Modal
        open={confirm}
        title="Délier le compte Chess.com"
        onClose={() => setConfirm(false)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Annuler</button>
            <button type="button" className="btn btn-primary" data-testid="chesscom-disconnect" onClick={async () => { setConfirm(false); await disconnectIntegration(deleteGames); }}>Délier</button>
          </>
        }
      >
        <p>Le pseudo « {integration.username} », ses statistiques et le cache des mois téléchargés seront supprimés de cet appareil.</p>
        <label className="check">
          <input type="checkbox" checked={deleteGames} onChange={(e) => setDeleteGames(e.target.checked)} />
          <span>Supprimer aussi les parties importées et leurs analyses</span>
        </label>
      </Modal>
    </>
  );
}
