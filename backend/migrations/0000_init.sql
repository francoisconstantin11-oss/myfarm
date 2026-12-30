CREATE TABLE `association_symbiotique` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`culture_a_id` integer NOT NULL,
	`culture_b_id` integer NOT NULL,
	`benefice` text,
	FOREIGN KEY (`culture_a_id`) REFERENCES `culture`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`culture_b_id`) REFERENCES `culture`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_association_culture_a_id` ON `association_symbiotique` (`culture_a_id`);--> statement-breakpoint
CREATE INDEX `idx_association_culture_b_id` ON `association_symbiotique` (`culture_b_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_association_paire` ON `association_symbiotique` (`culture_a_id`,`culture_b_id`);--> statement-breakpoint
CREATE TABLE `consommable_semis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL,
	`seuil_alerte` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "chk_consommable_type" CHECK("type" IN ('easyplug', 'plateau'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consommable_semis_type_unique` ON `consommable_semis` (`type`);--> statement-breakpoint
CREATE TABLE `culture` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL,
	`unite_recolte` text NOT NULL,
	CONSTRAINT "chk_culture_unite_recolte" CHECK("unite_recolte" IN ('g', 'kg', 'pièce'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `culture_nom_unique` ON `culture` (`nom`);--> statement-breakpoint
CREATE TABLE `emplacement_adapte` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`culture_id` integer NOT NULL,
	`type_emplacement` text NOT NULL,
	`preference` integer NOT NULL,
	FOREIGN KEY (`culture_id`) REFERENCES `culture`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_emplacement_adapte_type" CHECK("type_emplacement" IN ('godet', 'seau', 'zone de bac'))
);
--> statement-breakpoint
CREATE INDEX `idx_emplacement_adapte_culture_id` ON `emplacement_adapte` (`culture_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_emplacement_adapte_culture_type` ON `emplacement_adapte` (`culture_id`,`type_emplacement`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_emplacement_adapte_culture_pref` ON `emplacement_adapte` (`culture_id`,`preference`);--> statement-breakpoint
CREATE TABLE `fournisseur` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fournisseur_nom_unique` ON `fournisseur` (`nom`);--> statement-breakpoint
CREATE TABLE `lot_graines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variete_id` integer NOT NULL,
	`type_semence` text NOT NULL,
	`origine` text NOT NULL,
	`fournisseur_id` integer,
	`reference_fournisseur` text,
	`date_achat` text,
	`plant_production_id` integer,
	`date_recolte_graines` text,
	`quantite_initiale` real NOT NULL,
	`unite` text NOT NULL,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`fournisseur_id`) REFERENCES `fournisseur`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`plant_production_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_lot_type_semence" CHECK("type_semence" IN ('fertile', 'hybride F1')),
	CONSTRAINT "chk_lot_origine" CHECK("origine" IN ('achat', 'production interne')),
	CONSTRAINT "chk_lot_unite" CHECK("unite" IN ('graines', 'grammes'))
);
--> statement-breakpoint
CREATE INDEX `idx_lot_graines_variete_id` ON `lot_graines` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_lot_graines_fournisseur_id` ON `lot_graines` (`fournisseur_id`);--> statement-breakpoint
CREATE INDEX `idx_lot_graines_plant_production_id` ON `lot_graines` (`plant_production_id`);--> statement-breakpoint
CREATE TABLE `variete` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL,
	`culture_id` integer NOT NULL,
	`periode_semis` text,
	`periode_recolte` text,
	`temperature_germination_min` real,
	`temperature_germination_max` real,
	`eclairage_germination` integer,
	`duree_germination_min` integer,
	`duree_germination_max` integer,
	FOREIGN KEY (`culture_id`) REFERENCES `culture`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_variete_culture_id` ON `variete` (`culture_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_variete_culture_nom` ON `variete` (`culture_id`,`nom`);--> statement-breakpoint
CREATE TABLE `bac` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`numero` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bac_numero_unique` ON `bac` (`numero`);--> statement-breakpoint
CREATE TABLE `emplacement` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`tour_id` integer,
	`bac_id` integer,
	`plateau_id` integer,
	`position` integer,
	`nom` text,
	`ordre` integer,
	FOREIGN KEY (`tour_id`) REFERENCES `tour`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bac_id`) REFERENCES `bac`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plateau_id`) REFERENCES `plateau_semis`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_emplacement_type" CHECK("type" IN ('godet', 'seau', 'alvéole', 'zone de bac'))
);
--> statement-breakpoint
CREATE INDEX `idx_emplacement_type` ON `emplacement` (`type`);--> statement-breakpoint
CREATE INDEX `idx_emplacement_tour_id` ON `emplacement` (`tour_id`);--> statement-breakpoint
CREATE INDEX `idx_emplacement_bac_id` ON `emplacement` (`bac_id`);--> statement-breakpoint
CREATE INDEX `idx_emplacement_plateau_id` ON `emplacement` (`plateau_id`);--> statement-breakpoint
CREATE TABLE `placement_plateau` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plateau_id` integer NOT NULL,
	`date` text NOT NULL,
	`lieu` text NOT NULL,
	`exposition` text NOT NULL,
	`statut` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`plateau_id`) REFERENCES `plateau_semis`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_placement_lieu" CHECK("lieu" IN ('serre', 'maison')),
	CONSTRAINT "chk_placement_exposition" CHECK("exposition" IN ('noir', 'lumière')),
	CONSTRAINT "chk_placement_statut" CHECK("statut" IN ('suggéré', 'validé'))
);
--> statement-breakpoint
CREATE INDEX `idx_placement_plateau_plateau_id` ON `placement_plateau` (`plateau_id`);--> statement-breakpoint
CREATE INDEX `idx_placement_plateau_date` ON `placement_plateau` (`date`);--> statement-breakpoint
CREATE TABLE `plateau_semis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`numero` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plateau_semis_numero_unique` ON `plateau_semis` (`numero`);--> statement-breakpoint
CREATE TABLE `tour` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`numero` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_numero_unique` ON `tour` (`numero`);--> statement-breakpoint
CREATE TABLE `groupe_plants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variete_id` integer NOT NULL,
	`emplacement_id` integer NOT NULL,
	`lot_graines_id` integer NOT NULL,
	`nombre_graines` integer NOT NULL,
	`date_semis` text NOT NULL,
	`etat` text NOT NULL,
	`date_cible_germination` text,
	`date_cible_recolte` text,
	`date_arrachage` text,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`lot_graines_id`) REFERENCES `lot_graines`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_groupe_etat" CHECK("etat" IN ('semé', 'germé', 'en croissance', 'récoltable', 'en production de graines', 'arraché'))
);
--> statement-breakpoint
CREATE INDEX `idx_groupe_plants_variete_id` ON `groupe_plants` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_groupe_plants_emplacement_id` ON `groupe_plants` (`emplacement_id`);--> statement-breakpoint
CREATE INDEX `idx_groupe_plants_etat` ON `groupe_plants` (`etat`);--> statement-breakpoint
CREATE INDEX `idx_groupe_plants_lot_graines_id` ON `groupe_plants` (`lot_graines_id`);--> statement-breakpoint
CREATE TABLE `historique_etat_groupe` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`groupe_id` integer NOT NULL,
	`etat` text NOT NULL,
	`date` text NOT NULL,
	`ordre` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`groupe_id`) REFERENCES `groupe_plants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_hist_groupe_etat" CHECK("etat" IN ('semé', 'germé', 'en croissance', 'récoltable', 'en production de graines', 'arraché'))
);
--> statement-breakpoint
CREATE INDEX `idx_historique_etat_groupe_groupe_id` ON `historique_etat_groupe` (`groupe_id`);--> statement-breakpoint
CREATE INDEX `idx_historique_etat_groupe_date` ON `historique_etat_groupe` (`date`);--> statement-breakpoint
CREATE TABLE `historique_etat_plant` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plant_id` integer NOT NULL,
	`etat` text NOT NULL,
	`date` text NOT NULL,
	`ordre` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`plant_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_hist_plant_etat" CHECK("etat" IN ('semé', 'germé', 'en croissance', 'récoltable', 'en production de graines', 'arraché'))
);
--> statement-breakpoint
CREATE INDEX `idx_historique_etat_plant_plant_id` ON `historique_etat_plant` (`plant_id`);--> statement-breakpoint
CREATE INDEX `idx_historique_etat_plant_date` ON `historique_etat_plant` (`date`);--> statement-breakpoint
CREATE TABLE `mouvement` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plant_id` integer NOT NULL,
	`date` text NOT NULL,
	`emplacement_origine_id` integer NOT NULL,
	`emplacement_destination_id` integer NOT NULL,
	FOREIGN KEY (`plant_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`emplacement_origine_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_destination_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_mouvement_plant_id` ON `mouvement` (`plant_id`);--> statement-breakpoint
CREATE INDEX `idx_mouvement_date` ON `mouvement` (`date`);--> statement-breakpoint
CREATE INDEX `idx_mouvement_origine_id` ON `mouvement` (`emplacement_origine_id`);--> statement-breakpoint
CREATE INDEX `idx_mouvement_destination_id` ON `mouvement` (`emplacement_destination_id`);--> statement-breakpoint
CREATE TABLE `plant` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variete_id` integer NOT NULL,
	`origine` text NOT NULL,
	`lot_graines_id` integer,
	`date_semis` text,
	`nombre_graines` integer,
	`fournisseur_id` integer,
	`reference_fournisseur` text,
	`date_achat` text,
	`emplacement_id` integer NOT NULL,
	`etat` text NOT NULL,
	`production_graines` integer DEFAULT false NOT NULL,
	`date_cible_germination` text,
	`date_cible_recolte` text,
	`date_arrachage` text,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`lot_graines_id`) REFERENCES `lot_graines`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`fournisseur_id`) REFERENCES `fournisseur`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_plant_origine" CHECK("origine" IN ('semis', 'achat')),
	CONSTRAINT "chk_plant_etat" CHECK("etat" IN ('semé', 'germé', 'en croissance', 'récoltable', 'en production de graines', 'arraché'))
);
--> statement-breakpoint
CREATE INDEX `idx_plant_variete_id` ON `plant` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_plant_emplacement_id` ON `plant` (`emplacement_id`);--> statement-breakpoint
CREATE INDEX `idx_plant_etat` ON `plant` (`etat`);--> statement-breakpoint
CREATE INDEX `idx_plant_lot_graines_id` ON `plant` (`lot_graines_id`);--> statement-breakpoint
CREATE TABLE `gaspillage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`variete_id` integer NOT NULL,
	`quantite` real NOT NULL,
	`motif_id` integer NOT NULL,
	`plant_id` integer,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`motif_id`) REFERENCES `motif_gaspillage`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`plant_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_gaspillage_date` ON `gaspillage` (`date`);--> statement-breakpoint
