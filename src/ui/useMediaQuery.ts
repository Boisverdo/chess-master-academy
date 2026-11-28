import { useSyncExternalStore } from 'react';

/** Largeur sous laquelle la barre latérale devient un tiroir (même valeur que dans theme.css). */
export const DRAWER_QUERY = '(max-width: 860px)';
/** Téléphone (même valeur que dans mobile.css) : accueil épuré et barre d'onglets en bas. */
export const PHONE_QUERY = '(max-width: 640px)';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia?.(query);
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}
