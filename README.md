# Bomberman

Jeu de Bomberman en 3D — Vite + TypeScript + Three.js.

> ⚠️ Le dépôt a été remis à zéro (« clean slate ») : la première itération (BM-01 → BM-04)
> a été supprimée pour repartir de zéro. La feuille de route est suivie dans Linear.

## Workflow Linear ↔ GitHub

Les tickets Linear sont la source de vérité ; chaque ticket devient une pull request,
sans mise à jour manuelle entre les outils :

1. **Ticket** — un ticket Linear (`JON-x`) décrit le travail à faire.
2. **Branche** — le travail se fait sur `linear/<ID>` (ex. `linear/JON-2`).
3. **Commit** — le message de commit référence l'ID du ticket (ex. `JON-2: …`),
   ce qui permet à l'intégration GitHub ↔ Linear de synchroniser automatiquement
   le statut du ticket avec les commits et PR associés.
4. **Pull Request** — la PR cible `main`, son titre reprend le titre du ticket,
   et son corps contient l'URL du ticket Linear (voir `.github/PULL_REQUEST_TEMPLATE.md`).

### Intégrations utilisées

| Outil | Rôle |
| --- | --- |
| [Linear](https://linear.app/jon-banana) | Source de vérité : tickets, priorités, statuts |
| GitHub (`jeanboots/bomberman`) | Code, branches, PRs — les commits/PRs mentionnant `JON-x` relient automatiquement le ticket |
| Claude Code (agents) | Exécute les tickets : implémentation → build/tests → commit → push → PR |

## Développement

Projet à repartir de zéro — voir les tickets Linear pour la feuille de route.
