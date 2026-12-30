### Task 5: 03-plants.md

**Files:**
- Create: `design/2-fonction/03-plants.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-PL-01…10

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 3 — Plants` + « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Plants` ; `statut`/`ia` omis si v1/non) :

```yaml
F-PL-01:
  nom: Enregistrer un semis en plateau
  description: Saisir un semis en plateau (variété, lot, plateau, alvéoles/plugs, nombre de graines par plug) ; crée un plant par plug à l'état semé, consomme les graines et les Easyplug.
  domaine: Plants
  processus: [Semis]
  entites:
    - entite: Plant
      roles: [création]
    - entite: Lot de graines
      roles: [écriture]
    - entite: Consommable de semis
      roles: [écriture]
    - entite: Emplacement
      roles: [écriture]
    - entite: Plateau de semis
      roles: [lecture]
    - entite: Placement du plateau
      roles: [création]
    - entite: Variété
      roles: [lecture]
  regles:
    - Un plant est créé par plug, à l'état semé (suivi individuel).
    - Le plateau n'est pas consommé (libéré au repiquage).
    - Le placement initial du plateau est suggéré par l'application (éclairage de germination) et validé par l'utilisateur.
    - Définir la date cible de germination.
```

**Attention YAML** : toute description ou règle contenant `: ` (deux-points + espace) doit être entourée de guillemets doubles (ex. la règle F-PL-03 « taux de germination du lot : levées / semées »).

Fonctions (id — nom — description — processus — entités(rôles) — règles) :

1. **F-PL-01 — Enregistrer un semis en plateau**
   - description : Saisir un semis en plateau (variété, lot, plateau, alvéoles/plugs, nombre de graines par plug) ; crée un plant par plug à l'état semé, consomme les graines et les Easyplug.
   - processus : `[Semis]`
   - entités : Plant (C), Lot de graines (E), Consommable de semis (E), Emplacement (E), Plateau de semis (L), Placement du plateau (C), Variété (L)
   - regles : Un plant est créé par plug, à l'état semé (suivi individuel) ; le plateau n'est pas consommé (libéré au repiquage) ; le placement initial du plateau est suggéré par l'application (éclairage de germination) et validé par l'utilisateur ; définir la date cible de germination.
2. **F-PL-02 — Enregistrer un semis direct**
   - description : Saisir un semis direct en zone de bac ou en seau (variété, lot, emplacement, nombre de graines approximatif) ; crée un groupe de plants à l'état semé.
   - processus : `[Semis]`
   - entités : Groupe de plants (C), Lot de graines (E), Emplacement (E), Variété (L)
   - regles : Le groupe de plants est créé à l'état semé (suivi par groupe, pas individuel) ; consommer les graines du lot (quantité approximative) ; définir la date cible de germination.
3. **F-PL-03 — Enregistrer la germination**
   - description : Enregistrer la levée (date de germination) d'un plant ou d'un groupe de plants ; mettre à jour l'état (semé → germé) ; calculer le taux de germination du lot.
   - processus : `[Germination]`
   - entités : Plant (E), Groupe de plants (E), Lot de graines (E)
   - regles : Le plant reste à l'état germé sur le plateau jusqu'à la présence de 4 feuilles ; pour un semis direct, le groupe passe à germé puis en croissance (immédiatement, pas de repiquage) ; taux de germination du lot : levées / semées (indicatif pour un semis direct).
4. **F-PL-04 — Scinder un plant (germination multiple)**
   - description : En cas de germination multiple dans un même plug, scinder le plant en plusieurs plants et repiquer les plants supplémentaires vers d'autres plugs.
   - processus : `[Germination]`
   - entités : Plant (C/E), Emplacement (E)
   - regles : Chaque plant scindé est rattaché à un plug/alvéole.
5. **F-PL-05 — Enregistrer un repiquage**
   - description : Transférer un plant du plateau vers l'emplacement cible (planifié si disponible, sinon un emplacement disponible) ; enregistrer le mouvement, libérer l'alvéole, occuper l'emplacement cible, mettre à jour l'état (germé → en croissance).
   - processus : `[Repiquage]`
   - entités : Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (E)
   - regles : L'emplacement cible est planifié (déterminé lors de la planification) ; s'il est indisponible, choisir un emplacement disponible ; lorsque tous les plants d'un plateau sont transférés, libérer le plateau (disponible pour réutilisation).
6. **F-PL-06 — Mettre à jour l'état d'un plant / groupe**
   - description : Mettre à jour l'état d'un plant ou d'un groupe de plants (transition manuelle, ex. en croissance → récoltable).
   - processus : `[Croissance]`
   - entités : Plant (E), Groupe de plants (E)
   - regles : Le passage à l'état récoltable est manuel (décision de l'utilisateur) ; l'historique des transitions datées est conservé.
7. **F-PL-07 — Sélectionner un plant pour la production de graines**
   - description : Sélectionner un plant (en croissance ou récoltable) pour la production de graines ; le plant passe à l'état en production de graines et prolonge l'occupation de son emplacement.
   - processus : `[Production de graines]`
   - entités : Plant (E)
   - regles : Modélisé par un flag sur le plant (production_graines).
8. **F-PL-08 — Enregistrer l'arrachage**
   - description : Retirer un plant (ou un groupe de plants) de son emplacement après la dernière récolte ; libérer l'emplacement, mettre à jour l'état (arraché).
   - processus : `[Arrachage]`
   - entités : Plant (E), Groupe de plants (E), Emplacement (E)
   - regles : L'arrachage clôt le cycle du plant (fin de vie).
9. **F-PL-09 — Enregistrer l'achat de plants (création des plants)**
   - description : Enregistrer l'achat de plants déjà développés (fournisseur, référence, variété, date, quantité) ; créer les plants à l'état en croissance, choisir l'emplacement de chaque plant, occuper les emplacements.
   - processus : `[Achat de plants]`
   - entités : Plant (C), Emplacement (E), Fournisseur (L)
   - regles : Un plant acheté démarre directement à l'état en croissance (sans passer par semé ni germé).
10. **F-PL-10 — Consulter les plants et groupes**
    - description : Consulter la liste des plants et groupes de plants (état, emplacement, historique).
    - processus : `[]`
    - entités : Plant (L), Groupe de plants (L), Emplacement (L)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 10 fonctions (toutes v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 5 avertissements « fichier manquant » + `OK — 24 fonctions verifiees dans 4 fichiers.` (exit 0)
