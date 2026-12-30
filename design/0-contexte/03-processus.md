# Processus métier

Processus métier de l'application, du semis (ou achat de plants) au post-récolte,
plus la maintenance du système. Chaque processus décrit son déclencheur, ses étapes
et son résultat.

## Référentiel des processus (YAML)

Index des processus, utilisé par les outils de vérification (`design/tools/`).

```yaml
Processus:
  - id: P1
    nom: Semis
  - id: P2
    nom: Achat de plants
  - id: P3
    nom: Germination
  - id: P4
    nom: Repiquage
  - id: P5
    nom: Croissance
  - id: P6
    nom: Récolte
  - id: P7
    nom: Arrachage
  - id: P8
    nom: Production de graines
  - id: P9
    nom: Post-récolte
  - id: P10
    nom: Maintenance du système
  - id: P11
    nom: Planification
  - id: P12
    nom: Achat (plants et graines) à réaliser
```

## 1. Semis

**Déclencheur :** Plan de semis (planification) ou semis spontané.

Deux modes de semis existent :

### 1a. Semis en plateau (plants individuels)

**Étapes :**
1. Sélectionner le lot de graines (variété).
2. Placer une à plusieurs graines dans un Easyplug (alvéole d'un plateau de semis).
3. Enregistrer la date de semis, la variété, le plateau, les alvéoles/plugs utilisés et le **nombre de graines par plug**.
4. Consommer les graines du lot et les Easyplug utilisés (mise à jour des stocks). Le plateau n'est pas consommé : il sera libéré au repiquage.
5. Enregistrer le placement initial du plateau (lieu : serre / maison, exposition : noir / lumière) — **suggéré par l'application** (éclairage de germination de la variété), validé par l'utilisateur.
6. Définir la date cible de germination.

**Résultat :** **Un plant créé par plug** à l'état *semé* (suivi **individuel**), emplacements du plateau occupés.

### 1b. Semis direct en zone de bac / seau (suivi par groupe)

Certaines variétés sont semées **directement** dans leur emplacement de croissance (zone de bac ou seau), sans passer par un plateau.

**Étapes :**
1. Sélectionner le lot de graines (variété).
2. Semer directement dans la zone de bac ou le seau.
3. Enregistrer la date de semis, la variété, l'emplacement (zone / seau) et le **nombre de graines approximatif**.
4. Consommer les graines du lot (quantité approximative).
5. Créer un **groupe de plants** à l'état *semé* (suivi **par groupe**, pas individuel).
6. Définir la date cible de germination.

**Résultat :** Groupe de plants créé à l'état *semé*, emplacement (zone / seau) occupé.

### 1c. Déplacement d'un plant d'un plateau à un autre (ou sur une autre alvéole)

En cours de phase de semis (ou après germination, tant que le plant reste sur plateau), un plant peut être déplacé avec son Easyplug vers une autre alvéole disponible (sur le même plateau ou sur un autre plateau de semis, ex. pour réorganiser un plateau, regrouper des plants partageant le même besoin d'exposition ou libérer un plateau presque vide).

**Étapes :**
1. Sélectionner le plant à déplacer (situé dans une alvéole d'un plateau de semis, à l'état *semé* ou *germé*).
2. Choisir le plateau de destination (le même ou un autre) et une alvéole disponible sur ce plateau.
3. Déplacer le plant avec son Easyplug vers l'alvéole cible (sans consommer de nouvel Easyplug).
4. Enregistrer le mouvement (date, alvéole d'origine, alvéole de destination), **sans modifier l'état du plant**.
5. Libérer l'alvéole d'origine et occuper l'alvéole cible.
6. Si le plateau d'origine (en cas de changement de plateau) n'a plus aucune alvéole occupée, **libérer le plateau** (disponible pour réutilisation).

**Résultat :** Plant déplacé vers l'alvéole cible en conservant son état (*semé* ou *germé*), mouvement tracé, plateau d'origine libéré s'il est désormais vide.

## 2. Achat de plants

**Déclencheur :** Achat de plants déjà développés (pépinière, jardinerie, etc.), sans passer par un semis — issu d'un *Achat à réaliser* (domaine Achat) ou d'une saisie manuelle.

**Étapes :**
1. Enregistrer l'achat : fournisseur, référence, variété, date d'achat, quantité.
2. Choisir l'emplacement de chaque plant (godet, seau, zone de bac).
3. Créer les plants à l'état *en croissance*, avec l'origine *achat*.
4. Occuper les emplacements choisis.

**Résultat :** Plant(s) créé(s) à l'état *en croissance*, prêts à la croissance/récolte.

## 3. Germination

**Déclencheur :** Observation de la levée (plants issus d'un semis uniquement).

**Étapes :**
1. Observer la levée des graines.
2. Enregistrer la date de germination.
3. Mettre à jour l'état du plant (ou du groupe de plants, pour un semis direct) : *semé* → *germé*.
4. En cas de germination multiple dans un même plug, **scinder le plant** en plusieurs plants et repiquer les plants supplémentaires vers d'autres plugs.
5. Ajuster le placement du plateau si nécessaire (ex. noir → lumière pour les premières feuilles) — **suggéré par l'application**, validé par l'utilisateur.
6. (Optionnel) Calculer le taux de germination du lot : **nombre de levées / nombre de graines semées** (pour un semis direct, **indicatif**, basé sur le nombre approximatif de graines).

**Résultat :** Plant à l'état *germé*, **conservé sur le plateau au-delà de la germination, jusqu'à la présence de 4 feuilles** (prêt au repiquage). Pour un semis direct, le groupe de plants passe à l'état *germé* puis *en croissance* (immédiatement après la germination, pas de repiquage) et reste sur place.

## 4. Repiquage

**Déclencheur :** Plant avec **4 feuilles** (conservé sur le plateau jusqu'à ce stade), prêt à être transféré.

**Étapes :**
1. Prendre l'emplacement cible **planifié** (déterminé lors de la planification : godet d'une tour, seau, zone de bac).
2. Vérifier la **disponibilité réelle** de cet emplacement au moment du repiquage ; s'il est indisponible, choisir un emplacement disponible.
3. Transférer le plant du plateau vers l'emplacement cible.
4. Enregistrer le mouvement (date, origine, destination).
5. Libérer l'emplacement d'origine (alvéole/plug), occuper l'emplacement cible.
6. Mettre à jour l'état du plant : *germé* → *en croissance*.
7. Lorsque tous les plants d'un plateau sont transférés, **libérer le plateau** (disponible pour réutilisation).

**Résultat :** Plant en croissance dans son emplacement (planifié si disponible, sinon un emplacement disponible) ; plateau libéré et réutilisable.

## 5. Croissance

**Déclencheur :** Plant en croissance (repiqué, acheté, ou groupe de plants après germination).

**Étapes :**
1. Suivre le développement du plant.
2. Réaliser les tâches de culture (fertilisation, taille) via le domaine Tâches. (Pas d'arrosage : l'aquaponie s'en charge.)
3. Mettre à jour l'état du plant le cas échéant (*en croissance* → *récoltable*, **manuel**).

**Résultat :** Plant prêt à la récolte.

## 6. Récolte

**Déclencheur :** Plant récoltable.

**Étapes :**
1. Prélever le produit sur le plant.
2. Enregistrer la récolte : date, quantité, type (unique / successive).
3. Si récolte successive : le plant reste en place et reste *récoltable* (peut être récolté à nouveau).
4. Si récolte finale : procéder à l'arrachage (voir processus suivant).

**Résultat :** Récolte enregistrée, contribution au rendement de la variété.

## 7. Arrachage

**Déclencheur :** Fin de cycle du plant (après dernière récolte).

**Étapes :**
1. Retirer le plant de son emplacement.
2. Libérer l'emplacement (godet, seau, zone de bac).
3. Mettre à jour l'état du plant : *arraché* (fin de vie).

**Résultat :** Emplacement libre, plant clôturé.

## 8. Production de graines

**Déclencheur :** Sélection de plants à conserver pour produire des graines.

**Étapes :**
1. Identifier/sélectionner les plants à conserver pour la production de graines.
2. Planifier l'occupation prolongée de leur emplacement (domaine Planification).
3. Laisser le plant se développer (fleurir, grainer) — état *en production de graines*.
4. Récolter les graines lorsqu'elles sont mûres.
5. Créer un lot de graines (variété, quantité, date) à partir des graines récoltées (domaine Cultures & Semences).
6. Procéder à l'arrachage du plant (libérer l'emplacement).

**Résultat :** Plant clôturé, emplacement libéré, nouveau lot de graines ajouté au stock.

## 9. Post-récolte

**Déclencheur :** Récoltes enregistrées.

**Étapes :**
1. Consolider les quantités récoltées par variété (rendement).
2. Enregistrer les pertes/gaspillages avec motif.
3. Analyser les rendements et le gaspillage pour améliorer les cycles.

**Résultat :** Quantités consolidées par variété (rendement) et gaspillage enregistré.

## 10. Maintenance du système

**Déclencheur :** Fréquence planifiée (tâche récurrente).

**Étapes :**
1. Définir les tâches récurrentes de maintenance selon le [calendrier d'entretien](04-calendrier-entretien.md) (fréquences : régulièrement, toutes les 2 semaines, tous les mois, tous les ans).
2. Générer les rappels à échéance.
3. Réaliser la tâche et l'enregistrer (date, observations).

**Résultat :** Système aquaponique entretenu, historique de maintenance.

## 11. Planification

**Déclencheur :** Anticipation des cycles de culture, pour optimiser l'utilisation des emplacements.

**Étapes :**
1. Définir le calendrier de semis (cultures, variétés, dates prévues, plateaux).
2. Saisir les **instructions de l'utilisateur** : **champs structurés** (contraintes par variété — emplacement imposé, quantité cible, période) et **texte libre** (orientations générales).
3. **Calculer le plan d'occupation via l'IA** (godet, seau, zone de bac) : succession des cultures, éviter les emplacements vides, **regrouper les plants d'une même variété**, **associer des espèces en symbiose**, en tenant compte des emplacements adaptés à chaque culture et des instructions de l'utilisateur.
4. **Valider / ajuster** le plan d'occupation calculé par l'utilisateur.
5. Définir les dates cibles de germination et de récolte.
6. Suivre les écarts entre le planifié et le réel.

**Résultat :** Planning des semis, des récoltes et de l'occupation des emplacements (plan d'occupation calculé par l'IA et validé), base pour les processus de semis et de repiquage.

## 12. Achat (plants et graines) à réaliser

**Déclencheur :** Planification (plan de semis → besoins en graines) ou saisie manuelle.

**Étapes :**
1. Créer un **achat à réaliser** : type (plant / graine), culture/variété, quantité, date cible d'achat, origine (planification / manuel).
2. Suivre l'achat avec le statut **à acheter**.
3. À l'achat : enregistrer fournisseur, référence, date d'achat ; statut → **acheté**.
4. Si **graine** : créer un **lot de graines** (domaine Cultures & Semences).
5. Si **plant** : créer les plants (voir processus *Achat de plants*).

**Résultat :** Achat suivi (à acheter / acheté) ; lot de graines et/ou plants créés.
