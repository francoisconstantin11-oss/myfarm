# Modèle de fonctions — Serre aquaponique

Documentation des fonctions de l'application, par domaine : 8 fichiers de domaine (`01` à `08`) + ce fichier de conventions.

## Index

| Fichier | Domaine | Préfixe id | Fonctions |
|---|---|---|---|
| `01-cultures-semences.md` | Cultures & Semences | `F-CS` | 10 |
| `02-emplacements.md` | Emplacements | `F-EM` | 4 |
| `03-plants.md` | Plants | `F-PL` | 11 |
| `04-recoltes.md` | Récoltes | `F-RE` | 5 |
| `05-taches.md` | Tâches | `F-TA` | 10 |
| `06-planification.md` | Planification | `F-PA` | 11 |
| `07-tracabilite.md` | Traçabilité & Amélioration continue | `F-TR` | 4 |
| `08-achat.md` | Achat | `F-AC` | 3 |

## Conventions

### Schéma d'un bloc YAML

Obligatoire : une fonction par bloc, clé de niveau 1 = id.

```text
F-<PRÉFIXE>-<NN>:
  nom: <nom lisible>
  description: <1-2 phrases métier>
  domaine: <nom du domaine>
  processus: [<processus>, ...]     # noms des processus ; [] si aucun
  entites:
    - entite: <Entité>
      roles: [<rôle>, ...]
  statut: v1 | hors_v1             # optionnel, défaut v1
  ia: oui | non                    # optionnel, défaut non
  regles: [<règle de gestion>, ...] # optionnel
```

### Vocabulaire des rôles

`création`, `lecture`, `écriture`, `suppression`.

### Ids

`F-<préfixe>-<NN>` ; préfixe par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC) ; `NN` séquentiel par fichier (01, 02, …).

### Champ `statut`

Optionnel ; valeurs : `v1` (défaut) | `hors_v1`.

### Champ `ia`

Optionnel ; valeurs : `oui` | `non` (défaut).

### Structure d'un fichier de domaine

Obligatoire, dans cet ordre :

1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
2. `## Fonctions` — un `### <id> — <nom>` + bloc YAML par fonction
3. `## Résumé` — table `| Id | Fonction | Processus | Entités (rôles) | Statut |`

## Scripts

Scripts Python situés dans `design/tools/` :

| Script | Rôle |
|---|---|
| `design/tools/verify-fonctions.py` | Vérifie le formalisme des 9 fichiers (schéma YAML, ids, rôles, `statut`, `ia`) et les références croisées (domaines, processus, entités) ainsi que la couverture. Lancer : `python design/tools/verify-fonctions.py` (dossier par défaut `design/2-fonction`) ; `--no-xref` saute les vérifications croisées et la couverture (vérification incrémentale) ; `--refs` affiche les données de référence parsées (entités, processus, domaines) et quitte. Exit 0 = conforme ; exit 1 = erreurs listées. |
