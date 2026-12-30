# Spec — Modèle de fonctions (`design/2-fonction`)

Date : 2026-11-20
Statut : validée (brainstorming, sections approuvées une à une)

## 1. Objectif

Créer dans `design/2-fonction/` la liste détaillée de **toutes les fonctions** de
l'application de gestion de culture en serre aquaponique, à la granularité
**opération utilisateur**. Chaque fonction implémente une (ou plusieurs) étape(s)
des processus métier et/ou gère des données connexes. Elle est formalisée en
**bloc YAML** dans un fichier Markdown **par domaine**, et reliée à son
**domaine**, ses **processus** et ses **entités manipulées** (avec rôles).

Un **script Python** (`design/tools/verify-fonctions.py`) vérifie le formalisme,
les références croisées et la couverture.

Sources de vérité métier :

- `design/0-contexte/` (terminologie, domaines, processus, calendrier d'entretien, référentiels de format)
- `design/1-entité/` (modèle d'entités)

## 2. Décisions validées

| # | Décision | Choix retenu |
|---|---|---|
| 1 | Granularité d'une fonction | **Opération utilisateur** (une fonction = une opération qui implémente une étape d'un processus ou gère une donnée) |
| 2 | Organisation des fichiers | **Un fichier par domaine** (8 fichiers) + `README.md` |
| 3 | Périmètre | **Tout, avec marquage** (fonctions v1 et hors v1, marquage `statut`) |
| 4 | Vues en lecture seule | **Inclues** (rappels, journal, occupation, calendrier, stocks) |
| 5 | Script de vérification | **Complet** : schéma YAML + références croisées + couverture |
| 6 | Schéma YAML | Clé = id `F-<préfixe>-<NN>` ; champs `nom`, `description`, `domaine`, `processus`, `entites` (entite + roles), `statut`, `ia`, `regles` |
| 7 | Approche de dérivation | **Hybride** : processus d'abord pour le cycle de vie, domaine/entités d'abord pour référentiels, stocks et vues |
| 8 | Parsing des référentiels | **Blocs YAML** ajoutés dans `03-processus.md` (`Processus:`) et `02-domaines.md` (`Domaines:`) |

## 3. Organisation des fichiers

Dans `design/2-fonction/` :

| Fichier | Domaine | Préfixe id |
|---|---|---|
| `README.md` | Index des 8 fichiers + conventions (schéma YAML, ids, rôles, statuts) | — |
| `01-cultures-semences.md` | Cultures & Semences | `F-CS` |
| `02-emplacements.md` | Emplacements | `F-EM` |
| `03-plants.md` | Plants | `F-PL` |
| `04-recoltes.md` | Récoltes | `F-RE` |
| `05-taches.md` | Tâches | `F-TA` |
| `06-planification.md` | Planification | `F-PA` |
| `07-tracabilite.md` | Traçabilité & Amélioration continue | `F-TR` |
| `08-achat.md` | Achat | `F-AC` |

La numérotation et le découpage en domaines sont alignés sur `1-entité` et
`0-contexte/02-domaines.md`.

## 4. Formalisme YAML

### 4.1 Schéma d'un bloc de fonction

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

Exemple concret :

```yaml
F-PL-01:
  nom: Enregistrer un semis en plateau
  description: Saisir un semis en plateau (variété, lot, plateau, alvéoles, nombre de graines par plug) ; crée un plant par plug à l'état semé, consomme les graines et les Easyplug.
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
  statut: v1
  ia: non
  regles:
    - Un plant est créé par plug, à l'état semé.
    - Le plateau n'est pas consommé : il sera libéré au repiquage.
    - Le placement initial du plateau est suggéré par l'application (éclairage de germination) et validé par l'utilisateur.
```

### 4.2 Conventions

- **Id** : `F-<préfixe>-<NN>` ; préfixe par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC) ; `NN` séquentiel **par fichier** (01, 02, …). L'id est la **clé de niveau 1** du bloc YAML (comme le nom d'entité dans `1-entité`).
- **Rôles** ∈ `création`, `lecture`, `écriture`, `suppression` (une fonction peut porter plusieurs rôles sur une même entité).
- **`domaine`** : nom exact d'un domaine (bloc `Domaines:` de `02-domaines.md`) ; doit être cohérent avec le fichier.
- **`processus`** : noms exacts des processus (bloc `Processus:` de `03-processus.md`) ; `[]` si aucun.
- **`entite`** : nom exact d'une entité/structure de `1-entité`.
- **`statut`** : `v1` (défaut) ou `hors_v1`.
- **`ia`** : `oui` si la fonction est assistée par IA, `non` sinon (défaut).

