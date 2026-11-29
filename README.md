# Bomberman Clone v1

Clone du **Bomberman** classique (1989) — jeu web en grille, vu de dessus.
Stack : **Vite + TypeScript + Three.js**.

## Lancement

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5173 dans le navigateur.

## Build de production

```bash
npm run build    # typecheck (tsc) + build Vite → dist/
npm run preview  # sert le build localement
```

## Structure du code

- `src/main.ts` — point d'entrée unique
- `src/game/` — logique pure TypeScript (testable, sans Three.js) : game loop avec delta time (`loop.ts`), état du jeu (`state.ts`), event bus (`events.ts`)
- `src/render/` — couche de rendu : Three.js uniquement ici (caméra orthographique top-down, sol coloré, grille 12x10)
- `src/entities/` — entités du jeu (joueur, ennemis, bombes…)
- `src/systems/` — systèmes (mouvement, collisions, explosions…)
- `src/levels/` — niveaux en JSON
- `src/ui/` — UI DOM / HTML-CSS (HUD, écrans)

## Tickets

Le projet est suivi sur Linear (projet « Bomberman Clone v1 », équipe JON).
Voir `AGENTS.md` pour le workflow par ticket.
