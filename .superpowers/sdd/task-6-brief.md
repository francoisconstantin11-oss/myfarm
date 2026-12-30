### Task 6: 04-recoltes.md

**Files:**
- Create: `design/2-fonction/04-recoltes.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-RE-01…05

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 4 — Récoltes` + « Prélèvements sur les plants et suivi post-récolte. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Récoltes` ; `statut`/`ia` omis si v1/non) :

```yaml
F-RE-01:
  nom: Enregistrer une récolte
  description: Enregistrer une récolte sur un plant ou un groupe de plants (date, quantité dans l'unité de récolte de la culture, type unique / successive).
  domaine: Récoltes
  processus: [Récolte]
  entites:
    - entite: Récolte
      roles: [création]
    - entite: Plant
      roles: [lecture]
    - entite: Groupe de plants
      roles: [lecture]
  regles:
    - "Récolte successive : le plant reste en place et reste récoltable ; récolte finale : procéder à l'arrachage."
```

**Attention** : F-RE-05 a `statut: hors_v1` (c'est la 1re fonction hors v1). Toute description/règle contenant `: ` doit être entourée de guillemets doubles.

Fonctions (id — nom — description — processus — entités(rôles) — statut — règles) :

1. **F-RE-01 — Enregistrer une récolte**
   - description : Enregistrer une récolte sur un plant ou un groupe de plants (date, quantité dans l'unité de récolte de la culture, type unique / successive).
   - processus : `[Récolte]`
   - entités : Récolte (C), Plant (L), Groupe de plants (L)
   - regles : Récolte successive : le plant reste en place et reste récoltable ; récolte finale : procéder à l'arrachage.
2. **F-RE-02 — Enregistrer un gaspillage**
   - description : Enregistrer une quantité perdue/jetée (date, variété, quantité, motif, plant le cas échéant).
   - processus : `[Post-récolte]`
   - entités : Gaspillage (C), Motif de gaspillage (L), Variété (L), Plant (L)
3. **F-RE-03 — Gérer les motifs de gaspillage**
   - description : Créer, modifier, consulter et supprimer les motifs de gaspillage (liste contrôlée éditable).
   - processus : `[]`
   - entités : Motif de gaspillage (C/L/E/S)
4. **F-RE-04 — Consulter les récoltes et gaspillages**
   - description : Consulter les récoltes et les gaspillages enregistrés.
   - processus : `[]`
   - entités : Récolte (L), Gaspillage (L)
5. **F-RE-05 — Calculer les rendements par variété**
   - description : Calculer les rendements par variété (agrégat des quantités récoltées).
   - processus : `[Post-récolte]`
   - entités : Rendement (C/L), Récolte (L), Variété (L)
   - statut : hors_v1

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 5 fonctions (4 v1 + F-RE-05 hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 4 avertissements « fichier manquant » + `OK — 29 fonctions verifiees dans 5 fichiers.` (exit 0)
