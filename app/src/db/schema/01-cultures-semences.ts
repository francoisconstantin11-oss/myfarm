import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import {
  checkIn,
  ORIGINES_LOT,
  TYPES_CONSOMMABLE,
  TYPES_EMPLACEMENT_ADAPTE,
  TYPES_SEMENCE,
  UNITES_QUANTITE_GRAINES,
  UNITES_RECOLTE,
  type OrigineLot,
  type PlageDeMois,
  type TypeConsommable,
  type TypeEmplacementAdapte,
  type TypeSemence,
  type UniteQuantiteGraines,
  type UniteRecolte,
} from "./00-enums";
import { plant } from "./03-plants";

export const culture = sqliteTable(
  "culture",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nom: text("nom").notNull().unique(),
    uniteRecolte: text("unite_recolte").$type<UniteRecolte>().notNull(),
  },
  () => [check("chk_culture_unite_recolte", checkIn("unite_recolte", UNITES_RECOLTE))],
);

export const variete = sqliteTable(
  "variete",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nom: text("nom").notNull(),
    cultureId: integer("culture_id")
      .notNull()
      .references(() => culture.id, { onDelete: "restrict" }),
    periodeSemis: text("periode_semis", { mode: "json" }).$type<PlageDeMois[]>(),
    periodeRecolte: text("periode_recolte", { mode: "json" }).$type<
      PlageDeMois[]
    >(),
    temperatureGerminationMin: real("temperature_germination_min"),
    temperatureGerminationMax: real("temperature_germination_max"),
    eclairageGermination: integer("eclairage_germination", { mode: "boolean" }),
    dureeGerminationMin: integer("duree_germination_min"),
    dureeGerminationMax: integer("duree_germination_max"),
  },
  (table) => [
    index("idx_variete_culture_id").on(table.cultureId),
    uniqueIndex("uq_variete_culture_nom").on(table.cultureId, table.nom),
  ],
);

export const fournisseur = sqliteTable("fournisseur", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nom: text("nom").notNull().unique(),
});

export const lotGraines = sqliteTable(
  "lot_graines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    typeSemence: text("type_semence").$type<TypeSemence>().notNull(),
    origine: text("origine").$type<OrigineLot>().notNull(),
    fournisseurId: integer("fournisseur_id").references(() => fournisseur.id, {
      onDelete: "restrict",
    }),
    referenceFournisseur: text("reference_fournisseur"),
    dateAchat: text("date_achat"),
    plantProductionId: integer("plant_production_id").references(
      (): AnySQLiteColumn => plant.id,
      { onDelete: "set null" },
    ),
    dateRecolteGraines: text("date_recolte_graines"),
    quantiteInitiale: real("quantite_initiale").notNull(),
    unite: text("unite").$type<UniteQuantiteGraines>().notNull(),
  },
  (table) => [
    index("idx_lot_graines_variete_id").on(table.varieteId),
    index("idx_lot_graines_fournisseur_id").on(table.fournisseurId),
    index("idx_lot_graines_plant_production_id").on(table.plantProductionId),
    check("chk_lot_type_semence", checkIn("type_semence", TYPES_SEMENCE)),
    check("chk_lot_origine", checkIn("origine", ORIGINES_LOT)),
    check("chk_lot_unite", checkIn("unite", UNITES_QUANTITE_GRAINES)),
  ],
);

export const consommableSemis = sqliteTable(
  "consommable_semis",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<TypeConsommable>().notNull().unique(),
    stock: integer("stock").notNull().default(0),
    seuilAlerte: integer("seuil_alerte").notNull().default(0),
  },
  () => [check("chk_consommable_type", checkIn("type", TYPES_CONSOMMABLE))],
);

export const emplacementAdapte = sqliteTable(
  "emplacement_adapte",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cultureId: integer("culture_id")
      .notNull()
      .references(() => culture.id, { onDelete: "cascade" }),
    typeEmplacement: text("type_emplacement")
      .$type<TypeEmplacementAdapte>()
      .notNull(),
    preference: integer("preference").notNull(),
  },
  (table) => [
    index("idx_emplacement_adapte_culture_id").on(table.cultureId),
    uniqueIndex("uq_emplacement_adapte_culture_type").on(
      table.cultureId,
      table.typeEmplacement,
    ),
    uniqueIndex("uq_emplacement_adapte_culture_pref").on(
      table.cultureId,
      table.preference,
    ),
    check(
      "chk_emplacement_adapte_type",
      checkIn("type_emplacement", TYPES_EMPLACEMENT_ADAPTE),
    ),
  ],
);

export const associationSymbiotique = sqliteTable(
  "association_symbiotique",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cultureAId: integer("culture_a_id")
      .notNull()
      .references(() => culture.id, { onDelete: "cascade" }),
    cultureBId: integer("culture_b_id")
      .notNull()
      .references(() => culture.id, { onDelete: "cascade" }),
    benefice: text("benefice"),
  },
  (table) => [
    index("idx_association_culture_a_id").on(table.cultureAId),
    index("idx_association_culture_b_id").on(table.cultureBId),
    uniqueIndex("uq_association_paire").on(table.cultureAId, table.cultureBId),
  ],
);
