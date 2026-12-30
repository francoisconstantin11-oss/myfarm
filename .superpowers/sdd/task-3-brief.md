### Task 3: 01-cultures-semences.md

**Files:**
- Create: `design/2-fonction/01-cultures-semences.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-CS-01…10 (référencées par la couverture)

- [ ] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 1 — Cultures & Semences` + « Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux). »

**Format YAML attendu** (une fonction par bloc, clé de niveau 1 = id ; rôles : C=création, L=lecture, E=écriture, S=suppression ; `domaine` = `Cultures & Semences` ; `statut`/`ia` omis si v1/non) :

```yaml
F-CS-01:
  nom: Gérer le référentiel des cultures
  description: Créer, modifier, consulter et supprimer les cultures (type de plante) et leur unité de récolte.
  domaine: Cultures & Semences
  processus: []
  entites:
    - entite: Culture
      roles: [création, lecture, écriture, suppression]
  regles:
    - L'unité de récolte (g / kg / pièce) est portée par la culture et est éditable.
```

Fonctions (id — nom — description — processus — entités(rôles) — ia — règles) :

1. **F-CS-01 — Gérer le référentiel des cultures**
   - description : Créer, modifier, consulter et supprimer les cultures (type de plante) et leur unité de récolte.
   - processus : `[]`
   - entités : Culture (C/L/E/S)
   - regles : L'unité de récolte (g / kg / pièce) est portée par la culture et est éditable.
2. **F-CS-02 — Gérer les emplacements adaptés par culture**
   - description : Définir, pour chaque culture, les types d'emplacement adaptés (godet, seau, zone de bac) avec un ordre de préférence.
   - processus : `[]`
   - entités : Emplacement adapté (C/L/E/S), Culture (L)
   - regles : La compatibilité culture ↔ type d'emplacement est définie par culture (toutes les variétés partagent les mêmes supports) ; pas d'alvéole (support de semis, pas de croissance).
3. **F-CS-03 — Gérer le référentiel des variétés**
   - description : Créer, modifier, consulter et supprimer les variétés et leurs caractéristiques agronomiques (périodes de semis/récolte, température et éclairage de germination, durée de germination).
   - processus : `[]`
   - entités : Variété (C/L/E/S), Culture (L)
   - regles : Les périodes de semis et de récolte sont des plages de mois, multiples, retour sur l'année possible.
4. **F-CS-04 — Gérer les associations symbiotiques**
   - description : Créer, modifier, consulter et supprimer les associations symbiotiques entre cultures (l'une repousse les nuisibles de l'autre).
   - processus : `[]`
   - entités : Association symbiotique (C/L/E/S), Culture (L)
   - regles : Une espèce peut apparaître dans plusieurs associations.
5. **F-CS-05 — Gérer le référentiel des fournisseurs**
   - description : Créer, modifier, consulter et supprimer les fournisseurs (graines, plants).
   - processus : `[]`
   - entités : Fournisseur (C/L/E/S)
6. **F-CS-06 — Importer des données de référence (IA)**
   - description : Coller une URL ou le texte d'une fiche fournisseur ; l'IA extrait les champs structurés (culture, variété, caractéristiques, associations, emplacements adaptés) ; l'utilisateur valide/corrige avant enregistrement.
   - processus : `[]`
   - entités : Culture (C/E), Variété (C/E), Association symbiotique (C/E), Emplacement adapté (C/E)
   - ia : oui
   - regles : L'utilisateur valide/corrige les champs extraits avant enregistrement.
7. **F-CS-07 — Gérer les lots de graines**
   - description : Créer, modifier, consulter et supprimer les lots de graines (variété, type de semence, origine, quantité initiale, unité) ; le stock restant et le taux de germination sont dérivés des semis.
   - processus : `[Achat (plants et graines) à réaliser, Production de graines]`
   - entités : Lot de graines (C/L/E/S), Variété (L), Fournisseur (L)
   - regles : Un lot d'origine achat est créé à partir d'un Achat à réaliser (chaque achat crée un nouveau lot) ; le stock restant et le taux de germination sont dérivés des événements de semis.
8. **F-CS-08 — Créer un lot de graines à partir de la production interne**
   - description : Créer un lot de graines à partir des graines récoltées sur un plant de production de graines (variété, quantité, date de récolte des graines).
   - processus : `[Production de graines]`
   - entités : Lot de graines (C), Plant (L)
   - regles : L'origine du lot est « production interne », rattachée au plant de production et à la date de récolte des graines.
9. **F-CS-09 — Gérer les consommables de semis**
   - description : Gérer le stock des consommables de semis (Easyplug, plateaux) avec seuil d'alerte ; le réapprovisionnement est signalé par un flag lorsque le stock passe sous le seuil.
   - processus : `[]`
   - entités : Consommable de semis (C/L/E/S)
   - regles : L'Easyplug est consommé au semis (compteur de stock) ; le plateau est réutilisable (libéré au repiquage) ; pour le type plateau, le stock est dérivé du nombre de plateaux disponibles.
10. **F-CS-10 — Consulter les stocks (graines, consommables)**
    - description : Consulter le stock des lots de graines (stock restant, taux de germination) et des consommables de semis (stock, seuil, réapprovisionnement).
    - processus : `[]`
    - entités : Lot de graines (L), Consommable de semis (L)

Section `## Résumé` : table `| Id | Fonction | Processus | Entités (rôles) | Statut |` des 10 fonctions (toutes v1 ; F-CS-06 ia: oui).

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 7 avertissements « fichier manquant » + `OK — 10 fonctions verifiees dans 2 fichiers.` (exit 0)
