### Task 7: 06-planification.md

**Files:**
- Create: `design/1-entité/06-planification.md`

**Interfaces:**
- Consumes: Variété (task 2) ; Plateau de semis, Emplacement (task 3) ; structure `Plage de dates` (task 1)
- Produces: Plan de semis, Plan d'occupation, Instruction d'occupation (structure), Affectation (structure), Succession de cultures (dérivé) ; Plan de semis référencé par la task 10

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 6 — Planification` + « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »

Entités :

1. **Plan de semis**
   - `variete` — référence (Variété) — oui
   - `date_prevue` — date — oui
   - `mode` — liste (Mode de semis) — oui — plateau | direct.
   - `plateau_cible` — référence (Plateau de semis) — oui (si mode = plateau)
   - `emplacement_cible` — référence (Emplacement) — oui (si mode = direct) — Zone de bac ou seau.
   - `quantite` — entier — oui — Nombre de plants (plateau) ou nombre de graines approximatif (direct).
   - `date_cible_germination` — date — non
   - `date_cible_recolte` — date — non
   - `statut` — liste (Statut de plan de semis) — oui — planifié | réalisé | annulé.
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Plateau de semis (via plateau_cible)` ; `N:1 — Emplacement (via emplacement_cible)` ; `1:N — Achat à réaliser (via achat.plan_semis)`
2. **Plan d'occupation**
   - `date_creation` — date — oui
   - `instructions_texte` — texte libre — non — Orientations générales de l'utilisateur.
   - `statut_validation` — liste (Statut de validation) — oui — en attente | validé | rejeté.
   - `date_validation` — date — oui (si statut_validation = validé ou rejeté)
   - `instructions` — liste de structures (Instruction d'occupation) — oui — Contraintes structurées par variété.
   - `affectations` — liste de structures (Affectation) — oui — Plan calculé par l'IA (affectations emplacement / variété / période).
   - relations : `1:N — Instruction d'occupation (via instructions)` ; `1:N — Affectation (via affectations)`
3. **Instruction d'occupation** — `statut: structure`
   - `variete` — référence (Variété) — oui
   - `emplacement_impose` — référence (Emplacement) — non
   - `quantite_cible` — entier — oui
   - `periode` — structure (Plage de dates) — oui
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement_impose)`
4. **Affectation** — `statut: structure`
   - `variete` — référence (Variété) — oui
   - `emplacement` — référence (Emplacement) — oui
   - `periode` — structure (Plage de dates) — oui
   - relations : `N:1 — Variété (via variete)` ; `N:1 — Emplacement (via emplacement)`
5. **Succession de cultures** — `statut: derive`
   - `emplacement` — référence (Emplacement) — oui
   - `enchainement` — texte — oui — `derive: oui` — Enchaînement des cultures dans l'emplacement avec périodes (ex. « Laitue (mars–juin) → Tomate (juillet–oct.) »).
   - Description : dérivée de l'historique d'occupation (pas d'entité dédiée).
   - relations : `N:1 — Emplacement (via emplacement)`

Note de fin de section *Entités* : « Date cible — pas d'entité autonome : champs `date_cible_germination` / `date_cible_recolte` du Plan de semis, du Plant et du Groupe de plants. »

Listes contrôlées :
- **Mode de semis** — `plateau`, `direct`
- **Statut de plan de semis** — `planifié`, `réalisé`, `annulé`
- **Statut de validation** — `en attente`, `validé`, `rejeté`

Résumé : table des 5 blocs (Plan de semis, Plan d'occupation physiques ; Instruction d'occupation, Affectation structures ; Succession de cultures dérivé).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 2 avertissements + `OK — 35 entités/structures vérifiées dans 7 fichiers.` (exit 0)

---