CREATE INDEX `idx_gaspillage_variete_id` ON `gaspillage` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_gaspillage_motif_id` ON `gaspillage` (`motif_id`);--> statement-breakpoint
CREATE INDEX `idx_gaspillage_plant_id` ON `gaspillage` (`plant_id`);--> statement-breakpoint
CREATE TABLE `motif_gaspillage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `motif_gaspillage_nom_unique` ON `motif_gaspillage` (`nom`);--> statement-breakpoint
CREATE TABLE `recolte` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plant_id` integer,
	`groupe_id` integer,
	`date` text NOT NULL,
	`quantite` real NOT NULL,
	`type` text NOT NULL,
	FOREIGN KEY (`plant_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`groupe_id`) REFERENCES `groupe_plants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_recolte_type" CHECK("type" IN ('unique', 'successive')),
	CONSTRAINT "chk_recolte_cible_xor" CHECK(("plant_id" IS NOT NULL AND "groupe_id" IS NULL) OR ("plant_id" IS NULL AND "groupe_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `idx_recolte_plant_id` ON `recolte` (`plant_id`);--> statement-breakpoint
CREATE INDEX `idx_recolte_groupe_id` ON `recolte` (`groupe_id`);--> statement-breakpoint
CREATE INDEX `idx_recolte_date` ON `recolte` (`date`);--> statement-breakpoint
CREATE TABLE `apport_sels_mineraux` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`quantite_k` real NOT NULL,
	`quantite_mg` real NOT NULL,
	`quantite_fe` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_apport_sels_mineraux_date` ON `apport_sels_mineraux` (`date`);--> statement-breakpoint
