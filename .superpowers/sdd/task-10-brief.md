### Task 10: 08-achat.md

**Files:**
- Create: `design/2-fonction/08-achat.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-AC-01…03

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 8 — Achat` + « Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Achat` ; `statut`/`ia` omis si v1/non) :

```yaml
F-AC-01:
  nom: Créer un achat à réaliser
  description: Créer un achat à réaliser (type plant / graine, variété, quantité, unité, date cible, origine planification / manuel).
  domaine: Achat
  processus: [Achat (plants et graines) à réaliser]
  entites:
    - entite: Achat à réaliser
      roles: [création]
    - entite: Plan de semis
      roles: [lecture]
    - entite: Variété
      roles: [lecture]
  regles:
    - Origine planification → rattaché à un plan de semis.
```

**Attention YAML** : la règle F-AC-02 contient `: ` (« Si type = graine : créer un nouveau Lot de graines… ; si type = plant : déclencher F-PL-09… ») et doit être entourée de guillemets doubles. Le texte reste verbatim.

Fonctions (id — nom — description — processus — entités(rôles) — règles) :

1. **F-AC-01 — Créer un achat à réaliser**
   - description : Créer un achat à réaliser (type plant / graine, variété, quantité, unité, date cible, origine planification / manuel).
   - processus : `[Achat (plants et graines) à réaliser]`
   - entités : Achat à réaliser (C), Plan de semis (L), Variété (L)
   - regles : Origine planification → rattaché à un plan de semis.
2. **F-AC-02 — Enregistrer l'achat (statut → acheté)**
   - description : Enregistrer l'achat effectif (fournisseur, référence, date d'achat) ; statut → acheté ; si graine, créer un lot de graines ; si plant, créer les plants.
   - processus : `[Achat (plants et graines) à réaliser]`
   - entités : Achat à réaliser (E), Fournisseur (L), Lot de graines (C)
   - regles : Si type = graine : créer un nouveau Lot de graines (un lot par achat) ; si type = plant : déclencher F-PL-09 (création des plants).
3. **F-AC-03 — Consulter les achats à réaliser**
   - description : Consulter les achats à réaliser (statut à acheter / acheté).
   - processus : `[]`
   - entités : Achat à réaliser (L)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 3 fonctions (toutes v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: `OK — 52 fonctions verifiees dans 9 fichiers.` (exit 0, aucun avertissement)
