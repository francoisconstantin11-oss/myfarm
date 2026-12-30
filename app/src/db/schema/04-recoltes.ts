import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { checkIn, TYPES_RECOLTE, type TypeRecolte } from "./00-enums";
import { variete } from "./01-cultures-semences";
import { groupePlants, plant } from "./03-plants";

export const motifGaspillage = sqliteTable("motif_gaspillage", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nom: text("nom").notNull().unique(),
});

export const recolte = sqliteTable(
  "recolte",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plantId: integer("plant_id").references(() => plant.id, {
      onDelete: "restrict",
    }),
    groupeId: integer("groupe_id").references(() => groupePlants.id, {
      onDelete: "restrict",
    }),
    date: text("date").notNull(),
    quantite: real("quantite").notNull(),
    type: text("type").$type<TypeRecolte>().notNull(),
  },
  (table) => [
    index("idx_recolte_plant_id").on(table.plantId),
    index("idx_recolte_groupe_id").on(table.groupeId),
    index("idx_recolte_date").on(table.date),
    check("chk_recolte_type", checkIn("type", TYPES_RECOLTE)),
    check(
      "chk_recolte_cible_xor",
      sql`("plant_id" IS NOT NULL AND "groupe_id" IS NULL) OR ("plant_id" IS NULL AND "groupe_id" IS NOT NULL)`,
    ),
  ],
);

export const gaspillage = sqliteTable(
  "gaspillage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    quantite: real("quantite").notNull(),
    motifId: integer("motif_id")
      .notNull()
      .references(() => motifGaspillage.id, { onDelete: "restrict" }),
    plantId: integer("plant_id").references(() => plant.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("idx_gaspillage_date").on(table.date),
    index("idx_gaspillage_variete_id").on(table.varieteId),
    index("idx_gaspillage_motif_id").on(table.motifId),
    index("idx_gaspillage_plant_id").on(table.plantId),
  ],
);
