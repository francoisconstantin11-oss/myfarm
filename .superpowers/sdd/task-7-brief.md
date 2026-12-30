### Task 7: 05-taches.md

**Files:**
- Create: `design/2-fonction/05-taches.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-TA-01…09

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 5 — Tâches` + « Actions à réaliser sur les plants et sur le système, avec rappels. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Tâches` ; `statut`/`ia` omis si v1/non) :

```yaml
F-TA-01:
  nom: Gérer les types de tâches
  description: Créer, modifier, consulter et supprimer les types de tâches (liste contrôlée éditable).
  domaine: Tâches
  processus: []
  entites:
    - entite: Type de tâche
      roles: [création, lecture, écriture, suppression]
```

**Attention YAML** : toute description ou règle contenant `: ` (deux-points + espace) doit être entourée de guillemets doubles (ex. F-TA-02 « cible : plant / groupe / système », F-TA-08 « paramètre : NO3 / pH / température / KH / NO2 »). Le texte reste verbatim.

Fonctions (id — nom — description — processus — entités(rôles) — règles) :

1. **F-TA-01 — Gérer les types de tâches**
   - description : Créer, modifier, consulter et supprimer les types de tâches (liste contrôlée éditable).
   - processus : `[]`
   - entités : Type de tâche (C/L/E/S)
2. **F-TA-02 — Planifier une tâche**
   - description : Planifier une tâche (type, cible : plant / groupe / système, date prévue) ; les tâches récurrentes portent une fréquence libre.
   - processus : `[Maintenance du système]`
   - entités : Tâche (C), Type de tâche (L), Plant (L), Groupe de plants (L)
   - regles : La fréquence est libre par tâche (ex. régulièrement, toutes les 2 semaines, saisonnière).
3. **F-TA-03 — Réaliser / annuler une tâche**
   - description : Marquer une tâche comme faite (avec date de réalisation et observations) ou annulée.
   - processus : `[Maintenance du système]`
   - entités : Tâche (E)
4. **F-TA-04 — Consulter les rappels (du jour / en retard)**
   - description : Consulter la vue des rappels (tâches du jour / en retard), dérivée de l'échéance des tâches.
   - processus : `[]`
   - entités : Rappel (L), Tâche (L)
   - regles : In-app uniquement (pas de notification externe).
5. **F-TA-05 — Enregistrer une distribution d'alimentation**
   - description : Enregistrer une distribution de granulés d'alimentation (date, quantité chargée, quantité distribuée effective, valeur paramétrée en vigueur).
   - processus : `[Maintenance du système]`
   - entités : Distribution d'alimentation (C), Réglage (L)
6. **F-TA-06 — Enregistrer un réglage du distributeur**
   - description : Enregistrer un nouveau réglage du distributeur automatique (date, valeur paramétrée) ; historique des réglages.
   - processus : `[Maintenance du système]`
   - entités : Réglage (C)
7. **F-TA-07 — Enregistrer un apport de sels minéraux**
   - description : Enregistrer un apport de sels minéraux (K, Mg, Fe) au bassin (date, quantité réelle versée par sel).
   - processus : `[Maintenance du système]`
   - entités : Apport de sels minéraux (C)
   - regles : La liste des sels est fixe (K, Mg, Fe) ; les quantités sont ajustables à chaque apport ; fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars).
8. **F-TA-08 — Enregistrer une mesure d'eau**
   - description : Enregistrer une mesure d'un paramètre d'eau du bassin (date, paramètre : NO3 / pH / température / KH / NO2, valeur, type de test).
   - processus : `[Maintenance du système]`
   - entités : Mesure d'eau (C)
   - regles : Un enregistrement par paramètre ; les fréquences de mesure peuvent différer par paramètre.
9. **F-TA-09 — Consulter les mesures d'eau et l'alimentation**
   - description : Consulter les mesures d'eau, les distributions d'alimentation et les réglages du distributeur.
   - processus : `[]`
   - entités : Mesure d'eau (L), Distribution d'alimentation (L), Réglage (L)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 9 fonctions (toutes v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 3 avertissements « fichier manquant » + `OK — 38 fonctions verifiees dans 6 fichiers.` (exit 0)
