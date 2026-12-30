# Task 10 — Vérification finale et couverture spec

Date : 2026-11-20
Périmètre : les 9 fichiers de `design/1-entité/` (README + 8 domaines)
Spec (source de vérité) : `design/specs/2026-11-20-modele-entites-design.md`

## Step 1 — Vérification formelle complète

Commande (lancée depuis `C:\llm\proto-method`, **sans** `--no-xref` → mode complet,
références croisées + listes contrôlées + structures vérifiées) :

```
python design/tools/verify-entites.py
```

Sortie exacte (accents altérés dans la console Windows, seul le code de sortie et le
comptage font foi) :

```
OK — 39 entit?s/structures v?rifi?es dans 9 fichiers.
```

- **Code de sortie : 0**
- **Aucun avertissement, aucune erreur.**
- Le comptage (39 entités/structures dans 9 fichiers) correspond à l'attendu.
- En mode complet, le script a vérifié : validité YAML (1 entité/bloc), `statut` valide,
  `description`/`champs`/`relations` présents, vocabulaire des types, format des
  relations, et — pour les références croisées — que chaque `référence (X)` pointe vers
  une entité connue, chaque `liste (X)` vers une liste contrôlée documentée, et chaque
  `structure (X)` / `liste de structures (X)` vers une structure documentée.

**Corrections appliquées : aucune** (aucune erreur signalée).

## Step 2 — Contrôle de couverture spec

### Check 1 — Nombre et inventaire des entités (spec §5)

| Fichier | Attendu | Réel | Entités |
|---|---|---|---|
| `01-cultures-semences.md` | 8 | 8 | Culture, Variété, Caractéristiques de culture, Lot de graines, Consommable de semis, Fournisseur, Emplacement adapté, Association symbiotique |
| `02-emplacements.md` | 5 | 5 | Bac, Tour, Plateau de semis, Emplacement, Placement du plateau |
| `03-plants.md` | 4 | 4 | Plant, Origine du plant (structure), Groupe de plants, Mouvement |
| `04-recoltes.md` | 4 | 4 | Récolte, Gaspillage, Motif de gaspillage, Rendement (hors v1) |
| `05-taches.md` | 7 | 7 | Tâche, Type de tâche, Distribution d'alimentation, Réglage, Apport de sels minéraux, Mesure d'eau, Rappel (dérivé) |
| `06-planification.md` | 5 | 5 | Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé) |
| `07-tracabilite.md` | 3 | 3 | Journal des opérations, Campagne, Indicateur (hors v1) |
| `08-achat.md` | 1 | 1 | Achat à réaliser |
| `README.md` | 2 | 2 | Plage de mois, Plage de dates (structures partagées) |
| **Total** | **39** | **39** | |

- `État du plant` est une liste contrôlée (pas de bloc YAML) — conforme à la spec.
- `Date cible` n'est pas une entité autonome — notée en ligne de texte dans `06` — conforme.
- Chaque nom d'entité est présent dans le bon fichier.

**Résultat : PASS**

### Check 2 — Marquages `statut`

Champs dérivés (`derive: oui`) — les 8 attendus sont présents :

| Champ | Entité / fichier |
|---|---|
| `stock_restant` | Lot de graines (01) |
| `taux_germination` | Lot de graines (01) |
| `reapprovisionnement` | Consommable de semis (01) |
| `statut` | Plateau de semis (02) |
| `prochaine_echeance` | Tâche (05) |
| `en_retard` | Rappel (05) |
| `enchainement` | Succession de cultures (06) |
| `quantite_totale` | Rendement (04) |

`statut` au niveau entité :

- `derive` : Rappel (05), Succession de cultures (06) ✓
- `hors_v1` : Rendement (04), Indicateur (07) ✓
- `structure` : Origine du plant (03), Instruction d'occupation (06), Affectation (06), Plage de mois (README), Plage de dates (README) ✓

**Résultat : PASS**

### Check 3 — Structure des fichiers

Chaque fichier de domaine (8) comporte, dans l'ordre :
1. `# Domaine N — Nom` + 1 phrase de description ✓
2. `## Entités` ✓
3. `## Listes contrôlées` ✓
4. `## Résumé` avec table `| Entité | Nature | Relations principales |` complète ✓

Les 8 fichiers sont conformes ; les tables de résumé listent toutes les entités du fichier.

**Résultat : PASS**

### Check 4 — Décisions de modélisation (spec §6)

| # | Décision | Respectée |
|---|---|---|
| 1 | Emplacement adapté = entité à part entière | ✓ (01, réf. Culture + type + préférence) |
| 2 | Origine du plant = structure discriminée sur Plant | ✓ (03, `statut: structure`, champs à plat sur Plant) |
| 3 | Mesure d'eau rattachée au domaine Tâches | ✓ (05) |
| 4 | Double nature du plateau (Plateau de semis + Consommable de semis, stock dérivé) | ✓ (02 + 01) |
| 5 | Unité de récolte portée par Culture | ✓ (01 ; quantités de Récolte/Gaspillage dans cette unité, 04) |
| 6 | Plan d'occupation = 1 entité + 2 structures enfants + statut de validation | ✓ (06) |
| 7 | Journal des opérations = table unique, source polymorphe | ✓ (07, champ `operation_source`) |
| 8 | Champs dérivés documentés, non stockés | ✓ (les 8 champs ci-dessus) |
| 9 | Obligation conditionnelle `obligatoire: oui (si …)` | ✓ (utilisé partout) |
| 10 | Règles de transition d'état dans la liste *État du plant* | ✓ (03 : plant acheté démarre *en croissance* ; groupe *germé* → *en croissance* direct ; *récoltable* manuel ; reste *récoltable* après récolte successive ; → *arraché* en fin de cycle) |

