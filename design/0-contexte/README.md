# Contexte métier — Gestion de culture en serre aquaponique

## Vue d'ensemble

Application web de gestion de culture dans une **serre aquaponique familiale**
**non chauffée**. Elle couvre le cycle complet d'un plant, **du semis jusqu'au
post-récolte**, ainsi que la maintenance du système aquaponique.

## Périmètre

| Aspect | Décision |
|---|---|
| Focus | **Culture (plantes)** + suivi aquaponie pour la maintenance (alimentation des poissons, paramètres d'eau, sels minéraux). Sans gestion des poissons eux-mêmes. |
| Utilisateurs | 2 adultes (serre familiale). L'enfant n'est pas utilisateur de l'application. Application **partagée**, sans gestion des comptes. |
| Cycle couvert | Semis → germination → repiquage → croissance → récolte → post-récolte |
| Plateforme | Application **web**, **responsive** (desktop + mobile), saisie **manuelle** uniquement (pas de capteurs) |
| IA | Fonctionnalités **assistées par IA** : import des données de référence (fiches fournisseurs) et **plan d'occupation** (optimisation) |
| Langue | Français |

## Organisation physique de la serre

- **Système** : modèle Passion (bassin de 800 L)
- **3 bacs** de 100 × 40 cm
- **12 tours** de 9 godets chacune
- Chaque **godet** accueille 1 plant
- Chaque tour se termine en base par un **seau** de 25 × 25 cm (accueille des plants)
- Les **semis** sont réalisés dans des **plateaux de 24 alvéoles** (6 × 4), chacune accueillant un **Easyplug** (cube de coco/tourbe) ; certaines variétés sont semées **directement** en zone de bac ou en seau

## Cultures

Légumes variés, aromatiques, **fruits rouges** et **fleurs comestibles**. Un plant peut
faire l'objet de **récoltes successives** (jusqu'à son arrachage).

## Post-récolte

Suivi du **gaspillage** et des **rendements par variété**. *(Les indicateurs agrégés
sont hors v1.)*

## Semences

Gestion des **lots de graines** (stock, origine : **achat ou production interne**,
germination). Quantités en **nombre de graines** ou en **grammes**.

## Achats

Suivi des **achats de plants et de graines à réaliser** (dérivés de la planification
ou saisis manuellement), avec un **statut** (à acheter / acheté). Les graines n'étant
pas toujours disponibles à toutes les périodes de l'année, il faut anticiper et suivre
ce qui a été acheté et ce qui reste à acheter.

## Planification

Calendrier de semis, dates cibles, **optimisation des emplacements** (regroupement par
variété, symbiose, production de graines), en s'appuyant sur l'historique. Le
**plan d'occupation est calculé par l'IA** (guidé par les instructions de
l'utilisateur : champs structurés + texte libre) et **validé par l'utilisateur**.

## Décisions de conception

Décisions prises pour finaliser la conception fonctionnelle (intégrées dans les fichiers
ci-dessous) :

- **Emplacements** : entité unifiée avec un type (godet / seau / alvéole / zone de bac) ; capacité godet = 1, autres illimitées ; zones de bac = nom + ordre (pas de géométrie).
- **Périodes** (semis / récolte) : plages de mois, multiples, retour sur l'année possible.
- **Symbiose** : associations définies au niveau culture.
- **Unité de récolte** : une par culture, éditable.
- **Motifs de gaspillage** : liste contrôlée éditable.
- **Plant** : un par plug au semis en plateau ; scindé en cas de germination multiple.
- **Easyplug** : suivi en compteur de stock.
- **Consommation de graines / taux de germination** : dérivés des événements de semis.
- **Réapprovisionnement** : seuil d'alerte + flag (pas d'entité commande).
- **Fournisseur** : référentiel (entité).
- **État « récoltable »** : transition manuelle.
- **Plant de production de graines** : flag sur le plant.
- **Groupes successifs** : un emplacement peut accueillir plusieurs groupes (historique conservé).
- **Types de tâches** : liste contrôlée éditable.
- **Fréquence « régulièrement »** : libre par tâche.
- **Valeur paramétrée du distributeur** : entité Réglage (historique des réglages).
- **Rappel** : vue dérivée de l'échéance de la tâche.
- **Plan d'occupation** : champs structurés (emplacement imposé, quantité cible, période) + texte libre ; stockage instructions + plan calculé + statut de validation.
- **Succession de cultures** : dérivée de l'historique d'occupation.
- **Date cible** : rattachée au plan de semis et au plant / groupe.
- **Journal des opérations** : table physique unique (opérations + notes libres).
- **Campagne** : bornes de dates libres (défaut année civile).
- **Achat de graine** : crée un nouveau lot.
- **Sels minéraux** : liste fixe (K, Mg, Fe).

## Index des fichiers

| Fichier | Contenu |
|---|---|
| [01-terminologie.md](01-terminologie.md) | Glossaire des termes métier |
| [02-domaines.md](02-domaines.md) | Domaines métier et leurs entités |
| [03-processus.md](03-processus.md) | Processus métier (semis → post-récolte, maintenance) |
| [04-calendrier-entretien.md](04-calendrier-entretien.md) | Calendrier d'entretien du système (fréquences, paramètres) |
| [05-associations-cultures-emplacements.md](05-associations-cultures-emplacements.md) | Supports adaptés par culture (Tour / Bac / Seau) |
| [06-caracteristiques-varietes.md](06-caracteristiques-varietes.md) | Caractéristiques agronomiques par variété (référentiel de format ; données saisies dans l'application) |
| [07-associations-symbiotiques.md](07-associations-symbiotiques.md) | Associations symbiotiques entre espèces (référentiel de format ; données saisies dans l'application) |
