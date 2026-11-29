# 💣 Bomberman Clone v1 — Instructions pour agents IA

## Contexte
Clone du **Bomberman** classique (1989) — jeu web en grille, vu de dessus.
- **Stack** : Vite + TypeScript + Three.js
- **Code** : ce dossier (`D:\AiFactory\bomberman`)
- **Tickets** : Linear → projet **« Bomberman Clone v1 »** (équipe JON), tickets BM-01 → BM-18

## Règle d'or
**Un ticket ne peut être démarré que si TOUS ses « blocked by » sont en état Done.**
Le premier ticket disponible est **BM-01 (JON-5)**.

## Workflow par ticket (obligatoire)
1. **Choisir** : `node tools/linear.mjs next` (ou MCP Linear : `list_issues`) → prendre le 1er ticket non bloqué.
2. **Lire** : la description du ticket = objectif + critères d'acceptation + notes techniques. C'est ta spec complète.
3. **Implémenter** dans ce dossier, en respectant les critères d'acceptation.
4. **Vérifier** : `npm run dev` fonctionne ; toutes les cases du ticket sont cochées (tester dans le navigateur).
5. **Commit** : un commit git par ticket — message : `BM-XX: <titre> (JON-N)`.
6. **Clôturer** : passer le ticket en **Done** + commentaire récapitulatif (fichiers créés, décisions, limites connues).

## Conventions d'architecture
- Séparation logique / rendu : logique TypeScript pure (testable), Three.js uniquement dans la couche render
- Event bus pour la communication entre systèmes : `bomb:exploded`, `item:picked`, `score:changed`, `key:picked`, `enemy:killed`, `game:over`, `game:victory`
- Niveaux en JSON dans `src/levels/` (types de tile : `EMPTY`, `DESTRUCTIBLE`, `INDESTRUCTIBLE`, `DOOR`, `KEY_BLOCK`)
- UI (HUD, écrans) en DOM / HTML-CSS, pas en Three.js

## Outils Linear
- **Préféré** : serveur MCP officiel Linear (`list_issues`, `get_issue`, `save_issue`, `save_comment`)
- **Fallback** : `node tools/linear.mjs <commande>` (lit la clé API depuis `~/.lin/store.apiKey.json`)
  - `next` — liste des tickets non bloqués, dans l'ordre
  - `show JON-N` — détail complet d'un ticket (description, dépendances et leur état)
  - `done JON-N "résumé du travail"` — passe le ticket en Done + ajoute un commentaire

## Si tu es bloqué
Si un bug d'un ticket déjà terminé t'empêche d'avancer : laisse un commentaire sur LE TICKET CONCERNÉ en expliquant le problème, puis arrête-toi. Ne modifie pas le périmètre d'un autre ticket sans l'annoncer dans un commentaire.