### 4.3 Structure d'un fichier de domaine

Obligatoire, dans cet ordre :

1. `# Domaine <N> — <Nom>` + 1 phrase de description
2. `## Fonctions` — un `### <id> — <nom>` + bloc YAML par fonction
3. `## Résumé` — table `| Id | Fonction | Processus | Entités (rôles) | Statut |`

## 5. Inventaire des fonctions

Légende des rôles : `C` = création, `L` = lecture, `E` = écriture, `S` = suppression.

### 01 — Domaine Cultures & Semences (F-CS) — 10 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-CS-01 | Gérer le référentiel des cultures | — | Culture (C/L/E/S) | v1 |
| F-CS-02 | Gérer les emplacements adaptés par culture | — | Emplacement adapté (C/L/E/S), Culture (L) | v1 |
| F-CS-03 | Gérer le référentiel des variétés | — | Variété (C/L/E/S), Culture (L) | v1 |
| F-CS-04 | Gérer les associations symbiotiques | — | Association symbiotique (C/L/E/S), Culture (L) | v1 |
| F-CS-05 | Gérer le référentiel des fournisseurs | — | Fournisseur (C/L/E/S) | v1 |
| F-CS-06 | Importer des données de référence (IA) | — | Culture (C/E), Variété (C/E), Association symbiotique (C/E), Emplacement adapté (C/E) | v1 |
| F-CS-07 | Gérer les lots de graines | Achat (plants et graines) à réaliser, Production de graines | Lot de graines (C/L/E/S), Variété (L), Fournisseur (L) | v1 |
| F-CS-08 | Créer un lot de graines à partir de la production interne | Production de graines | Lot de graines (C), Plant (L) | v1 |
| F-CS-09 | Gérer les consommables de semis | — | Consommable de semis (C/L/E/S) | v1 |
| F-CS-10 | Consulter les stocks (graines, consommables) | — | Lot de graines (L), Consommable de semis (L) | v1 |

### 02 — Domaine Emplacements (F-EM) — 4 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-EM-01 | Gérer la structure physique (bacs, tours, plateaux) | — | Bac (C/L/E/S), Tour (C/L/E/S), Plateau de semis (C/L/E/S) | v1 |
| F-EM-02 | Gérer les emplacements (godets, seaux, alvéoles, zones) | — | Emplacement (C/L/E/S), Bac (L), Tour (L), Plateau de semis (L) | v1 |
| F-EM-03 | Gérer le placement des plateaux | Semis, Germination | Placement du plateau (C/E), Plateau de semis (L), Variété (L) | v1 |
| F-EM-04 | Consulter l'occupation des emplacements | — | Emplacement (L), Plant (L), Groupe de plants (L), Placement du plateau (L) | v1 |

### 03 — Domaine Plants (F-PL) — 11 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-PL-01 | Enregistrer un semis en plateau | Semis | Plant (C), Lot de graines (E), Consommable de semis (E), Emplacement (E), Plateau de semis (L), Placement du plateau (C), Variété (L) | v1 |
| F-PL-02 | Enregistrer un semis direct | Semis | Groupe de plants (C), Lot de graines (E), Emplacement (E), Variété (L) | v1 |
| F-PL-03 | Enregistrer la germination | Germination | Plant (E), Groupe de plants (E), Lot de graines (E) | v1 |
| F-PL-04 | Scinder un plant (germination multiple) | Germination | Plant (C/E), Emplacement (E) | v1 |
| F-PL-05 | Enregistrer un repiquage | Repiquage | Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (E) | v1 |
| F-PL-06 | Mettre à jour l'état d'un plant / groupe | Croissance | Plant (E), Groupe de plants (E) | v1 |
| F-PL-07 | Sélectionner un plant pour la production de graines | Production de graines | Plant (E) | v1 |
| F-PL-08 | Enregistrer l'arrachage | Arrachage | Plant (E), Groupe de plants (E), Emplacement (E) | v1 |
| F-PL-09 | Enregistrer l'achat de plants (création des plants) | Achat de plants | Plant (C), Emplacement (E), Fournisseur (L) | v1 |
| F-PL-10 | Consulter les plants et groupes | — | Plant (L), Groupe de plants (L), Emplacement (L), Mouvement (L) | v1 |
| F-PL-11 | Déplacer un plant d'un plateau à un autre | Semis | Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (L/E) | v1 |

