### Task 6: 05-taches.md

**Files:**
- Create: `design/1-entité/05-taches.md`

**Interfaces:**
- Consumes: Plant, Groupe de plants (task 4)
- Produces: Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 5 — Tâches` + « Actions à réaliser sur les plants et sur le système, avec rappels. »

Entités :

1. **Tâche**
   - `type` — référence (Type de tâche) — oui
   - `cible` — liste (Cible de tâche) — oui — plant | groupe | système.
   - `cible_plant` — référence (Plant) — oui (si cible = plant)
   - `cible_groupe` — référence (Groupe de plants) — oui (si cible = groupe)
   - `date_prevue` — date — oui
   - `statut` — liste (Statut de tâche) — oui — à faire | faite | annulée.
   - `date_realisation` — date — oui (si statut = faite)
   - `observations` — texte libre — non
   - `recurrente` — booléen — oui — Défaut : non.
   - `frequence` — texte libre — oui (si recurrente = oui) — Fréquence libre par tâche (ex. « toutes les 2 semaines », « saisonnière : 2 sem. mars–oct. »).
   - `prochaine_echeance` — date — oui — `derive: oui` — Prochaine échéance d'une tâche récurrente.
   - relations : `N:1 — Type de tâche (via type)` ; `N:1 — Plant (via cible_plant)` ; `N:1 — Groupe de plants (via cible_groupe)`
2. **Type de tâche**
   - `nom` — texte — oui — Liste contrôlée éditable par l'utilisateur.
   - relations : `1:N — Tâche (via tache.type)`
3. **Distribution d'alimentation**
   - `date` — date — oui
   - `quantite_chargee` — decimal — oui — Grammes chargés dans le distributeur.
   - `quantite_distribuee` — decimal — non — Grammes distribués effectivement.
   - `reglage` — référence (Réglage) — non — Valeur paramétrée en vigueur au moment de la distribution.
   - relations : `N:1 — Réglage (via reglage)`
4. **Réglage**
   - `date` — date — oui
   - `valeur` — decimal — oui — Quantité de distribution paramétrée sur le distributeur (grammes).
   - Description : historique des réglages du distributeur automatique.
   - relations : `1:N — Distribution d'alimentation (via distribution.reglage)`
5. **Apport de sels minéraux**
   - `date` — date — oui
   - `quantite_k` — decimal — oui — Grammes réellement versés (sulfate de potassium).
   - `quantite_mg` — decimal — oui — Grammes réellement versés (sulfate de magnésium).
   - `quantite_fe` — decimal — oui — Grammes réellement versés (chélate de fer).
   - Description : liste des sels fixe (K, Mg, Fe) ; apport manuel et ajustable ; fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars).
   - relations : `[]`
6. **Mesure d'eau**
   - `date` — date — oui
   - `parametre` — liste (Paramètre d'eau) — oui — NO3 | pH | température | KH | NO2.
   - `valeur` — decimal — oui
   - `type_test` — liste (Type de test) — oui — bandelette | goutte | numérique.
   - Description : un enregistrement par paramètre ; les fréquences de mesure peuvent différer par paramètre.
   - relations : `[]`
7. **Rappel** — `statut: derive`
   - `tache` — référence (Tâche) — oui — Tâche dont l'échéance déclenche le rappel.
   - `echeance` — date — oui — Date d'échéance.
   - `en_retard` — booléen — oui — `derive: oui` — Vrai si l'échéance est dépassée.
   - Description : vue in-app « tâches du jour / en retard » (pas de notification externe).
   - relations : `N:1 — Tâche (via tache)`

Listes contrôlées :
- **Statut de tâche** — `à faire`, `faite`, `annulée`
- **Cible de tâche** — `plant`, `groupe`, `système`
- **Paramètre d'eau** — `NO3`, `pH`, `température`, `KH`, `NO2`
- **Type de test** — `bandelette`, `goutte`, `numérique`

Résumé : table des 7 blocs (6 physiques + Rappel dérivé).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 3 avertissements + `OK — 30 entités/structures vérifiées dans 6 fichiers.` (exit 0)

---

