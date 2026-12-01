# Chess Master Academy — instructions pour Claude

## Graphify (carte du code)

Ce projet est indexé dans Graphify sous le dépôt `Boisverdo/chess-master-academy` (branche `main`).
Le connecteur Graphify est disponible dans Claude Code.

- **Avant de modifier du code existant**, utiliser Graphify pour comprendre où l'on met les pieds :
  - `graphify_find` / `search` pour trouver un fichier, un composant ou une fonction ;
  - `graphify_callers` et `graphify_trace` pour voir qui appelle quoi ;
  - `graphify_impact` pour savoir ce qu'une modification risque de casser ;
  - `graphify_tests_for` pour savoir quels tests couvrent la zone touchée, et les lancer.
- Toujours passer `repository_id: "Boisverdo/chess-master-academy"` aux outils Graphify.
- **Le graphe reflète le dernier `push` sur `main`**, pas les fichiers locaux non poussés. En cas de doute
  ou d'écart, le code local fait foi : le relire avant de conclure.
- Graphify ne fait que lire. Les modifications se font toujours dans les fichiers locaux, puis se vérifient
  avec `npm run test:all`.
- `remember` (notes enregistrées sur le dépôt) : seulement pour une décision durable ou une particularité
  du projet, jamais pour des secrets, des clés ou des données personnelles.
