import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import {
  checkIn,
  CIBLES_TACHE,
  PARAMETRES_EAU,
  STATUTS_TACHE,
  TYPES_TEST_EAU,
  type CibleTache,
  type ParametreEau,
  type StatutTache,
  type TypeTestEau,
} from "./00-enums";
import { groupePlants, plant } from "./03-plants";

export const typeTache = sqliteTable("type_tache", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nom: text("nom").notNull().unique(),
});

export const tache = sqliteTable(
  "tache",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    typeId: integer("type_id")
      .notNull()
      .references(() => typeTache.id, { onDelete: "restrict" }),
    cible: text("cible").$type<CibleTache>().notNull(),
    ciblePlantId: integer("cible_plant_id").references(() => plant.id, {
      onDelete: "cascade",
    }),
    cibleGroupeId: integer("cible_groupe_id").references(() => groupePlants.id, {
      onDelete: "cascade",
    }),
    datePrevue: text("date_prevue").notNull(),
    statut: text("statut").$type<StatutTache>().notNull(),
    dateRealisation: text("date_realisation"),
    observations: text("observations"),
    recurrente: integer("recurrente", { mode: "boolean" })
      .notNull()
      .default(false),
    frequence: text("frequence"),
  },
  (table) => [
    index("idx_tache_type_id").on(table.typeId),
    index("idx_tache_date_prevue").on(table.datePrevue),
    index("idx_tache_statut").on(table.statut),
    index("idx_tache_cible_plant_id").on(table.ciblePlantId),
    index("idx_tache_cible_groupe_id").on(table.cibleGroupeId),
    check("chk_tache_cible", checkIn("cible", CIBLES_TACHE)),
    check("chk_tache_statut", checkIn("statut", STATUTS_TACHE)),
  ],
);

export const reglageDistributeur = sqliteTable(
  "reglage_distributeur",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    valeur: real("valeur").notNull(),
  },
  (table) => [index("idx_reglage_distributeur_date").on(table.date)],
);

export const distributionAlimentation = sqliteTable(
  "distribution_alimentation",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    quantiteChargee: real("quantite_chargee").notNull(),
    quantiteDistribuee: real("quantite_distribuee"),
    reglageId: integer("reglage_id").references(() => reglageDistributeur.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("idx_distribution_alimentation_date").on(table.date),
    index("idx_distribution_alimentation_reglage_id").on(table.reglageId),
  ],
);

export const apportSelsMineraux = sqliteTable(
  "apport_sels_mineraux",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    quantiteK: real("quantite_k").notNull(),
    quantiteMg: real("quantite_mg").notNull(),
    quantiteFe: real("quantite_fe").notNull(),
  },
  (table) => [index("idx_apport_sels_mineraux_date").on(table.date)],
);

export const mesureEau = sqliteTable(
  "mesure_eau",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    parametre: text("parametre").$type<ParametreEau>().notNull(),
    valeur: real("valeur").notNull(),
    typeTest: text("type_test").$type<TypeTestEau>().notNull(),
  },
  (table) => [
    index("idx_mesure_eau_date").on(table.date),
    index("idx_mesure_eau_parametre").on(table.parametre),
    check("chk_mesure_eau_parametre", checkIn("parametre", PARAMETRES_EAU)),
    check("chk_mesure_eau_type_test", checkIn("type_test", TYPES_TEST_EAU)),
  ],
);

export const valeurCibleEau = sqliteTable(
  "valeur_cible_eau",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    parametre: text("parametre").$type<ParametreEau>().notNull().unique(),
    valeurMin: real("valeur_min"),
    valeurMax: real("valeur_max"),
    unite: text("unite"),
  },
  () => [
    check("chk_valeur_cible_parametre", checkIn("parametre", PARAMETRES_EAU)),
  ],
);
