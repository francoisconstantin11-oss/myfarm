# Terminologie

Glossaire des termes métier utilisés dans l'application, avec une définition
contextualisée à la serre aquaponique.

## Infrastructure physique

| Terme | Définition |
|---|---|
| Serre | Bâtiment de culture abrité (non chauffé) contenant l'ensemble du système aquaponique. |
| Bac | Bac de culture de 100 × 40 cm. 3 bacs dans la serre (B1…B3). Découpé en **zones dynamiques**. |
| Zone de bac | Subdivision **dynamique** d'un bac (créée / découpée librement par l'utilisateur) accueillant une variété (plusieurs plants possibles). Représentée par un **nom** et un **ordre** (pas de géométrie). |
| Tour | Structure verticale de culture composée de 9 godets. 12 tours dans la serre. |
| Godet | Alvéole d'une tour accueillant 1 plant. |
| Seau | Seau de 25 × 25 cm situé en base de chaque tour, accueillant des plants. |
| Plateau de semis | Support de semis de 24 alvéoles (6 × 4), chacune accueillant un Easyplug. **8 plateaux (P1…P8), extensibles, numéro persistant** en cas de remplacement. |
| Alvéole | Cellule d'un plateau de semis accueillant un Easyplug. |
| Easyplug | Cube de fibre de coco et de tourbe placé dans une alvéole d'un plateau de semis ; les graines y sont placées pour le semis (une à plusieurs graines par plug). |
| Placement du plateau | Position physique d'un plateau de semis : lieu (serre / maison) et exposition (noir / lumière). **Suggéré par l'application**, validé par l'utilisateur. |
| Lieu | Endroit où se trouve un plateau de semis : serre ou maison. |
| Exposition | Exposition à la lumière d'un plateau de semis : noir ou lumière. Dépend de la variété et du stade de pousse (germination, premières feuilles). |

## Système aquaponique

| Terme | Définition |
|---|---|
| Système aquaponique | Ensemble couplant culture de plantes et élevage aquatique ; ici uniquement le contexte de culture et sa maintenance. |
| Bassin | Réservoir d'eau du système aquaponique (modèle Passion : 800 L). L'eau y circule vers les supports de culture ; y sont ajoutés les sels minéraux. |
| Maintenance système | Tâches récurrentes d'entretien du système (filtres, pompes, fuites, etc.). |
| Sels minéraux | Nutriments (potassium, magnésium, fer) ajoutés à l'eau du bassin pour compléter la nutrition des plants. |
| Apport de sels minéraux | Ajout **manuel** de sels minéraux (K, Mg, Fe) au bassin ; la **quantité réelle versée** par sel est enregistrée (ajustable à chaque apport). |
| Granulés d'alimentation | Aliment des poissons sous forme de granulés, distribué via le distributeur automatique. Sont suivis la **quantité chargée**, la **quantité distribuée effective** et la **valeur paramétrée** du distributeur. |
| Charge (distributeur) | Quantité de granulés versée dans le distributeur automatique à un remplissage. |
| Valeur paramétrée | Quantité de distribution réglée sur le distributeur automatique ; suivie dans le temps (historique des réglages). |
| Mesure d'eau | Enregistrement d'un paramètre d'eau : date, paramètre (NO3, pH, T°, KH, NO2), valeur, **type de test**. Un enregistrement par paramètre (les fréquences peuvent différer). |
| Type de test | Méthode de mesure d'un paramètre d'eau : **bandelette**, **goutte** ou **numérique**. |

## Cultures & semences

| Terme | Définition |
|---|---|
| Culture | Type de plante cultivée (ex. laitue, basilic, tomate). |
| Variété | Sous-type d'une culture (ex. 'Batavia' pour la laitue). |
| Emplacement adapté | Type d'emplacement (bac/zone, tour/godet, seau) convenant à une **culture** donnée (la compatibilité est définie par culture). |
| Semence | Graine utilisée pour le semis. |
| Type de semence | Nature de la graine : **fertile** (savable, fidèle au type) ou **hybride F1** (non savable). Portée par le lot de graines. |
| Lot de graines | Ensemble de graines d'une même variété/achat, suivi en stock (date d'achat) ; quantité initiale en **nombre de graines** ou en **grammes**. Le **stock restant** et le **taux de germination** sont **dérivés** des semis. |
| Achat à réaliser | Achat de **plants** ou de **graines** à effectuer (dérivé de la planification ou saisi manuellement), avec un **statut** (à acheter / acheté). À l'achat d'une graine, crée un *Lot de graines* ; à l'achat d'un plant, crée des *plants*. |
| Consommable de semis | Élément utilisé pour les semis, suivi en stock, avec seuil d'alerte : Easyplug (consommé au semis, **compteur de stock**) ou plateau de semis (réutilisable, libéré au repiquage). |
| Réapprovisionnement | Signal (flag) de commande de consommables de semis supplémentaires lorsque le stock passe sous le seuil d'alerte. |
| Germination | Levée de la graine ; début du développement du plant. |
| Fournisseur | Référentiel des fournisseurs (graines, plants) : nom. Utilisé par les lots de graines (origine achat) et les plants achetés. |

