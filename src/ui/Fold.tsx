import type { ReactNode } from 'react';
import { PHONE_QUERY, useMediaQuery } from './useMediaQuery';

/**
 * Panneau repliable sur téléphone, ouvert sur ordinateur.
 * Téléphone : un `details` dont le résumé montre le titre et, à droite, l'essentiel en quelques mots
 * (ex. « 3 / 12 ») ; un toucher l'ouvre. Ordinateur : le panneau habituel, inchangé.
 */
export function Fold({ title, summary, children, testId, className = '', defaultOpen = false }: {
  title: ReactNode;
  /** Ouvert au premier affichage (téléphone). */
  defaultOpen?: boolean;
  summary?: ReactNode;
  children: ReactNode;
  testId?: string;
  className?: string;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  if (!phone) {
    return (
      <section className={`panel ${className}`} data-testid={testId}>
        <h2 className="panel-title">{title}</h2>
        {children}
      </section>
    );
  }
  return (
    <details className={`panel fold ${className}`} data-testid={testId} open={defaultOpen || undefined}>
      <summary>
        <span className="fold-title">{title}</span>
        {summary !== undefined && <span className="fold-summary">{summary}</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
