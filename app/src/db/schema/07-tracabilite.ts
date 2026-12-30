import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { checkIn, TYPES_OPERATION, type TypeOperation } from "./00-enums";

export const journalOperations = sqliteTable(
  "journal_operations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    typeOperation: text("type_operation").$type<TypeOperation>().notNull(),
    details: text("details"),
    resultat: text("resultat"),
    operationSource: text("operation_source"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_journal_operations_date").on(table.date),
    index("idx_journal_operations_type").on(table.typeOperation),
    check(
      "chk_journal_type_operation",
      checkIn("type_operation", TYPES_OPERATION),
    ),
  ],
);

export const campagne = sqliteTable("campagne", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nom: text("nom").notNull().unique(),
  dateDebut: text("date_debut").notNull(),
  dateFin: text("date_fin").notNull(),
});
