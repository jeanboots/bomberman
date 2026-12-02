# Bomberman

Clone web du **Bomberman** classique (1989) — jeu en grille vu de dessus.

Stack : **Vite + TypeScript + Three.js**.

## Lancement

```bash
npm install
npm run dev
```

Puis ouvrir l'URL affichée par Vite (par défaut http://localhost:5173).

## Scripts

| Commande          | Description                                        |
| ----------------- | -------------------------------------------------- |
| `npm run dev`     | Serveur de développement Vite (hot reload)         |
| `npm run build`   | Type-check TypeScript + build de production (`dist/`) |
| `npm run preview` | Sert le build de production en local               |

## Structure du projet

```
src/
├── main.ts        # Point d'entrée unique
├── game/          # Logique pure TS (testable, sans Three.js) : loop, state, config
├── entities/      # Entités du jeu (joueur, ennemis…) — logique pure
├── systems/       # Systèmes de mise à jour du monde (collisions, bombes, IA…)
├── levels/        # Données de niveaux (grille 12x10)
├── ui/            # Interface DOM (HUD)
└── render/        # Couche de rendu Three.js — seul endroit où `three` est importé
```

La logique du jeu (TS pur, testable) est séparée du rendu : Three.js n'est
utilisé que dans la couche `src/render/`.

## Règles cibles du jeu

Grille 12×10 · murs indestructibles · blocs destructibles · bombes à détonation
et portée · power-ups · ennemis · clé qui ouvre la porte.
