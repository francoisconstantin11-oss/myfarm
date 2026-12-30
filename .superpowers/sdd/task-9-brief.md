### Task 9: 07-tracabilite.md

**Files:**
- Create: `design/2-fonction/07-tracabilite.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-TR-01…04

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 7 — Traçabilité & Amélioration continue` + « Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Traçabilité & Amélioration continue` ; `statut`/`ia` omis si v1/non) :

```yaml
F-TR-01:
  nom: Consulter le journal des opérations
  description: Consulter le journal des opérations (chronologie des opérations et des notes libres datées).
  domaine: Traçabilité & Amélioration continue
  processus: []
  entites:
    - entite: Journal des opérations
      roles: [lecture]
```

**Attention** : F-TR-04 a `statut: hors_v1` (2e fonction hors v1, après F-RE-05). Aucune description/règle de ce fichier ne contient `: ` (pas de guillemets requis), mais si tu en ajoutes, quotées en double.

Fonctions (id — nom — description — processus — entités(rôles) — statut — règles) :

1. **F-TR-01 — Consulter le journal des opérations**
   - description : Consulter le journal des opérations (chronologie des opérations et des notes libres datées).
   - processus : `[]`
   - entités : Journal des opérations (L)
2. **F-TR-02 — Ajouter une note libre datée**
   - description : Ajouter une note / observation libre datée au journal des opérations (ex. « plants jaunissants dans la tour T3 »).
   - processus : `[]`
   - entités : Journal des opérations (C)
3. **F-TR-03 — Gérer les campagnes**
   - description : Créer, modifier, consulter et supprimer les campagnes (bornes de dates libres, défaut année civile).
   - processus : `[]`
   - entités : Campagne (C/L/E/S)
   - regles : Chaque opération est rattachée à la campagne dont l'intervalle contient sa date.
4. **F-TR-04 — Calculer les indicateurs de campagne**
   - description : Calculer les indicateurs agrégés sur une campagne (rendement par variété, taux de gaspillage, taux de germination, taux d'occupation).
   - processus : `[]`
   - entités : Indicateur (C/L), Campagne (L)
   - statut : hors_v1

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 4 fonctions (3 v1 + F-TR-04 hors v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 1 avertissement « fichier manquant » (08-achat.md) + `OK — 49 fonctions verifiees dans 8 fichiers.` (exit 0)
