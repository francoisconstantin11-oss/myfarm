# Domaines métier

Les domaines métier identifiés, avec leurs entités principales et leurs responsabilités.
Chaque domaine est une unité cohérente du modèle métier.

## Référentiel des domaines (YAML)

Index des domaines, utilisé par les outils de vérification (`design/tools/`).

```yaml
Domaines:
  - id: D1
    nom: Cultures & Semences
  - id: D2
    nom: Emplacements
  - id: D3
    nom: Plants
  - id: D4
    nom: Récoltes
  - id: D5
    nom: Tâches
  - id: D6
    nom: Planification
  - id: D7
    nom: Traçabilité & Amélioration continue
  - id: D8
    nom: Achat
```

## 1. Domaine Cultures & Semences

Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux).

**Entités :**
- **Culture** — type de plante (ex. laitue, basilic, tomate). Définit les **emplacements adaptés** (types d'emplacement : bac/zone de bac, tour/godet, seau) ; la compatibilité est définie **par culture** (toutes les variétés d'une culture partagent les mêmes supports) — lien avec le domaine Emplacements. Référentiel : [Associations cultures ↔ emplacements](05-associations-cultures-emplacements.md).
- **Variété** — sous-type d'une culture (ex. 'Batavia'). Porte les **caractéristiques agronomiques** en champs (pas d'entité dédiée) : **période de semis**, **période de récolte** (chacune = une ou plusieurs **plages de mois**, **retour sur l'année** possible, ex. oct.–mars), **température de germination** (plage min/max), **éclairage recommandé pour la germination** (oui/non), **durée de germination** (plage min/max). Référentiel : [Caractéristiques des variétés](06-caracteristiques-varietes.md).
- **Lot de graines** — stock de graines d'une variété : **type de semence** (**fertile** — savable, fidèle au type — ou **hybride F1** — non savable), origine (**achat** : fournisseur, référence, date d'achat ; ou **production interne** : plant de production de graines, date de récolte des graines), quantité initiale (en **nombre de graines** ou en **grammes**). Le **stock restant** et le **taux de germination** sont **dérivés** des événements de semis (consommation = graines semées ; taux = levées / semées). Un lot d'origine *achat* est créé à partir d'un *Achat à réaliser* (domaine Achat) — **chaque achat crée un nouveau lot**.
- **Consommable de semis** — élément utilisé pour les semis, suivi en stock : **Easyplug** (consommé au semis, suivi en **compteur de stock**) et **plateau de semis** (réutilisable, libéré au repiquage). Chaque élément a un stock et un seuil d'alerte ; le **réapprovisionnement** est signalé par un **flag** lorsque le stock passe sous le seuil (pas d'entité commande dédiée).
- **Fournisseur** — référentiel des fournisseurs (graines, plants) : nom. Utilisé par les lots de graines (origine achat) et les plants achetés.