### 04 — Domaine Récoltes (F-RE) — 5 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-RE-01 | Enregistrer une récolte | Récolte | Récolte (C), Plant (L), Groupe de plants (L) | v1 |
| F-RE-02 | Enregistrer un gaspillage | Post-récolte | Gaspillage (C), Motif de gaspillage (L), Variété (L), Plant (L) | v1 |
| F-RE-03 | Gérer les motifs de gaspillage | — | Motif de gaspillage (C/L/E/S) | v1 |
| F-RE-04 | Consulter les récoltes et gaspillages | — | Récolte (L), Gaspillage (L) | v1 |
| F-RE-05 | Calculer les rendements par variété | Post-récolte | Rendement (C/L), Récolte (L), Variété (L) | hors v1 |

### 05 — Domaine Tâches (F-TA) — 10 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-TA-01 | Gérer les types de tâches | — | Type de tâche (C/L/E/S) | v1 |
| F-TA-02 | Planifier une tâche | Maintenance du système | Tâche (C), Type de tâche (L), Plant (L), Groupe de plants (L) | v1 |
| F-TA-03 | Réaliser / annuler une tâche | Maintenance du système | Tâche (E) | v1 |
| F-TA-04 | Consulter les rappels (du jour / en retard) | Maintenance du système | Rappel (L), Tâche (L) | v1 |
| F-TA-05 | Enregistrer une distribution d'alimentation | Maintenance du système | Distribution d'alimentation (C), Réglage (L) | v1 |
| F-TA-06 | Enregistrer un réglage du distributeur | Maintenance du système | Réglage (C) | v1 |
| F-TA-07 | Enregistrer un apport de sels minéraux | Maintenance du système | Apport de sels minéraux (C) | v1 |
| F-TA-08 | Enregistrer une mesure d'eau | Maintenance du système | Mesure d'eau (C) | v1 |
| F-TA-09 | Consulter les mesures d'eau et l'alimentation | — | Mesure d'eau (L), Distribution d'alimentation (L), Réglage (L), Apport de sels minéraux (L) | v1 |
| F-TA-10 | Gérer les valeurs cibles des paramètres d'eau | Maintenance du système | Valeur cible de paramètre d'eau (C/L/E/S), Mesure d'eau (L) | v1 |

### 06 — Domaine Planification (F-PA) — 11 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-PA-01 | Planifier un semis | Planification | Plan de semis (C/E), Variété (L), Plateau de semis (L), Emplacement (L) | v1 |
| F-PA-02 | Saisir les instructions d'occupation | Planification | Plan d'occupation (C/E), Instruction d'occupation (C), Variété (L), Emplacement (L) | v1 |
| F-PA-03 | Calculer le plan d'occupation (IA) | Planification | Plan d'occupation (E), Affectation (C), Emplacement (L), Variété (L), Association symbiotique (L), Emplacement adapté (L) | v1 |
| F-PA-04 | Valider / rejeter le plan d'occupation | Planification | Plan d'occupation (E) | v1 |
| F-PA-05 | Consulter le calendrier de semis | — | Plan de semis (L) | v1 |
| F-PA-06 | Consulter la succession des cultures | — | Succession de cultures (L), Emplacement (L) | v1 |
| F-PA-07 | Mettre à jour le statut d'un plan de semis | Planification, Semis | Plan de semis (E) | v1 |
| F-PA-08 | Ajuster le plan d'occupation | Planification | Plan d'occupation (E), Affectation (C/E/S), Emplacement (L), Variété (L) | v1 |
| F-PA-09 | Consulter le plan d'occupation | — | Plan d'occupation (L), Affectation (L), Emplacement (L), Variété (L) | v1 |
| F-PA-10 | Prolonger l'occupation (production de graines) | Planification, Production de graines | Plan d'occupation (E), Affectation (E), Emplacement (L) | v1 |
| F-PA-11 | Suivre les écarts planifié/réel | — | Plan de semis (L), Plan d'occupation (L), Plant (L), Récolte (L) | v1 |

