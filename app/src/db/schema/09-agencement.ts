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
  TYPES_ELEMENT_AGENCEMENT,
  type TypeElementAgencement,
} from "./00-enums";
import { bac, tour } from "./02-emplacements";

/**
 * Table technique UI : coordonnées d'affichage sur le plan 2D SVG de la serre.
 * Séparée du modèle métier conceptuel (qui reste sans géométrie).
 */
export const agencementVisuel = sqliteTable(
  "agencement_visuel",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    typeElement: text("type_element").$type<TypeElementAgencement>().notNull(),
    codeElement: text("code_element").notNull().unique(),
    tourId: integer("tour_id").references(() => tour.id, {
      onDelete: "cascade",
    }),
    bacId: integer("bac_id").references(() => bac.id, {
      onDelete: "cascade",
    }),
    x: real("x").notNull(),
    y: real("y").notNull(),
    largeur: real("largeur").notNull(),
    hauteur: real("hauteur").notNull(),
    orientation: real("orientation").notNull().default(0),
    label: text("label"),
  },
  (table) => [
    index("idx_agencement_visuel_type").on(table.typeElement),
    index("idx_agencement_visuel_tour_id").on(table.tourId),
    index("idx_agencement_visuel_bac_id").on(table.bacId),
    check(
      "chk_agencement_type_element",
      checkIn("type_element", TYPES_ELEMENT_AGENCEMENT),
    ),
  ],
);
