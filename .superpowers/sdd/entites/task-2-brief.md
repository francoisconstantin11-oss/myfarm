### Task 2: 01-cultures-semences.md

**Files:**
- Create: `design/1-entité/01-cultures-semences.md`

**Interfaces:**
- Consumes: conventions du README (task 1), structure `Plage de mois` (task 1)
- Produces: Culture, Variété, Caractéristiques de culture, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique (référencés par les tâches 4, 5, 6, 8, 9, 10)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 1 — Cultures & Semences` + « Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux). »

Entités (champs : nom — type — obligatoire — description) :

1. **Culture**
   - `nom` — texte — oui — Nom de la culture (ex. « Laitue »).
   - `unite_recolte` — liste (Unité de récolte) — oui — Unité de récolte (g / kg / pièce), éditable.
   - relations : `1:N — Variété (via variete.culture)` ; `1:N — Emplacement adapté (via emplacement_adapte.culture)` ; `1:N — Association symbiotique (via association_symbiotique.culture_a)` ; `1:N — Association symbiotique (via association_symbiotique.culture_b)` ; `1:N — Gaspillage (via gaspillage.culture)`
2. **Variété**
   - `nom` — texte — oui — Nom de la variété (ex. « Batavia »).
   - `culture` — référence (Culture) — oui — Culture dont la variété est un sous-type.
   - relations : `N:1 — Culture (via culture)` ; `1:1 — Caractéristiques de culture (via caracteristiques.variete)`
3. **Caractéristiques de culture**
   - `variete` — référence (Variété) — oui — Variété décrite.
   - `periode_semis` — liste de structures (Plage de mois) — non — Période(s) de semis, retour sur l'année possible.
   - `periode_recolte` — liste de structures (Plage de mois) — non — Période(s) de récolte, retour sur l'année possible.
   - `temperature_germination_min` — decimal — non — Température minimale favorisant la germination (°C).
   - `temperature_germination_max` — decimal — non — Température maximale favorisant la germination (°C).
   - `eclairage_germination` — booléen — non — Éclairage recommandé pour la germination (oui/non).
   - `duree_germination_min` — entier — non — Durée minimale de germination (jours).
   - `duree_germination_max` — entier — non — Durée maximale de germination (jours).
   - relations : `N:1 — Variété (via variete)`
4. **Lot de graines**
   - `variete` — référence (Variété) — oui — Variété du lot.
   - `origine` — liste (Origine du lot) — oui — achat | production interne.
   - `fournisseur` — référence (Fournisseur) — oui (si origine = achat)
   - `reference_fournisseur` — texte — non — Référence fournisseur du produit.
   - `date_achat` — date — oui (si origine = achat)
   - `plant_production` — référence (Plant) — oui (si origine = production interne) — Plant de production de graines d'origine.
   - `date_recolte_graines` — date — oui (si origine = production interne)
   - `quantite_initiale` — decimal — oui — Quantité initiale du lot.
   - `unite` — liste (Unité de quantité de graines) — oui — graines | grammes.
   - `stock_restant` — decimal — oui — `derive: oui` — Quantité restante ; dérivé : quantité initiale − graines semées.
   - `taux_germination` — decimal — non — `derive: oui` — Taux de germination (%) ; dérivé : levées / semées.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Fournisseur (via fournisseur)` ; `N:1 — Plant (via plant_production)`
5. **Consommable de semis**
   - `type` — liste (Type de consommable) — oui — easyplug | plateau.
   - `stock` — entier — oui — Stock disponible ; pour *plateau*, dérivé du nombre de plateaux disponibles (domaine Emplacements).
   - `seuil_alerte` — entier — oui — Seuil sous lequel le réapprovisionnement est signalé.
   - `reapprovisionnement` — booléen — oui — `derive: oui` — Flag de réapprovisionnement ; vrai si stock < seuil d'alerte.
   - relations : `[]`
6. **Fournisseur**
   - `nom` — texte — oui — Nom du fournisseur (graines, plants).
   - relations : `1:N — Lot de graines (via lot_graines.fournisseur)` ; `1:N — Plant (via plant.fournisseur)` ; `1:N — Achat à réaliser (via achat.fournisseur)`
7. **Emplacement adapté**
   - `culture` — référence (Culture) — oui — Culture concernée.
   - `type_emplacement` — liste (Type d'emplacement adapté) — oui — godet | seau | zone de bac.
   - `preference` — entier — oui — Ordre de préférence (1 = plus adapté).
   - relations : `N:1 — Culture (via culture)`
8. **Association symbiotique**
   - `culture_a` — référence (Culture) — oui — Première culture de l'association.
   - `culture_b` — référence (Culture) — oui — Seconde culture de l'association.
   - `benefice` — texte — non — Bénéfice / effet (ex. « repousse les pucerons »).
   - relations : `N:1 — Culture (via culture_a)` ; `N:1 — Culture (via culture_b)`

Listes contrôlées (section `## Listes contrôlées`) :
- **Unité de récolte** — `g`, `kg`, `pièce` (éditable par culture)
- **Origine du lot** — `achat`, `production interne`
- **Unité de quantité de graines** — `graines`, `grammes`
- **Type de consommable** — `easyplug`, `plateau`
- **Type d'emplacement adapté** — `godet`, `seau`, `zone de bac` (pas d'alvéole : support de semis, pas de croissance)

Résumé : table des 8 entités (toutes physiques).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 7 avertissements « fichier manquant » + `OK — 10 entités/structures vérifiées dans 2 fichiers.` (exit 0)

---