**Responsabilités :**
- Maintenir le référentiel des cultures et variétés.
- Définir les emplacements adaptés à chaque **culture** (compatibilité culture ↔ type d'emplacement).
- Maintenir les référentiels de données de référence (caractéristiques des variétés, associations symbiotiques, associations cultures ↔ emplacements) comme **données éditables dans l'application**, avec **import assisté par IA** : l'utilisateur colle une URL ou le texte d'une fiche fournisseur, l'IA extrait les champs structurés, l'utilisateur **valide/corrige** avant enregistrement.
- Collecter et maintenir les caractéristiques de culture de chaque variété (périodes de semis/récolte, température et éclairage de germination, durée de germination).
- Suivre le stock de graines (fournisseur, référence) et sa consommation lors des semis.
- Créer des lots de graines à partir de la production interne (graines récoltées sur les plants de production de graines).
- Suivre le stock d'Easyplug et de plateaux de semis, et vérifier qu'il y en a assez pour les semis à venir.
- Signaler le besoin de commander des consommables supplémentaires (Easyplug, plateaux) lorsque le stock passe sous le seuil d'alerte.

## 2. Domaine Emplacements

Structure physique de la serre et occupation des emplacements.

**Entités :**
- **Bac** — 3 bacs de 100 × 40 cm (B1…B3). Découpé en **zones dynamiques** (créées / découpées librement par l'utilisateur) pour accueillir différentes variétés.
- **Tour** — 12 tours de 9 godets (T1…T12) ; chaque tour se termine en base par un **seau** (S1…S12, un par tour).
- **Plateau de semis** — plateau de 24 alvéoles (6 × 4), chacune accueillant un Easyplug. **8 plateaux** (P1…P8), **extensibles** au fil du temps ; le **numéro est persistant** en cas de remplacement (le nouveau plateau reprend le même numéro). **Réutilisable** : libéré lorsque tous ses plants sont transférés (repiquage ou déplacement vers un autre plateau), puis réutilisé pour de nouveaux semis.
- **Placement du plateau** — position physique d'un plateau de semis : **lieu** (serre / maison) et **exposition** (noir / lumière). Le placement dépend de la variété et du stade de pousse (germination, premières feuilles) ; il est **suggéré par l'application** (éclairage de germination de la variété + stade de pousse) et **validé par l'utilisateur**.
- **Emplacement** — unité de position, modélisée comme une **entité unifiée avec un type** : **godet** (alvéole d'une tour, 1 plant), **seau** (base de tour, S1…S12, plusieurs plants), **alvéole** (cellule d'un plateau, avec son Easyplug), **zone de bac** (subdivision dynamique d'un bac, **nom** + **ordre**, pas de géométrie, plusieurs plants). Un emplacement est un **conteneur** pouvant accueillir **0 à N plants** ; **capacité maximale** : godet = 1, autres = **illimitée**. L'occupation est la liste des plants / groupes dont l'emplacement courant est cet emplacement.

**Responsabilités :**
- Modéliser la hiérarchie physique (tour → godets, tour → seau, plateau → alvéoles → plugs, bac → zones).
- Suivre l'occupation de chaque emplacement (conteneur de 0 à N plants, avec capacité maximale).
- Gérer le découpage **dynamique** des bacs en zones (création / découpage libres) et la variété associée à chaque zone.
- Gérer le placement des plateaux de semis (serre / maison, noir / lumière), **suggéré par l'application** et validé par l'utilisateur, et son évolution selon la variété et le stade de pousse.
- Exposer les types d'emplacement compatibles avec chaque **culture** (compatibilité définie dans le domaine Cultures & Semences).
- Accueillir le **semis direct** en zone de bac ou en seau (certaines variétés) : l'emplacement reçoit directement le semis, les plants étant suivis **par groupe** (voir domaine Plants).

## 3. Domaine Plants

Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage.

**Entités :**
- **Plant** — individu végétal suivi : culture/variété, origine, emplacement courant, état, historique. Le suivi **individuel** s'applique au **semis en plateau** et à l'**achat de plants**. Au semis en plateau, **un plant est créé par plug** ; en cas de **germination multiple** dans un plug, le plant est **scindé** en plusieurs plants (chacun rattaché à un plug/alvéole).
- **Groupe de plants** — ensemble de plants issus d'un **semis direct** en zone de bac ou en seau (certaines variétés). Suivi **par groupe** (un « lot » de plants) plutôt qu'individuellement : culture/variété, emplacement (zone / seau), **nombre de graines approximatif**, état. Le groupe peut faire l'objet de **récoltes successives** (comme les plants individuels) et est arraché en bloc en fin de cycle. Un emplacement (zone / seau) peut accueillir **plusieurs groupes successifs** ; l'**historique** des groupes est conservé par emplacement.
- **Origine du plant** — mode d'acquisition du plant :
  - *Semis* : lié à un lot de graines (variété, lot).
  - *Achat* : plant acheté directement (fournisseur, référence, date d'achat, variété) — issu d'un *Achat à réaliser* (domaine Achat) ou d'une saisie manuelle.
- **État du plant** — **liste contrôlée** (pas d'entité dédiée) : semé, germé, en croissance, récoltable, en production de graines, arraché ; l'**historique des transitions datées** est conservé sur le plant / groupe. (La récolte est un événement, pas un état : après une récolte successive le plant reste *récoltable* ; après la récolte finale il passe à *arraché*. Un plant acheté démarre directement à l'état *en croissance*, sans passer par *semé* ni *germé*. Le plant reste à l'état *germé* sur le plateau jusqu'à la présence de 4 feuilles, puis est repiqué. Un plant *en croissance* ou *récoltable* **sélectionné pour la production de graines** passe à l'état *en production de graines*. Pour un **groupe de plants** (semis direct), les états sont les mêmes mais sans repiquage : *germé* → *en croissance* immédiatement après la germination.) Le passage à l'état *récoltable* est **manuel** (décision de l'utilisateur).
- **Plant de production de graines** — plant sélectionné et conservé plus longtemps pour produire des graines ; prolonge son cycle et l'occupation de son emplacement. Modélisé par un **flag** sur le plant (pas de sous-type).
- **Mouvement** — changement d'emplacement (repiquage ou déplacement entre plateaux) avec date.

**Responsabilités :**
- Suivre les plants en **deux modes** : **individuel** (semis en plateau, achat) et **par groupe** (semis direct en zone de bac / seau).
- Suivre l'état courant et l'historique de chaque plant (ou groupe de plants).
- Gérer les déplacements entre emplacements (déplacement entre plateaux, repiquage) — concerne les plants individuels.
- Lier un plant à son origine (lot de graines pour un semis, ou achat pour un plant acheté).
- Identifier les plants sélectionnés pour la production de graines (conservation prolongée).

## 4. Domaine Récoltes

Prélèvements sur les plants et suivi post-récolte.

**Entités :**
- **Récolte** — prélèvement sur un plant (ou sur un groupe de plants) : date, quantité (unité **par culture** : g / kg / pièce, **éditable**), type (unique / successive).
- **Rendement** — agrégat des quantités récoltées par variété. *(Indicateur : hors v1.)*
- **Gaspillage** — quantité perdue/jetée, avec motif (**liste contrôlée éditable** par l'utilisateur).

**Responsabilités :**
- Enregistrer les récoltes (y compris successives sur un même plant, et sur un groupe de plants).
- Calculer les rendements par variété. *(Hors v1.)*
- Suivre le gaspillage (motif en liste contrôlée).

## 5. Domaine Tâches

Actions à réaliser sur les plants et sur le système, avec rappels.

**Entités :**
- **Tâche** — action (sur plant, groupe de plants ou sur système) : type (liste contrôlée **éditable**), cible, date prévue, statut.
- **Tâche récurrente** — **flag sur la tâche** (pas d'entité dédiée) : la **fréquence est libre par tâche** (ex. régulièrement, toutes les 2 semaines, tous les mois, tous les ans, ou **saisonnière** — ex. sels minéraux : 2 sem. / 4 sem.) (voir [Calendrier d'entretien](04-calendrier-entretien.md)).
- **Rappel** — notification associée à une tâche, **in-app uniquement** (vue « tâches du jour / en retard », sans notification externe). **Vue dérivée** de l'échéance de la tâche (pas d'entité dédiée).
- **Distribution d'alimentation** — distribution de granulés d'alimentation des poissons via le distributeur automatique : date, **quantité chargée dans le distributeur**, **quantité distribuée effective**, et **valeur paramétrée** du distributeur. La **valeur paramétrée** est suivie dans le temps via une **entité Réglage** dédiée (date + valeur, historique des réglages).
- **Apport de sels minéraux** — ajout manuel de sels minéraux (K, Mg, Fe) au bassin : date, **quantité réelle versée** par sel (ajustable à chaque apport).
- **Mesure d'eau** — enregistrement d'un paramètre d'eau du bassin : date, paramètre (NO3, pH, température, KH, NO2), valeur, **type de test** (bandelette / goutte / numérique) ; un enregistrement par paramètre, les fréquences de mesure pouvant différer.

**Responsabilités :**
- Planifier les tâches de culture (fertilisation, taille, repiquage). Pas d'arrosage : l'aquaponie s'en charge.
- Planifier les tâches récurrentes de maintenance du système aquaponique selon le [calendrier d'entretien](04-calendrier-entretien.md).
- Enregistrer et suivre l'alimentation : **quantité chargée**, **quantité distribuée effective** et **valeur paramétrée** du distributeur (avec historique).
- Enregistrer les apports de sels minéraux (manuel, ajustable, quantité réelle versée).
- Générer les rappels (in-app).

## 6. Domaine Planification

Anticipation des semis et des récoltes pour **optimiser l'utilisation des emplacements** de la serre.

> Note : la serre étant **non chauffée**, le choix des variétés et des périodes de
> semis/récolte est limité par la saisonnalité (variétés de saison).

**Entités :**
- **Plan de semis** — semis prévu : culture/variété, date prévue, **plateau cible** (semis en plateau) ou **emplacement cible** (zone de bac / seau, pour le semis direct), quantité.
- **Plan d'occupation** — planification de l'occupation des emplacements (godet, seau, zone de bac) par culture/variété et par période, pour : optimiser les emplacements, **regrouper les plants d'une même variété**, et **associer des espèces en symbiose** (une espèce repousse les nuisibles de l'autre). Le plan est **calculé par l'IA** (optimisation), guidé par les **champs structurés** de l'utilisateur (contraintes par variété : **emplacement imposé, quantité cible, période**) et par du **texte libre** (orientations générales), puis **validé par l'utilisateur**. Sont stockés : les **instructions** (champs structurés + texte libre), le **plan calculé** (affectations emplacement / variété / période) et le **statut de validation**.
- **Date cible** — date prévue d'un événement (germination, récolte). Rattachée **à la fois au plan de semis** (à la planification) **et au plant / groupe** (à l'exécution).
- **Succession de cultures** — enchaînement de cultures dans un même emplacement ; **dérivée de l'historique d'occupation** (pas d'entité dédiée).

**Responsabilités :**
- Planifier les semis à l'avance (calendrier de semis).
- **Calculer le plan d'occupation via l'IA** pour optimiser l'utilisation des emplacements (succession des cultures, éviter les emplacements vides, regroupement par variété, symbiose), en tenant compte des emplacements adaptés à chaque **culture**, et guidé par les instructions de l'utilisateur (champs structurés + texte libre).
- Déterminer l'emplacement cible de chaque repiquage à partir du plan d'occupation calculé (validé par l'utilisateur).
- Planifier l'occupation **prolongée** des emplacements pour les plants de production de graines.
- Définir les dates cibles de germination et de récolte.
- Comparer le planifié au réel (suivi des écarts).
- S'appuyer sur les enseignements historiques du domaine **Traçabilité & Amélioration continue** pour affiner la planification.
- Alimenter le domaine **Achat** avec les besoins en graines (plan de semis → achats de graines à réaliser).

## 7. Domaine Traçabilité & Amélioration continue

Domaine **transversal** : trace toutes les opérations et leurs résultats dans le temps,
pour permettre une analyse d'année en année (amélioration continue) et alimenter la
Planification. Il agrège les données des autres domaines sans les dupliquer.

**Entités :**
- **Journal des opérations** — enregistrement chronologique de toutes les opérations (semis, repiquage, récolte, arrachage, maintenance, production de graines…) avec date, détails et résultat. Modélisé comme une **table physique unique** qui enregistre à la fois les opérations (dérivées automatiquement) et les **notes / observations libres datées** (ex. « plants jaunissants dans la tour T3 »).
- **Campagne** — regroupement pour l'analyse, avec des **bornes de dates libres** (date de début et de fin, par défaut : année civile). Chaque opération est **rattachée à la campagne dont l'intervalle contient sa date** ; un plant qui chevauche deux campagnes contribue ainsi ses opérations à chaque campagne concernée.
- **Indicateur** — métrique agrégée sur une campagne : rendement par variété, taux de gaspillage, taux de germination, taux d'occupation des emplacements, etc. *(Hors v1.)*

**Responsabilités :**
- Enregistrer toutes les opérations et leurs résultats (traçabilité), et accepter des notes libres datées.
- Agréger les données par campagne (bornes libres, attribution par date d'opération).
- Calculer les indicateurs (rendements, gaspillage, germination, occupation). *(Hors v1.)*
- Comparer les campagnes (analyse d'amélioration continue). *(Hors v1.)*
- Alimenter le domaine Planification avec les enseignements historiques (quoi semer, quand, quelles variétés).

## 8. Domaine Achat

Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou
saisis manuellement. Les graines n'étant pas toujours disponibles à toutes les périodes
de l'année, il faut anticiper et suivre ce qui a été acheté et ce qui reste à acheter.

**Entités :**
- **Achat à réaliser** — achat à effectuer :
  - Type : **plant** / **graine**.
  - Culture / variété.
  - Quantité (graines : nombre ou grammes ; plants : nombre).
  - Date cible d'achat.
  - Origine : **planification** (dérivé du plan de semis) / **manuel**.
  - Statut : **à acheter** / **acheté**.
  - À l'achat : fournisseur, référence, date d'achat.
  - Lien : graine → crée un **Lot de graines** (**nouveau lot** à chaque achat) ; plant → crée des **plants**.

**Responsabilités :**
- Suivre les achats de plants et de graines à réaliser (planification ou saisie manuelle).
- Suivre le statut des achats (à acheter / acheté).
- À l'achat d'une graine : créer un **nouveau** *Lot de graines* (domaine Cultures & Semences).
- À l'achat d'un plant : créer les plants (domaine Plants, processus *Achat de plants*).
- Être alimenté par le domaine Planification (plan de semis → besoins en graines → achats à réaliser).