## Plant & cycle de vie

| Terme | Définition |
|---|---|
| Plant | Individu végétal suivi, du semis (ou achat) à l'arrachage. Au semis en plateau, **un plant par plug** ; scindé en cas de germination multiple. |
| Plant acheté | Plant acquis directement (pépinière, jardinerie), sans passer par un semis. Démarre à l'état *en croissance*. |
| Semis | Acte de semer des graines, avec **deux modes** : *en plateau* (placer une à plusieurs graines dans un Easyplug, alvéole d'un plateau de semis) et *direct* (zone de bac / seau). |
| Semis direct | Semis réalisé **directement** dans l'emplacement de croissance (zone de bac ou seau), sans passer par un plateau ; les plants sont suivis **par groupe**, nombre de graines approximatif. |
| Groupe de plants | Ensemble de plants issus d'un semis direct, suivi comme un « lot » (pas individuellement) : culture/variété, emplacement, nombre de graines approximatif, état. |
| Repiquage | Transfert d'un plant d'un emplacement à un autre (ex. plateau → godet). Peut être un repiquage d'un plug vers un autre plug en cas de germination multiple. |
| Déplacement entre plateaux | Transfert d'un plant (avec son Easyplug) d'une alvéole de plateau de semis vers une autre alvéole disponible (sur le même plateau ou un autre plateau), sans modifier son état (*semé* ou *germé*). |
| Croissance | Phase de développement du plant entre repiquage et récolte. |
| Production de graines | Laisser une culture se développer (fleurir, grainer) pour produire des graines, au lieu de la récolter/usuellement. |
| Plant de production de graines | Plant sélectionné et conservé plus longtemps pour produire des graines ; prolonge l'occupation de son emplacement. |
| Arrachage | Retrait définitif d'un plant de son emplacement, après la dernière récolte (ou la récolte des graines). |

## Récolte & post-récolte

| Terme | Définition |
|---|---|
| Récolte | Acte de prélever un produit sur un plant (ou un groupe de plants) : date, quantité (unité **par culture** : g / kg / pièce, **éditable**), type (unique / successive). |
| Récolte successive | Plusieurs récoltes sur un même plant avant son arrachage. |
| Rendement | Quantité récoltée par variété (suivi post-récolte). *(Hors v1.)* |
| Gaspillage | Récolte perdue ou jetée, avec **motif (liste contrôlée éditable)** (suivi post-récolte). |

## Tâches & planification

| Terme | Définition |
|---|---|
| Tâche | Action à réaliser (sur un plant, un groupe de plants ou sur le système). |
| Rappel | Notification d'une tâche à échéance, **in-app uniquement** (vue « tâches du jour / en retard »). |
| Tâche récurrente | Tâche planifiée à fréquence régulière (ex. maintenance). |
| Planification | Anticipation des semis et récoltes (calendrier, dates cibles) pour optimiser l'utilisation des emplacements. |
| Plan d'occupation | Plan de l'occupation des emplacements **calculé par l'IA** (optimisation), guidé par les instructions de l'utilisateur (champs structurés + texte libre) et **validé** par celui-ci. |
| Calendrier de semis | Planning des semis à venir. |
| Succession de cultures | Enchaînement de cultures dans un même emplacement pour en optimiser l'utilisation et limiter les périodes vides. |
| Symbiose (association de cultures) | Association d'**espèces au niveau culture** où l'une repousse les nuisibles de l'autre ; utilisée pour regrouper les plants dans les emplacements. |
| Date cible | Date prévue d'un événement (germination, récolte). |

## Traçabilité & amélioration continue

| Terme | Définition |
|---|---|
| Journal des opérations | Enregistrement chronologique de toutes les opérations et de leurs résultats (traçabilité) ; **automatique** (dérivé des opérations) et admet des **notes libres datées**. |
| Campagne | Regroupement pour l'analyse, avec des **bornes de dates libres** (par défaut : année civile) ; les opérations y sont rattachées **par date d'opération**. |
| Indicateur | Métrique agrégée sur une campagne (rendement, gaspillage, germination, occupation…). *(Hors v1.)* |
| Amélioration continue | Analyse des campagnes successives pour faire progresser les pratiques d'année en année. |
