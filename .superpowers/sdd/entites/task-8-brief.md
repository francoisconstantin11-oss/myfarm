### Task 8: 07-tracabilite.md

**Files:**
- Create: `design/1-entité/07-tracabilite.md`

**Interfaces:**
- Consumes: rien de nouveau (domaine transversal)
- Produces: Journal des opérations, Campagne, Indicateur (hors v1)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 7 — Traçabilité & Amélioration continue` + « Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année. »

Entités :

1. **Journal des opérations**
   - `date` — date — oui
   - `type_operation` — liste (Type d'opération) — oui
   - `details` — texte — non
   - `resultat` — texte — non
   - `operation_source` — texte — non — Référence à l'opération d'origine (ex. « Mouvement du 12/03 ») ; vide si note libre. Lien polymorphe (semis, repiquage, récolte, arrachage, maintenance, production de graines…).
   - Description : table physique unique enregistrant à la fois les opérations (dérivées automatiquement) et les notes / observations libres datées.
   - relations : `[]`
2. **Campagne**
   - `nom` — texte — oui — Ex. « 2026 ».
   - `date_debut` — date — oui — Défaut : 1er janvier.
   - `date_fin` — date — oui — Défaut : 31 décembre.
   - Description : regroupement pour l'analyse, bornes de dates libres ; chaque opération est rattachée à la campagne dont l'intervalle contient sa date.
   - relations : `[]`
3. **Indicateur** — `statut: hors_v1`
   - `campagne` — référence (Campagne) — oui
   - `nom` — texte — oui — Ex. « rendement par culture », « taux de gaspillage ».
   - `valeur` — decimal — oui
   - relations : `N:1 — Campagne (via campagne)`

Listes contrôlées :
- **Type d'opération** — `semis`, `germination`, `repiquage`, `récolte`, `arrachage`, `production de graines`, `achat`, `maintenance`, `distribution d'alimentation`, `apport de sels minéraux`, `mesure d'eau`, `note libre`

Résumé : table des 3 blocs (Journal des opérations, Campagne physiques ; Indicateur hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 1 avertissement + `OK — 38 entités/structures vérifiées dans 8 fichiers.` (exit 0)

---

