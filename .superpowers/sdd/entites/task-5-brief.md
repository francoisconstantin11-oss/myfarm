### Task 5: 04-recoltes.md

**Files:**
- Create: `design/1-entité/04-recoltes.md`

**Interfaces:**
- Consumes: Plant, Groupe de plants (task 4) ; Culture (task 2)
- Produces: Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 4 — Récoltes` + « Prélèvements sur les plants et suivi post-récolte. »

Entités :

1. **Récolte**
   - `plant` — référence (Plant) — oui (si non groupe)
   - `groupe` — référence (Groupe de plants) — oui (si non plant)
   - `date` — date — oui
   - `quantite` — decimal — oui — Dans l'unité de récolte de la culture.
   - `type` — liste (Type de récolte) — oui — unique | successive.
   - relations : `N:1 — Plant (via plant)` ; `N:1 — Groupe de plants (via groupe)`
2. **Gaspillage**
   - `date` — date — oui
   - `culture` — référence (Culture) — oui
   - `quantite` — decimal — oui — Dans l'unité de récolte de la culture.
   - `motif` — référence (Motif de gaspillage) — oui
   - `plant` — référence (Plant) — non
   - relations : `N:1 — Culture (via culture)` ; `N:1 — Motif de gaspillage (via motif)` ; `N:1 — Plant (via plant)`
3. **Motif de gaspillage**
   - `nom` — texte — oui — Liste contrôlée éditable par l'utilisateur.
   - relations : `1:N — Gaspillage (via gaspillage.motif)`
4. **Rendement** — `statut: hors_v1`
   - `culture` — référence (Culture) — oui
   - `quantite_totale` — decimal — oui — `derive: oui` — Somme des récoltes dans l'unité de la culture.
   - relations : `N:1 — Culture (via culture)`

Listes contrôlées :
- **Type de récolte** — `unique`, `successive`

Résumé : table des 4 blocs (Récolte, Gaspillage, Motif de gaspillage physiques ; Rendement hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 4 avertissements + `OK — 23 entités/structures vérifiées dans 5 fichiers.` (exit 0)

---