CREATE TABLE `distribution_alimentation` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`quantite_chargee` real NOT NULL,
	`quantite_distribuee` real,
	`reglage_id` integer,
	FOREIGN KEY (`reglage_id`) REFERENCES `reglage_distributeur`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_distribution_alimentation_date` ON `distribution_alimentation` (`date`);--> statement-breakpoint
CREATE INDEX `idx_distribution_alimentation_reglage_id` ON `distribution_alimentation` (`reglage_id`);--> statement-breakpoint
CREATE TABLE `mesure_eau` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`parametre` text NOT NULL,
	`valeur` real NOT NULL,
	`type_test` text NOT NULL,
	CONSTRAINT "chk_mesure_eau_parametre" CHECK("parametre" IN ('NO3', 'pH', 'température', 'KH', 'NO2')),
	CONSTRAINT "chk_mesure_eau_type_test" CHECK("type_test" IN ('bandelette', 'goutte', 'numérique'))
);
--> statement-breakpoint
CREATE INDEX `idx_mesure_eau_date` ON `mesure_eau` (`date`);--> statement-breakpoint
CREATE INDEX `idx_mesure_eau_parametre` ON `mesure_eau` (`parametre`);--> statement-breakpoint
CREATE TABLE `reglage_distributeur` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`valeur` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_reglage_distributeur_date` ON `reglage_distributeur` (`date`);--> statement-breakpoint
CREATE TABLE `tache` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type_id` integer NOT NULL,
	`cible` text NOT NULL,
	`cible_plant_id` integer,
	`cible_groupe_id` integer,
	`date_prevue` text NOT NULL,
	`statut` text NOT NULL,
	`date_realisation` text,
	`observations` text,
	`recurrente` integer DEFAULT false NOT NULL,
	`frequence` text,
	FOREIGN KEY (`type_id`) REFERENCES `type_tache`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`cible_plant_id`) REFERENCES `plant`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cible_groupe_id`) REFERENCES `groupe_plants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_tache_cible" CHECK("cible" IN ('plant', 'groupe', 'système')),
	CONSTRAINT "chk_tache_statut" CHECK("statut" IN ('à faire', 'faite', 'annulée'))
);
--> statement-breakpoint
CREATE INDEX `idx_tache_type_id` ON `tache` (`type_id`);--> statement-breakpoint
CREATE INDEX `idx_tache_date_prevue` ON `tache` (`date_prevue`);--> statement-breakpoint
CREATE INDEX `idx_tache_statut` ON `tache` (`statut`);--> statement-breakpoint
CREATE INDEX `idx_tache_cible_plant_id` ON `tache` (`cible_plant_id`);--> statement-breakpoint
CREATE INDEX `idx_tache_cible_groupe_id` ON `tache` (`cible_groupe_id`);--> statement-breakpoint
CREATE TABLE `type_tache` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `type_tache_nom_unique` ON `type_tache` (`nom`);--> statement-breakpoint
CREATE TABLE `valeur_cible_eau` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`parametre` text NOT NULL,
	`valeur_min` real,
	`valeur_max` real,
	`unite` text,
	CONSTRAINT "chk_valeur_cible_parametre" CHECK("parametre" IN ('NO3', 'pH', 'température', 'KH', 'NO2'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `valeur_cible_eau_parametre_unique` ON `valeur_cible_eau` (`parametre`);--> statement-breakpoint
CREATE TABLE `affectation_occupation` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plan_occupation_id` integer NOT NULL,
	`variete_id` integer NOT NULL,
	`emplacement_id` integer NOT NULL,
	`date_debut` text NOT NULL,
	`date_fin` text NOT NULL,
	`justification` text,
	FOREIGN KEY (`plan_occupation_id`) REFERENCES `plan_occupation`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_affectation_occupation_plan_id` ON `affectation_occupation` (`plan_occupation_id`);--> statement-breakpoint
CREATE INDEX `idx_affectation_occupation_variete_id` ON `affectation_occupation` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_affectation_occupation_emplacement_id` ON `affectation_occupation` (`emplacement_id`);--> statement-breakpoint
CREATE TABLE `instruction_occupation` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plan_occupation_id` integer NOT NULL,
	`variete_id` integer NOT NULL,
	`emplacement_impose_id` integer,
	`quantite_cible` integer NOT NULL,
	`date_debut` text NOT NULL,
	`date_fin` text NOT NULL,
	FOREIGN KEY (`plan_occupation_id`) REFERENCES `plan_occupation`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_impose_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_instruction_occupation_plan_id` ON `instruction_occupation` (`plan_occupation_id`);--> statement-breakpoint
