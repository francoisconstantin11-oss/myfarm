import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import {
  checkIn,
  ETATS_PLANT,
  ORIGINES_PLANT,
  type EtatPlant,
  type OriginePlant,
} from "./00-enums";
import { fournisseur, lotGraines, variete } from "./01-cultures-semences";
import { emplacement } from "./02-emplacements";

export const plant = sqliteTable(
  "plant",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    origine: text("origine").$type<OriginePlant>().notNull(),
    lotGrainesId: integer("lot_graines_id").references(
      (): AnySQLiteColumn => lotGraines.id,
      { onDelete: "restrict" },
    ),
    dateSemis: text("date_semis"),
    nombreGraines: integer("nombre_graines"),
    fournisseurId: integer("fournisseur_id").references(() => fournisseur.id, {
      onDelete: "restrict",
    }),
    referenceFournisseur: text("reference_fournisseur"),
    dateAchat: text("date_achat"),
    emplacementId: integer("emplacement_id")
      .notNull()
      .references(() => emplacement.id, { onDelete: "restrict" }),
    etat: text("etat").$type<EtatPlant>().notNull(),
    productionGraines: integer("production_graines", { mode: "boolean" })
      .notNull()
      .default(false),
    dateCibleGermination: text("date_cible_germination"),
    dateCibleRecolte: text("date_cible_recolte"),
    dateArrachage: text("date_arrachage"),
  },
  (table) => [
    index("idx_plant_variete_id").on(table.varieteId),
    index("idx_plant_emplacement_id").on(table.emplacementId),
    index("idx_plant_etat").on(table.etat),
    index("idx_plant_lot_graines_id").on(table.lotGrainesId),
    check("chk_plant_origine", checkIn("origine", ORIGINES_PLANT)),
    check("chk_plant_etat", checkIn("etat", ETATS_PLANT)),
  ],
);

export const historiqueEtatPlant = sqliteTable(
  "historique_etat_plant",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plantId: integer("plant_id")
      .notNull()
      .references(() => plant.id, { onDelete: "cascade" }),
    etat: text("etat").$type<EtatPlant>().notNull(),
    date: text("date").notNull(),
    ordre: integer("ordre").notNull().default(0),
  },
  (table) => [
    index("idx_historique_etat_plant_plant_id").on(table.plantId),
    index("idx_historique_etat_plant_date").on(table.date),
    check("chk_hist_plant_etat", checkIn("etat", ETATS_PLANT)),
  ],
);

export const groupePlants = sqliteTable(
  "groupe_plants",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    emplacementId: integer("emplacement_id")
      .notNull()
      .references(() => emplacement.id, { onDelete: "restrict" }),
    lotGrainesId: integer("lot_graines_id")
      .notNull()
      .references((): AnySQLiteColumn => lotGraines.id, {
        onDelete: "restrict",
      }),
    nombreGraines: integer("nombre_graines").notNull(),
    dateSemis: text("date_semis").notNull(),
    etat: text("etat").$type<EtatPlant>().notNull(),
    dateCibleGermination: text("date_cible_germination"),
    dateCibleRecolte: text("date_cible_recolte"),
    dateArrachage: text("date_arrachage"),
  },
  (table) => [
    index("idx_groupe_plants_variete_id").on(table.varieteId),
    index("idx_groupe_plants_emplacement_id").on(table.emplacementId),
    index("idx_groupe_plants_etat").on(table.etat),
    index("idx_groupe_plants_lot_graines_id").on(table.lotGrainesId),
    check("chk_groupe_etat", checkIn("etat", ETATS_PLANT)),
  ],
);

export const historiqueEtatGroupe = sqliteTable(
  "historique_etat_groupe",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    groupeId: integer("groupe_id")
      .notNull()
      .references(() => groupePlants.id, { onDelete: "cascade" }),
    etat: text("etat").$type<EtatPlant>().notNull(),
    date: text("date").notNull(),
    ordre: integer("ordre").notNull().default(0),
  },
  (table) => [
    index("idx_historique_etat_groupe_groupe_id").on(table.groupeId),
    index("idx_historique_etat_groupe_date").on(table.date),
    check("chk_hist_groupe_etat", checkIn("etat", ETATS_PLANT)),
  ],
);

export const mouvement = sqliteTable(
  "mouvement",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plantId: integer("plant_id")
      .notNull()
      .references(() => plant.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    emplacementOrigineId: integer("emplacement_origine_id")
      .notNull()
      .references(() => emplacement.id, { onDelete: "restrict" }),
    emplacementDestinationId: integer("emplacement_destination_id")
      .notNull()
      .references(() => emplacement.id, { onDelete: "restrict" }),
  },
  (table) => [
    index("idx_mouvement_plant_id").on(table.plantId),
    index("idx_mouvement_date").on(table.date),
    index("idx_mouvement_origine_id").on(table.emplacementOrigineId),
    index("idx_mouvement_destination_id").on(table.emplacementDestinationId),
  ],
);
