### Task 10: Vérification finale et couverture spec

**Files:**
- Modify: aucun (contrôle uniquement)

**Interfaces:**
- Consumes: les 9 fichiers des tâches 1-9
- Produces: confirmation que le livrable est complet et conforme

- [ ] **Step 1: Vérification formelle complète**

Run: `python design/tools/verify-entites.py`
Expected: `OK — 39 entités/structures vérifiées dans 9 fichiers.` (exit 0, aucun avertissement)

- [ ] **Step 2: Contrôle de couverture spec**

Vérifier manuellement, en croisant `design/specs/2026-11-20-modele-entites-design.md` :
1. Les 39 blocs YAML correspondent à l'inventaire de la spec (section 5) : 8 (01) + 5 (02) + 4 (03) + 4 (04) + 7 (05) + 5 (06) + 3 (07) + 1 (08) + 2 structures partagées (README).
2. Chaque marquage `statut` correspond à la spec : dérivés = stock restant, taux de germination, réapprovisionnement, statut du plateau, prochaine échéance, en_retard, enchainement, quantite_totale ; hors v1 = Rendement, Indicateur ; structures = Origine du plant, Instruction d'occupation, Affectation, Plage de mois, Plage de dates.
3. Chaque fichier de domaine a ses 4 sections (`## Entités`, `## Listes contrôlées`, `## Résumé`) et sa table de résumé complète.
4. Les 10 décisions de modélisation de la spec (section 6) sont respectées (surtout : Emplacement adapté en entité, unité de récolte sur Culture, plan d'occupation avec 2 structures, journal en table unique).

- [ ] **Step 3: Corriger les écarts éventuels**

Pour chaque écart trouvé : corriger le fichier concerné, relancer `python design/tools/verify-entites.py` (exit 0 attendu).
