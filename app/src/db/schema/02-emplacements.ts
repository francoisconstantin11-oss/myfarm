import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import {
  checkIn,
  EXPOSITIONS,
  LIEUX,
  STATUTS_PLACEMENT,
  TYPES_EMPLACEMENT,
  type Exposition,
  type Lieu,
  type StatutPlacement,
  type TypeEmplacement,
} from "./00-enums";

export const bac = sqliteTable("bac", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  numero: text("numero").notNull().unique(),
});

export const tour = sqliteTable("tour", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  numero: text("numero").notNull().unique(),
});

export const plateauSemis = sqliteTable("plateau_semis", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  numero: text("numero").notNull().unique(),
});

export const emplacement = sqliteTable(
  "emplacement",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<TypeEmplacement>().notNull(),
    tourId: integer("tour_id").references(() => tour.id, {
      onDelete: "cascade",
    }),
    bacId: integer("bac_id").references(() => bac.id, {
      onDelete: "cascade",
    }),
    plateauId: integer("plateau_id").references(() => plateauSemis.id, {
      onDelete: "cascade",
    }),
    position: integer("position"),
    nom: text("nom"),
    ordre: integer("ordre"),
  },
  (table) => [
    index("idx_emplacement_type").on(table.type),
    index("idx_emplacement_tour_id").on(table.tourId),
    index("idx_emplacement_bac_id").on(table.bacId),
    index("idx_emplacement_plateau_id").on(table.plateauId),
    check("chk_emplacement_type", checkIn("type", TYPES_EMPLACEMENT)),
  ],
);

export const placementPlateau = sqliteTable(
  "placement_plateau",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plateauId: integer("plateau_id")
      .notNull()
      .references(() => plateauSemis.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    lieu: text("lieu").$type<Lieu>().notNull(),
    exposition: text("exposition").$type<Exposition>().notNull(),
    statut: text("statut").$type<StatutPlacement>().notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_placement_plateau_plateau_id").on(table.plateauId),
    index("idx_placement_plateau_date").on(table.date),
    check("chk_placement_lieu", checkIn("lieu", LIEUX)),
    check("chk_placement_exposition", checkIn("exposition", EXPOSITIONS)),
    check("chk_placement_statut", checkIn("statut", STATUTS_PLACEMENT)),
  ],
);
