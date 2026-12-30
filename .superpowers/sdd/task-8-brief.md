### Task 8: 06-planification.md

**Files:**
- Create: `design/2-fonction/06-planification.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-PA-01…07

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 6 — Planification` + « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Planification` ; `statut`/`ia` omis si v1/non) :

```yaml
F-PA-01:
  nom: Planifier un semis
  description: Planifier un semis (variété, date prévue, mode plateau / direct, cible, quantité, dates cibles de germination/récolte).
  domaine: Planification
  processus: [Planification]
  entites:
    - entite: Plan de semis
      roles: [création, écriture]
    - entite: Variété
      roles: [lecture]
    - entite: Plateau de semis
      roles: [lecture]
    - entite: Emplacement
      roles: [lecture]
  regles:
    - Mode plateau → plateau_cible ; mode direct → emplacement_cible (zone de bac ou seau).
```

**Attention** : F-PA-03 a `ia: oui`. Toute description/règle contenant `: ` doit être entourée de guillemets doubles (ex. F-PA-02 « plan d'occupation : champs structurés », F-PA-03 « (affectations emplacement / variété / période) : succession des cultures », F-PA-04 « Statut de validation : en attente → validé ou rejeté »).

Fonctions (id — nom — description — processus — entités(rôles) — ia — règles) :

1. **F-PA-01 — Planifier un semis**
   - description : Planifier un semis (variété, date prévue, mode plateau / direct, cible, quantité, dates cibles de germination/récolte).
   - processus : `[Planification]`
   - entités : Plan de semis (C/E), Variété (L), Plateau de semis (L), Emplacement (L)
   - regles : Mode plateau → plateau_cible ; mode direct → emplacement_cible (zone de bac ou seau).
2. **F-PA-02 — Saisir les instructions d'occupation**
   - description : Saisir les instructions de l'utilisateur pour le plan d'occupation : champs structurés (contraintes par variété — emplacement imposé, quantité cible, période) et texte libre (orientations générales).
   - processus : `[Planification]`
   - entités : Plan d'occupation (C/E), Instruction d'occupation (C), Variété (L), Emplacement (L)
3. **F-PA-03 — Calculer le plan d'occupation (IA)**
   - description : Calculer le plan d'occupation via l'IA (affectations emplacement / variété / période) : succession des cultures, éviter les emplacements vides, regrouper les plants d'une même variété, associer des espèces en symbiose, en tenant compte des emplacements adaptés à chaque culture et des instructions de l'utilisateur.
   - processus : `[Planification]`
   - entités : Plan d'occupation (E), Affectation (C), Emplacement (L), Variété (L), Association symbiotique (L), Emplacement adapté (L)
   - ia : oui
4. **F-PA-04 — Valider / rejeter le plan d'occupation**
   - description : Valider ou rejeter le plan d'occupation calculé par l'IA (avec date de validation).
   - processus : `[Planification]`
   - entités : Plan d'occupation (E)
   - regles : Statut de validation : en attente → validé ou rejeté (avec date_validation).
5. **F-PA-05 — Consulter le calendrier de semis**
   - description : Consulter le calendrier des semis planifiés.
   - processus : `[]`
   - entités : Plan de semis (L)
6. **F-PA-06 — Consulter la succession des cultures**
   - description : Consulter la succession des cultures dans chaque emplacement (dérivée de l'historique d'occupation).
   - processus : `[]`
   - entités : Succession de cultures (L), Emplacement (L)
7. **F-PA-07 — Mettre à jour le statut d'un plan de semis**
   - description : Mettre à jour le statut d'un plan de semis (planifié → réalisé / annulé).
   - processus : `[Planification, Semis]`
   - entités : Plan de semis (E)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 7 fonctions (toutes v1 ; F-PA-03 ia: oui).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 2 avertissements « fichier manquant » + `OK — 45 fonctions verifiees dans 7 fichiers.` (exit 0)