### 07 — Domaine Traçabilité & Amélioration continue (F-TR) — 4 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-TR-01 | Consulter le journal des opérations | — | Journal des opérations (L) | v1 |
| F-TR-02 | Ajouter une note libre datée | — | Journal des opérations (C) | v1 |
| F-TR-03 | Gérer les campagnes | — | Campagne (C/L/E/S) | v1 |
| F-TR-04 | Calculer les indicateurs de campagne | — | Indicateur (C/L), Campagne (L) | hors v1 |

### 08 — Domaine Achat (F-AC) — 3 fonctions

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-AC-01 | Créer un achat à réaliser | Achat (plants et graines) à réaliser | Achat à réaliser (C), Plan de semis (L), Variété (L) | v1 |
| F-AC-02 | Enregistrer l'achat (statut → acheté) | Achat (plants et graines) à réaliser | Achat à réaliser (E), Fournisseur (L), Lot de graines (C) | v1 |
| F-AC-03 | Consulter les achats à réaliser | — | Achat à réaliser (L) | v1 |

> **F-AC-02** : si `type = graine` → crée un `Lot de graines` ; si `type = plant` →
> déclenche **F-PL-09** (création des plants).

> **Fonctions assistées par IA** (`ia: oui`) : F-CS-06, F-PA-03.

> **Journal des opérations** : chaque fonction opérationnelle (F-PL-01…09, F-PL-11, F-RE-01/02, F-AC-01/02, F-TA-03/05/06/07/08, F-CS-08) déclare `Journal des opérations` en rôle `écriture` (journalisation automatique des opérations).

**Total : 58 fonctions** (56 v1 + 2 hors v1 : F-RE-05, F-TR-04).

## 6. Script de vérification

`design/tools/verify-fonctions.py` (même style que `verify-entites.py`), lancé par
`python design/tools/verify-fonctions.py`, exit 0 = conforme.

**Sources de vérité parsées :**

- **Entités** : clés de niveau 1 des blocs YAML de `design/1-entité/`.
- **Processus** : bloc `Processus:` de `design/0-contexte/03-processus.md` (12, `id` P1–P12 + `nom`).
- **Domaines** : bloc `Domaines:` de `design/0-contexte/02-domaines.md` (8, `id` D1–D8 + `nom`).

**Vérifications :**

1. **Schéma YAML** (par bloc) : une fonction par bloc, clé = id ; champs obligatoires `nom`, `description`, `domaine`, `processus`, `entites` ; `statut` ∈ {v1, hors_v1} ; `ia` ∈ {oui, non} ; `regles` = liste ; `entites` = liste de `{entite, roles}` avec `roles` ⊆ {création, lecture, écriture, suppression} ; id au format `F-<PRÉFIXE>-<NN>`.
2. **Références croisées** : `domaine` ∈ domaines **et** cohérent avec le fichier ; `processus` ⊆ processus ; chaque `entite` ∈ entités de `1-entité` ; **unicité globale des ids** ; préfixe d'id cohérent avec le domaine du fichier.
3. **Couverture** : chaque **processus** (12) est couvert par ≥ 1 fonction ; chaque entité de statut `physique` (défaut, c'est-à-dire ni `derive`, ni `hors_v1`, ni `structure`) de `1-entité` est manipulée (≥ 1 rôle) par ≥ 1 fonction.

Option `--no-xref` pour sauter les vérifications croisées et la couverture (comme `verify-entites.py`).

## 7. Hors périmètre

- Implémentation technique (API, base de données, UI) — le modèle de fonctions est **conceptuel**.
- Les fonctions **hors v1** (F-RE-05, F-TR-04) sont documentées avec `statut: hors_v1` mais ne sont pas implémentées en v1.
- La définition détaillée des `regles` de chaque fonction sera complétée à l'implémentation, à partir des processus de `03-processus.md` et des responsabilités de `02-domaines.md`.