**Résultat : PASS**

## Step 3 — Écarts corrigés

Aucun écart trouvé aux Steps 1 et 2. **Aucune correction appliquée.**
La vérification complète (sans flag) reste en exit 0.

## Confirmation de l'item ouvert connu

- `08-achat.md` (ligne 51) : `reference_fournisseur` utilise `obligatoire: "non (si statut = acheté)"` — **toujours présent**.
- `03-plants.md` (ligne 35) : `reference_fournisseur` utilise `obligatoire: non` (simple) — **toujours présent**.

Les deux rendus sont confirmés présents. **Non modifié** (décision de niveau spec,
reportée au contrôleur).

## Problèmes / réserves

- **Observation mineure (non-écart)** : la spec §5 liste « plants créés (réf., si plant) »
  comme champ d'*Achat à réaliser* ; le fichier modélise ce lien comme une relation
  `1:N — Plant (via création à l'achat)` plutôt que comme un champ. Choix de modélisation
  raisonnable (un achat crée plusieurs plants, une référence unique ne suffirait pas).
  Aucune correction appliquée.
- **Observation mineure (non-écart)** : la décision 10 de la spec §6 dit « après récolte
  finale → *arraché* » ; la règle de transition du fichier dit « → *arraché* (fin de
  cycle) ». Sémantiquement cohérent. Aucune correction appliquée.

## Conclusion

Livrable complet et conforme : 39 entités/structures vérifiées (exit 0), couverture spec
complète sur les 4 contrôles (PASS), aucun écart à corriger.

## Final review fixes

Corrections issues par la revue finale du livrable complet (2026-11-20), appliquées puis
re-vérifiées.

### Fix 1 — `design/1-entité/08-achat.md` (entité *Achat à réaliser*, champ `reference_fournisseur`)

- Avant : `obligatoire: "non (si statut = acheté)"` / `description: Référence fournisseur de l'achat (commande, catalogue, etc.).`
- Après : `obligatoire: non` / `description: Référence fournisseur de l'achat ; à renseigner à l'achat.`
- La forme `non (si …)` était hors du formalisme documenté (`oui`, `non`, `"oui (si <condition>)"`) et se lisait à l'envers. `nom` et `type` inchangés ; aucun autre champ touché.

### Fix 2 — `design/plans/2026-11-20-modele-entites.md` (Task 9, liste des champs d'*Achat à réaliser*)

- Avant : `` - `reference_fournisseur` — texte — non (si statut = acheté) ``
- Après : `` - `reference_fournisseur` — texte — non ``
- Une seule occurrence dans le plan (recherche globale de `non (si statut = acheté`) ; le plan ne contredit plus ses propres contraintes globales.

### Fix 3 — `design/specs/2026-11-20-modele-entites-design.md` (§4.2 Vocabulaire des types)

- Ajout d'une ligne manquante dans le tableau des types, après `structure (Nom)` :
  `| liste de structures (Nom) | liste de sous-structures imbriquées (ex. périodes multiples) |`
- Le livrable utilise ce type ; la spec le documentisait sans l'inclure dans le tableau. Format identique aux lignes existantes.

### Fix 4 — `design/tools/verify-entites.py` (durcissement du vérificateur)

- Ajout dans la boucle de validation par champ (après la vérification du `type`) : la valeur de `obligatoire` doit être exactement `oui`, exactement `non`, ou commencer par `oui (si ` et finir par `)`. Toute autre valeur produit l'erreur :
  `<fichier>/<entité>: obligatoire invalide '<valeur>' (champ <nom>)`
- Condition implémentée : `ob == "oui" or ob == "non" or (ob.startswith("oui (si ") and ob.endswith(")"))` (appliquée seulement si la clé est présente et non vide, afin de ne pas dupliquer l'erreur existante « champ sans 'obligatoire' »).
- Aucun autre comportement du script modifié.

### Re-vérification complète

Commande (depuis `C:\llm\proto-method`, sans flag) :

```
python design/tools/verify-entites.py
```

Sortie (accents altérés dans la console Windows, seul le code de sortie et le comptage font foi) :

```
OK — 39 entit?s/structures v?rifi?es dans 9 fichiers.
```

- **Code de sortie : 0** — aucun avertissement, aucune erreur.
- Le vérificateur durci passe sur le `08-achat.md` corrigé.
- Contrôle de rejet : la condition rejette bien `non (si x)` et `non (si statut = acheté)` (ainsi que `OUI`), et accepte `oui`, `non`, `oui (si x)`.
