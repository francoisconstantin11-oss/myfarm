### Task 4: 02-emplacements.md

**Files:**
- Create: `design/2-fonction/02-emplacements.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-EM-01…04

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 2 — Emplacements` + « Structure physique de la serre et occupation des emplacements. »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Emplacements` ; `statut`/`ia` omis si v1/non) :

```yaml
F-EM-01:
  nom: Gérer la structure physique (bacs, tours, plateaux)
  description: Créer, modifier, consulter et supprimer les bacs (B1…B3), les tours (T1…T12) et les plateaux de semis (P1…P8, extensibles, numéro persistant).
  domaine: Emplacements
  processus: []
  entites:
    - entite: Bac
      roles: [création, lecture, écriture, suppression]
    - entite: Tour
      roles: [création, lecture, écriture, suppression]
    - entite: Plateau de semis
      roles: [création, lecture, écriture, suppression]
  regles:
    - Le numéro du plateau est persistant en cas de remplacement (le nouveau plateau reprend le même numéro).
```

Fonctions (id — nom — description — processus — entités(rôles) — règles) :

1. **F-EM-01 — Gérer la structure physique (bacs, tours, plateaux)**
   - description : Créer, modifier, consulter et supprimer les bacs (B1…B3), les tours (T1…T12) et les plateaux de semis (P1…P8, extensibles, numéro persistant).
   - processus : `[]`
   - entités : Bac (C/L/E/S), Tour (C/L/E/S), Plateau de semis (C/L/E/S)
   - regles : Le numéro du plateau est persistant en cas de remplacement (le nouveau plateau reprend le même numéro).
2. **F-EM-02 — Gérer les emplacements (godets, seaux, alvéoles, zones)**
   - description : Gérer les emplacements (godet, seau, alvéole, zone de bac) ; découpage dynamique des bacs en zones (nom + ordre).
   - processus : `[]`
   - entités : Emplacement (C/L/E/S), Bac (L), Tour (L), Plateau de semis (L)
   - regles : Capacité maximale : godet = 1, autres illimitées ; la zone de bac est définie par un nom et un ordre (pas de géométrie).
3. **F-EM-03 — Gérer le placement des plateaux**
   - description : Enregistrer le placement d'un plateau de semis (lieu : serre / maison, exposition : noir / lumière) ; suggéré par l'application (éclairage de germination de la variété + stade de pousse), validé par l'utilisateur.
   - processus : `[Semis, Germination]`
   - entités : Placement du plateau (C/E), Plateau de semis (L), Variété (L)
   - regles : Un plateau a un historique de placements ; le plus récent est le placement courant.
4. **F-EM-04 — Consulter l'occupation des emplacements**
   - description : Consulter l'occupation de chaque emplacement (plants et groupes de plants présents).
   - processus : `[]`
   - entités : Emplacement (L), Plant (L), Groupe de plants (L)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 4 fonctions (toutes v1).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 6 avertissements « fichier manquant » + `OK — 14 fonctions verifiees dans 3 fichiers.` (exit 0)
