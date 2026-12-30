## Global Constraints

- **Spec (source de vérité du modèle)** : `design/specs/2026-11-20-modele-fonctions-design.md`.
- **Contexte métier** : `design/0-contexte/` (surtout `03-processus.md`, `02-domaines.md`, `01-terminologie.md`).
- **Modèle d'entités** : `design/1-entité/` (les noms d'entités manipulés par les fonctions doivent y exister).
- **Tout en français** (fonctions, descriptions, règles).
- **Script de vérification** : `design/tools/verify-fonctions.py` (créé en task 1, testé).
  - Lancer : `python design/tools/verify-fonctions.py` (dossier par défaut : `design/2-fonction`).
  - `--no-xref` : saute les vérifications croisées ET la couverture — à utiliser pour la vérification incrémentale tâche par tâche.
  - `--refs` : affiche les données de référence parsées (entités, processus, domaines) et quitte.
  - Sans flag : vérification complète (schéma + xref + couverture) — à utiliser en task 11.
  - Exit 0 = OK ; exit 1 = erreurs listées.
  - L'affichage des accents peut être altéré dans la console Windows : seul le code de sortie et le comptage font foi.
- **Schéma d'un bloc YAML de fonction** (obligatoire, une fonction par bloc, clé de niveau 1 = id) :

```yaml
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

- **Vocabulaire des rôles** : `création`, `lecture`, `écriture`, `suppression`.
- **Ids** : `F-<préfixe>-<NN>` ; préfixe par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC) ; `NN` séquentiel par fichier (01, 02, …).
- **`domaine`** : nom exact d'un domaine (bloc `Domaines:` de `02-domaines.md`) ; cohérent avec le fichier.
- **`processus`** : noms exacts des processus (bloc `Processus:` de `03-processus.md`) ; `[]` si aucun.
- **`entite`** : nom exact d'une entité/structure de `1-entité`.
- **Structure d'un fichier de domaine** (obligatoire, dans cet ordre) :
  1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
  2. `## Fonctions` — un `### <id> — <nom>` + bloc YAML par fonction
  3. `## Résumé` — table `| Id | Fonction | Processus | Entités (rôles) | Statut |`
- **Pas de dépôt git** → pas de commits.
- **Pas de placeholder** : chaque fonction a une description non vide, au moins une entité, et ses rôles.
