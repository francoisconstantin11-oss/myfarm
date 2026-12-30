# Spec — Modèle d'entités (`design/1-entité`)

Date : 2026-11-20
Statut : validée (brainstorming, sections approuvées une à une)

## 1. Objectif

Créer dans `design/1-entité/` la documentation des entités du modèle métier de
l'application de gestion de culture en serre aquaponique, **par domaine**, en
détaillant pour chaque entité : les **champs**, les **types**, l'**aspect
obligatoire**, les **relations** et les **listes contrôlées**.

Source de vérité métier : `design/0-contexte/` (terminologie, domaines,
processus, calendrier d'entretien, référentiels de format).

## 2. Décisions validées

| # | Décision | Choix retenu |
|---|---|---|
| 1 | Organisation des fichiers | **Un fichier par domaine** (8 fichiers) + `README.md` |
| 2 | Niveau des types | **Types conceptuels**, indépendants de la techno |
| 3 | Périmètre des entités | **Tout, avec marquage** (dérivé / hors v1 / structure) |
| 4 | Entités implicites (absentes de 02-domaines.md) | **Ajout des 3** : Mesure d'eau → domaine Tâches ; Association symbiotique et Emplacement adapté → domaine Cultures & Semences |
| 5 | Relations | **Section par entité + résumé** de fin de fichier |
| 6 | Nommage | **Tout en français** (entités et champs) |
| 7 | Format par entité | **Bloc YAML structuré** |

## 3. Organisation des fichiers

Dans `design/1-entité/` :

| Fichier | Domaine |
|---|---|
| `README.md` | Index des 8 fichiers + conventions (vocabulaire des types, marquages, notation des relations, structures partagées) |
| `01-cultures-semences.md` | Domaine Cultures & Semences |
| `02-emplacements.md` | Domaine Emplacements |
| `03-plants.md` | Domaine Plants |
| `04-recoltes.md` | Domaine Récoltes |
| `05-taches.md` | Domaine Tâches |
| `06-planification.md` | Domaine Planification |
| `07-tracabilite.md` | Domaine Traçabilité & Amélioration continue |
| `08-achat.md` | Domaine Achat |

La numérotation et le découpage en domaines sont alignés sur
`0-contexte/02-domaines.md`.

## 4. Formalisme YAML

### 4.1 Schéma d'un bloc d'entité

```yaml
NomDeLEntite:
  statut: physique | derive | hors_v1 | structure   # optionnel, défaut physique
  description: <texte métier, 1-2 phrases>
  champs:
    - nom: <nom du champ>
      type: <type conceptuel>
      obligatoire: oui | non | "oui (si <condition>)"
      valeurs: [...]        # optionnel, pour les listes contrôlées
      description: <texte>
  relations:
    - "<cardinalité> — <Entité cible> (via <champ>)"
```

Exemple concret :

```yaml
Culture:
  description: Type de plante cultivée (ex. laitue, basilic, tomate).
  champs:
    - nom: nom
      type: texte
      obligatoire: oui
      description: Nom de la culture (ex. « Laitue »).
    - nom: unite_recolte
      type: liste (Unité de récolte)
      obligatoire: oui
      description: Unité de récolte (g / kg / pièce), éditable.
  relations:
    - "1:N — Variété (via variete.culture)"
    - "1:N — Emplacement adapté (via emplacement_adapte.culture)"
```

### 4.2 Vocabulaire des types (conceptuels)

| Type | Usage |
|---|---|
| `texte` | valeur courte |
| `texte libre` | valeur longue (observations, instructions) |
| `entier` | nombre entier |
| `decimal` | nombre décimal (quantités, températures, mesures) |
| `date` | jour (AAAA-MM-JJ) |
| `datetime` | jour + heure |
| `booléen` | oui / non |
| `liste (Nom)` | valeur appartenant à une liste contrôlée (documentée dans le fichier du domaine) |
| `référence (Entité)` | lien vers une autre entité |
| `structure (Nom)` | sous-structure imbriquée (documentée dans le même fichier) |
| `liste de structures (Nom)` | liste de sous-structures imbriquées (ex. périodes multiples) |

### 4.3 Marquages (clé `statut`)

| Valeur | Signification |
|---|---|
| `physique` (défaut, omis) | entité stockée |
| `derive` | vue / valeur dérivée, pas de table dédiée |
| `hors_v1` | hors périmètre de la v1 |
| `structure` | sous-entité non autonome, imbriquée dans une entité parente |

### 4.4 Notation des relations

`"<cardinalité> — <Entité cible> (via <champ>)"` où la cardinalité est
`1:1`, `1:N`, `N:1` ou `N:M`.

### 4.5 Listes contrôlées

Chaque fichier de domaine comporte une section `## Listes contrôlées` qui
documente, pour chaque liste : le nom, les valeurs possibles, et les règles
éventuelles (ex. règles de transition d'état).

### 4.6 Résumé de fin de fichier

Chaque fichier de domaine se termine par une table Markdown :
`| Entité | Nature | Relations principales |` (Nature ∈ physique / dérivé / hors v1 / structure).

## 5. Inventaire des entités

### 01 — Domaine Cultures & Semences

- **Culture** — nom, unité de récolte (liste : g/kg/pièce, éditable)
- **Variété** — nom, culture (réf.), période de semis (liste de plages de mois), période de récolte (liste de plages de mois), température de germination min/max (°C), éclairage de germination (booléen), durée de germination min/max (jours)
- **Lot de graines** — variété (réf.), type de semence (liste : fertile | hybride F1), origine (liste : achat | production interne), fournisseur (réf., si achat), référence fournisseur, date d'achat, plant de production (réf., si production interne), date de récolte des graines, quantité initiale, unité (liste : graines | grammes), stock restant *(dérivé)*, taux de germination *(dérivé)*
- **Consommable de semis** — type (liste : easyplug | plateau), stock, seuil d'alerte, réapprovisionnement *(dérivé : flag si stock < seuil)* ; note : pour le type *plateau*, le stock est dérivé du nombre de plateaux disponibles
- **Fournisseur** — nom
- **Emplacement adapté** — culture (réf.), type d'emplacement (liste : godet | seau | zone de bac), préférence (entier, 1 = plus adapté)
- **Association symbiotique** — culture A (réf.), culture B (réf.), bénéfice (texte)

### 02 — Domaine Emplacements

- **Bac** — numéro (B1…B3)
- **Tour** — numéro (T1…T12)
- **Plateau de semis** — numéro (P1…P8, persistant), statut *(dérivé : occupé | disponible)*
- **Emplacement** — type (liste : godet | seau | alvéole | zone de bac), tour (réf., si godet/seau), bac (réf., si zone de bac), plateau (réf., si alvéole), position (entier : godet 1-9, alvéole 1-24), nom + ordre (si zone de bac) ; règle : capacité godet = 1, autres illimitées
- **Placement du plateau** — plateau (réf.), date, lieu (liste : serre | maison), exposition (liste : noir | lumière), statut (liste : suggéré | validé) ; 1:N avec le plateau (historique des placements, le plus récent = courant)

### 03 — Domaine Plants

- **Plant** — variété (réf.), origine (liste : semis | achat), lot de graines (réf., si semis) + date de semis, fournisseur (réf., si achat) + référence + date d'achat, emplacement courant (réf.), état (liste : état du plant), historique d'état (liste de structures : historique d'état), production de graines (booléen), date cible germination, date cible récolte, date d'arrachage
- **Origine du plant** *(structure)* — semis → lot de graines ; achat → fournisseur, référence, date
- **Historique d'état** *(structure)* — état (liste : état du plant), date (transition d'état datée)
- **Groupe de plants** — variété (réf.), emplacement (réf. : zone/seau), lot de graines (réf.), nombre de graines approximatif, date de semis, état (liste), historique d'état (liste de structures : historique d'état), dates cibles, date d'arrachage
- **Mouvement** — plant (réf.), date, emplacement d'origine (réf.), emplacement de destination (réf.)
- **État du plant** — liste contrôlée (section *Listes contrôlées*, pas de bloc YAML) : semé, germé, en croissance, récoltable, en production de graines, arraché (+ règles de transition)

### 04 — Domaine Récoltes

- **Récolte** — plant (réf.) ou groupe (réf.), date, quantité, type (liste : unique | successive) ; unité = celle de la culture
- **Gaspillage** — date, variété (réf.), quantité, motif (réf.), plant (réf., optionnel)
- **Motif de gaspillage** — nom (liste contrôlée éditable)
- **Rendement** *(hors v1, dérivé)* — variété (réf.), quantité totale (dérivée)

### 05 — Domaine Tâches

- **Tâche** — type (réf. : type de tâche), cible (liste : plant | groupe | système) + plant/groupe (réf.), date prévue, statut (liste : à faire | faite | annulée), date de réalisation, observations (texte libre), récurrente (booléen), fréquence (texte libre, si récurrente), prochaine échéance *(dérivé)*
- **Type de tâche** — nom (liste contrôlée éditable)
- **Distribution d'alimentation** — date, quantité chargée, quantité distribuée effective, réglage (réf.)
- **Réglage** — date, valeur (historique des réglages du distributeur)
- **Apport de sels minéraux** — date, quantité K, quantité Mg, quantité Fe (liste fixe)
- **Mesure d'eau** — date, paramètre (liste : NO3 | pH | température | KH | NO2), valeur, type de test (liste : bandelette | goutte | numérique)
- **Rappel** *(dérivé : vue des échéances de tâches)*

### 06 — Domaine Planification

- **Plan de semis** — variété (réf.), date prévue, mode (liste : plateau | direct), plateau cible (réf., si plateau), emplacement cible (réf., si direct), quantité, date cible germination, date cible récolte, statut (liste : planifié | réalisé | annulé)
- **Plan d'occupation** — date de création, instructions texte libre, statut de validation (liste : en attente | validé | rejeté), date de validation ; + 2 structures :
  - **Instruction d'occupation** *(structure)* — variété (réf.), emplacement imposé (réf., optionnel), quantité cible, période (structure : plage de dates)
  - **Affectation** *(structure)* — variété (réf.), emplacement (réf.), période (structure : plage de dates)
- **Date cible** — pas d'entité autonome (champs du plan de semis / plant / groupe)
- **Succession de cultures** *(dérivé : historique d'occupation)*

### 07 — Domaine Traçabilité & Amélioration continue

- **Journal des opérations** — date, type d'opération (liste), détails, résultat, opération source (réf., nulle si note libre)
- **Campagne** — nom, date de début, date de fin (défaut : année civile)
- **Indicateur** *(hors v1)*

### 08 — Domaine Achat

- **Achat à réaliser** — type (liste : plant | graine), variété (réf.), quantité, unité (liste : graines | grammes | plants), date cible, origine (liste : planification | manuel), plan de semis (réf., si planification), statut (liste : à acheter | acheté), fournisseur (réf., à l'achat) + référence + date d'achat, lot créé (réf., si graine), plants créés (réf., si plant)

## 6. Décisions de modélisation

1. **Emplacement adapté = entité à part entière** (et non simple liste sur Culture) : relation N:M propre avec un rang de préférence — plus propre pour un futur schéma de base de données.
2. **Origine du plant = structure discriminée** sur Plant (champ `origine` + champs conditionnels), pas de table autonome.
3. **Mesure d'eau rattachée au domaine Tâches** (maintenance du système).
4. **Double nature du plateau** : `Plateau de semis` (entité physique P1…P8, domaine Emplacements) et `Consommable de semis` (stock, domaine Cultures & Semences) ; pour le type *plateau*, le stock est **dérivé** du nombre de plateaux disponibles.
5. **Unité de récolte portée par Culture** (une par culture, éditable) ; les quantités de Récolte et Gaspillage s'expriment dans cette unité.
6. **Plan d'occupation = une entité** avec deux structures enfants (Instruction d'occupation, Affectation) + statut de validation ; le plan calculé par l'IA est stocké comme des Affectations.
7. **Journal des opérations = table unique** avec source polymorphe (référence à l'opération d'origine, nulle pour une note libre).
8. **Champs dérivés** (stock restant, taux de germination, prochaine échéance, statut du plateau, flag réapprovisionnement) : documentés avec le marqueur `dérivé`, non stockés.
9. **Obligation conditionnelle** notée ainsi : `obligatoire: oui (si origine = achat)`.
10. **Règles de transition d'état** documentées dans la liste contrôlée *État du plant* : plant acheté démarre *en croissance* ; groupe de plants : *germé* → *en croissance* directement (pas de repiquage) ; passage à *récoltable* manuel ; après récolte successive le plant reste *récoltable* ; après récolte finale → *arraché*.

## 7. Structures partagées

Documentées dans `README.md` :

- **Plage de mois** — `{ debut_mois (1-12), fin_mois (1-12) }` ; retour sur l'année possible (ex. oct.–mars, i.e. `fin_mois < debut_mois`).
- **Plage de dates** — `{ date_debut, date_fin }`.

## 8. Hors périmètre

- Schéma technique (SQL, choix de stack) — types conceptuels uniquement.
- Indicateurs agrégés (Rendement, Indicateur) — hors v1, documentés avec marquage.
- Gestion des poissons eux-mêmes (périmètre : culture + maintenance du système).
- Notifications externes (les rappels sont in-app uniquement).