CREATE INDEX `idx_instruction_occupation_variete_id` ON `instruction_occupation` (`variete_id`);--> statement-breakpoint
CREATE TABLE `plan_occupation` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date_creation` text NOT NULL,
	`instructions_texte` text,
	`statut_validation` text NOT NULL,
	`date_validation` text,
	CONSTRAINT "chk_plan_occupation_statut" CHECK("statut_validation" IN ('en attente', 'validé', 'rejeté'))
);
--> statement-breakpoint
CREATE INDEX `idx_plan_occupation_statut` ON `plan_occupation` (`statut_validation`);--> statement-breakpoint
CREATE INDEX `idx_plan_occupation_date_creation` ON `plan_occupation` (`date_creation`);--> statement-breakpoint
CREATE TABLE `plan_semis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variete_id` integer NOT NULL,
	`date_prevue` text NOT NULL,
	`mode` text NOT NULL,
	`plateau_cible_id` integer,
	`emplacement_cible_id` integer,
	`quantite` integer NOT NULL,
	`date_cible_germination` text,
	`date_cible_recolte` text,
	`statut` text NOT NULL,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`plateau_cible_id`) REFERENCES `plateau_semis`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`emplacement_cible_id`) REFERENCES `emplacement`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_plan_semis_mode" CHECK("mode" IN ('plateau', 'direct')),
	CONSTRAINT "chk_plan_semis_statut" CHECK("statut" IN ('planifié', 'réalisé', 'annulé'))
);
--> statement-breakpoint
CREATE INDEX `idx_plan_semis_variete_id` ON `plan_semis` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_plan_semis_date_prevue` ON `plan_semis` (`date_prevue`);--> statement-breakpoint
CREATE INDEX `idx_plan_semis_statut` ON `plan_semis` (`statut`);--> statement-breakpoint
CREATE INDEX `idx_plan_semis_plateau_cible_id` ON `plan_semis` (`plateau_cible_id`);--> statement-breakpoint
CREATE INDEX `idx_plan_semis_emplacement_cible_id` ON `plan_semis` (`emplacement_cible_id`);--> statement-breakpoint
CREATE TABLE `campagne` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL,
	`date_debut` text NOT NULL,
	`date_fin` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campagne_nom_unique` ON `campagne` (`nom`);--> statement-breakpoint
CREATE TABLE `journal_operations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`type_operation` text NOT NULL,
	`details` text,
	`resultat` text,
	`operation_source` text,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_journal_type_operation" CHECK("type_operation" IN ('semis', 'germination', 'déplacement', 'repiquage', 'récolte', 'arrachage', 'production de graines', 'achat', 'maintenance', 'distribution d''alimentation', 'apport de sels minéraux', 'mesure d''eau', 'note libre'))
);
--> statement-breakpoint
CREATE INDEX `idx_journal_operations_date` ON `journal_operations` (`date`);--> statement-breakpoint
CREATE INDEX `idx_journal_operations_type` ON `journal_operations` (`type_operation`);--> statement-breakpoint
CREATE TABLE `achat_a_realiser` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`variete_id` integer NOT NULL,
	`quantite` real NOT NULL,
	`unite` text NOT NULL,
	`date_cible` text NOT NULL,
	`origine` text NOT NULL,
	`plan_semis_id` integer,
	`statut` text NOT NULL,
	`fournisseur_id` integer,
	`reference_fournisseur` text,
	`date_achat` text,
	`lot_cree_id` integer,
	FOREIGN KEY (`variete_id`) REFERENCES `variete`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`plan_semis_id`) REFERENCES `plan_semis`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`fournisseur_id`) REFERENCES `fournisseur`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`lot_cree_id`) REFERENCES `lot_graines`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_achat_type" CHECK("type" IN ('plant', 'graine')),
	CONSTRAINT "chk_achat_unite" CHECK("unite" IN ('graines', 'grammes', 'plants')),
	CONSTRAINT "chk_achat_origine" CHECK("origine" IN ('planification', 'manuel')),
	CONSTRAINT "chk_achat_statut" CHECK("statut" IN ('à acheter', 'acheté'))
);
--> statement-breakpoint
CREATE INDEX `idx_achat_statut` ON `achat_a_realiser` (`statut`);--> statement-breakpoint
CREATE INDEX `idx_achat_type` ON `achat_a_realiser` (`type`);--> statement-breakpoint
CREATE INDEX `idx_achat_date_cible` ON `achat_a_realiser` (`date_cible`);--> statement-breakpoint
CREATE INDEX `idx_achat_variete_id` ON `achat_a_realiser` (`variete_id`);--> statement-breakpoint
CREATE INDEX `idx_achat_plan_semis_id` ON `achat_a_realiser` (`plan_semis_id`);--> statement-breakpoint
CREATE TABLE `agencement_visuel` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type_element` text NOT NULL,
	`code_element` text NOT NULL,
	`tour_id` integer,
	`bac_id` integer,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`largeur` real NOT NULL,
	`hauteur` real NOT NULL,
	`orientation` real DEFAULT 0 NOT NULL,
	`label` text,
	FOREIGN KEY (`tour_id`) REFERENCES `tour`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bac_id`) REFERENCES `bac`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_agencement_type_element" CHECK("type_element" IN ('tour', 'bac', 'bassin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agencement_visuel_code_element_unique` ON `agencement_visuel` (`code_element`);--> statement-breakpoint
CREATE INDEX `idx_agencement_visuel_type` ON `agencement_visuel` (`type_element`);--> statement-breakpoint
CREATE INDEX `idx_agencement_visuel_tour_id` ON `agencement_visuel` (`tour_id`);--> statement-breakpoint
CREATE INDEX `idx_agencement_visuel_bac_id` ON `agencement_visuel` (`bac_id`);