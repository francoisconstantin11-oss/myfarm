### Task 9: 08-achat.md

**Files:**
- Create: `design/1-entité/08-achat.md`

**Interfaces:**
- Consumes: Variété, Fournisseur, Lot de graines (task 2) ; Plan de semis (task 7)
- Produces: Achat à réaliser (aucune référence entrante)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 8 — Achat` + « Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement. »

Entités :

1. **Achat à réaliser**
   - `type` — liste (Type d'achat) — oui — plant | graine.
   - `variete` — référence (Variété) — oui
   - `quantite` — decimal — oui
   - `unite` — liste (Unité d'achat) — oui — graines | grammes | plants.
   - `date_cible` — date — oui — Date cible d'achat.
   - `origine` — liste (Origine de l'achat) — oui — planification | manuel.
   - `plan_semis` — référence (Plan de semis) — oui (si origine = planification)
   - `statut` — liste (Statut d'achat) — oui — à acheter | acheté.
   - `fournisseur` — référence (Fournisseur) — oui (si statut = acheté)
   - `reference_fournisseur` — texte — non (si statut = acheté)
   - `date_achat` — date — oui (si statut = acheté)
   - `lot_cree` — référence (Lot de graines) — oui (si type = graine et statut = acheté) — Un nouveau lot est créé à chaque achat.
   - Description : à l'achat d'une graine, crée un nouveau Lot de graines ; à l'achat d'un plant, crée les plants (domaine Plants).
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Plan de semis (via plan_semis)` ; `N:1 — Fournisseur (via fournisseur)` ; `1:1 — Lot de graines (via lot_cree)` ; `1:N — Plant (via création à l'achat)`

Listes contrôlées :
- **Type d'achat** — `plant`, `graine`
- **Unité d'achat** — `graines`, `grammes`, `plants`
- **Origine de l'achat** — `planification`, `manuel`
- **Statut d'achat** — `à acheter`, `acheté`

Résumé : table de l'entité (physique).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: `OK — 39 entités/structures vérifiées dans 9 fichiers.` (exit 0, aucun avertissement)

---

