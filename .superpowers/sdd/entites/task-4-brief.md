### Task 4: 03-plants.md

**Files:**
- Create: `design/1-entité/03-plants.md`

**Interfaces:**
- Consumes: Variété, Lot de graines, Fournisseur (task 2) ; Emplacement (task 3)
- Produces: Plant, Origine du plant (structure), Groupe de plants, Mouvement (référencés par les tâches 5, 6, 7, 9, 10)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 3 — Plants` + « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. »

Entités :

1. **Plant**
   - `variete` — référence (Variété) — oui
   - `origine` — liste (Origine du plant) — oui — semis | achat.
   - `lot_graines` — référence (Lot de graines) — oui (si origine = semis)
   - `date_semis` — date — oui (si origine = semis)
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
   - `reference_fournisseur` — texte — non (si origine = achat)
   - `date_achat` — date — oui (si origine = achat)
   - `emplacement` — référence (Emplacement) — oui — Emplacement courant.
   - `etat` — liste (État du plant) — oui
   - `production_graines` — booléen — oui — Flag plant de production de graines (défaut : non).
   - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `date_arrachage` — date — oui (si état = arraché)
   - Description : suivi individuel (semis en plateau, achat) ; un plant par plug au semis, scindé en cas de germination multiple ; un plant acheté démarre à l'état *en croissance*.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Lot de graines (via lot_graines)` ; `N:1 — Fournisseur (via fournisseur)` ; `N:1 — Emplacement (via emplacement)` ; `1:N — Mouvement (via mouvement.plant)` ; `1:N — Récolte (via recolte.plant)` ; `1:N — Tâche (via tache.cible_plant)`
2. **Origine du plant** — `statut: structure`
   - Description : mode d'acquisition du plant, discriminé par `Plant.origine` ; champs matérialisés à plat sur Plant.
   - `origine` — liste (Origine du plant) — oui — semis | achat.
   - `lot_graines` — référence (Lot de graines) — oui (si origine = semis)
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
   - `reference_fournisseur` — texte — non
   - `date_achat` — date — oui (si origine = achat)
   - relations : `[]`
3. **Groupe de plants**
   - `variete` — référence (Variété) — oui
   - `emplacement` — référence (Emplacement) — oui — Zone de bac ou seau (semis direct).
   - `lot_graines` — référence (Lot de graines) — oui
   - `nombre_graines` — entier — oui — Nombre de graines approximatif.
   - `date_semis` — date — oui
   - `etat` — liste (État du plant) — oui — Pas de repiquage : *germé* → *en croissance* directement.
   - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `date_arrachage` — date — oui (si état = arraché)
   - Description : ensemble de plants issus d'un semis direct, suivi par groupe ; arraché en bloc en fin de cycle ; un emplacement peut accueillir plusieurs groupes successifs (historique conservé).
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement)` ; `N:1 — Lot de graines (via lot_graines)` ; `1:N — Récolte (via recolte.groupe)`
4. **Mouvement**
   - `plant` — référence (Plant) — oui
   - `date` — date — oui
   - `emplacement_origine` — référence (Emplacement) — oui
   - `emplacement_destination` — référence (Emplacement) — oui
   - relations : `N:1 — Plant (via plant)` ; `N:1 — Emplacement (via emplacement_origine)` ; `N:1 — Emplacement (via emplacement_destination)`

Listes contrôlées :
- **État du plant** — `semé`, `germé`, `en croissance`, `récoltable`, `en production de graines`, `arraché`
  - Règles de transition : *semé* → *germé* (levée) ; *germé* → *en croissance* (repiquage à 4 feuilles pour un plant de plateau ; directement après germination pour un groupe) ; *en croissance* → *récoltable* (manuel) ; *en croissance* / *récoltable* → *en production de graines* (sélection) ; → *arraché* (fin de cycle). Un plant acheté démarre à *en croissance*. Après une récolte successive, le plant reste *récoltable*.
- **Origine du plant** — `semis`, `achat`

Résumé : table des 4 blocs (Plant, Groupe de plants, Mouvement physiques ; Origine du plant structure).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 5 avertissements + `OK — 19 entités/structures vérifiées dans 4 fichiers.` (exit 0)

---

