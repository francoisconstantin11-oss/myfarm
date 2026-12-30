### Task 3: 02-emplacements.md

**Files:**
- Create: `design/1-entité/02-emplacements.md`

**Interfaces:**
- Consumes: conventions du README (task 1)
- Produces: Bac, Tour, Plateau de semis, Emplacement, Placement du plateau (référencés par les tâches 5, 7, 8)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 2 — Emplacements` + « Structure physique de la serre et occupation des emplacements. »

Entités :

1. **Bac**
   - `numero` — texte — oui — Numéro du bac (B1…B3).
   - relations : `1:N — Emplacement (via emplacement.bac)`
2. **Tour**
   - `numero` — texte — oui — Numéro de la tour (T1…T12).
   - relations : `1:N — Emplacement (via emplacement.tour)`
3. **Plateau de semis**
   - `numero` — texte — oui — Numéro du plateau (P1…P8), extensible ; numéro persistant en cas de remplacement.
   - `statut` — liste (Statut du plateau) — oui — `derive: oui` — occupé tant qu'une alvéole est occupée, disponible sinon.
   - relations : `1:N — Emplacement (via emplacement.plateau)` ; `1:1 — Placement du plateau (via placement.plateau)`
4. **Emplacement**
   - `type` — liste (Type d'emplacement) — oui — godet | seau | alvéole | zone de bac.
   - `tour` — référence (Tour) — oui (si type = godet ou seau)
   - `bac` — référence (Bac) — oui (si type = zone de bac)
   - `plateau` — référence (Plateau de semis) — oui (si type = alvéole)
   - `position` — entier — oui (si type = godet ou alvéole) — godet : 1-9 ; alvéole : 1-24.
   - `nom` — texte — oui (si type = zone de bac) — Nom de la zone (découpage dynamique).
   - `ordre` — entier — oui (si type = zone de bac) — Ordre de la zone dans le bac.
   - Description de l'entité : conteneur de 0 à N plants ; capacité maximale : godet = 1, autres illimitées.
   - relations : `N:1 — Tour (via tour)` ; `N:1 — Bac (via bac)` ; `N:1 — Plateau de semis (via plateau)` ; `1:N — Plant (via plant.emplacement)` ; `1:N — Groupe de plants (via groupe.emplacement)` ; `1:N — Mouvement (via mouvement.emplacement_origine / emplacement_destination)`
5. **Placement du plateau**
   - `plateau` — référence (Plateau de semis) — oui — Plateau concerné.
   - `lieu` — liste (Lieu) — oui — serre | maison.
   - `exposition` — liste (Exposition) — oui — noir | lumière.
   - `statut` — liste (Statut de placement) — oui — suggéré | validé (suggéré par l'application, validé par l'utilisateur).
   - relations : `1:1 — Plateau de semis (via plateau)`

Listes contrôlées :
- **Type d'emplacement** — `godet`, `seau`, `alvéole`, `zone de bac`
- **Statut du plateau** — `occupé`, `disponible` (dérivé)
- **Lieu** — `serre`, `maison`
- **Exposition** — `noir`, `lumière`
- **Statut de placement** — `suggéré`, `validé`

Résumé : table des 5 entités (toutes physiques).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 6 avertissements + `OK — 15 entités/structures vérifiées dans 3 fichiers.` (exit 0)

---

