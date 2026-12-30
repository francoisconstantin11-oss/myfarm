import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import {
  checkIn,
  MODES_SEMIS,
  STATUTS_PLAN_SEMIS,
  STATUTS_VALIDATION,
  type ModeSemis,
  type StatutPlanSemis,
  type StatutValidation,
} from "./00-enums";
import { variete } from "./01-cultures-semences";
import { emplacement, plateauSemis } from "./02-emplacements";

export const planSemis = sqliteTable(
  "plan_semis",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    datePrevue: text("date_prevue").notNull(),
    mode: text("mode").$type<ModeSemis>().notNull(),
    plateauCibleId: integer("plateau_cible_id").references(
      () => plateauSemis.id,
      { onDelete: "restrict" },
    ),
    emplacementCibleId: integer("emplacement_cible_id").references(
      () => emplacement.id,
      { onDelete: "restrict" },
    ),
    quantite: integer("quantite").notNull(),
    dateCibleGermination: text("date_cible_germination"),
    dateCibleRecolte: text("date_cible_recolte"),
    statut: text("statut").$type<StatutPlanSemis>().notNull(),
  },
  (table) => [
    index("idx_plan_semis_variete_id").on(table.varieteId),
    index("idx_plan_semis_date_prevue").on(table.datePrevue),
    index("idx_plan_semis_statut").on(table.statut),
    index("idx_plan_semis_plateau_cible_id").on(table.plateauCibleId),
    index("idx_plan_semis_emplacement_cible_id").on(table.emplacementCibleId),
    check("chk_plan_semis_mode", checkIn("mode", MODES_SEMIS)),
    check("chk_plan_semis_statut", checkIn("statut", STATUTS_PLAN_SEMIS)),
  ],
);

export const planOccupation = sqliteTable(
  "plan_occupation",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dateCreation: text("date_creation").notNull(),
    instructionsTexte: text("instructions_texte"),
    statutValidation: text("statut_validation")
      .$type<StatutValidation>()
      .notNull(),
    dateValidation: text("date_validation"),
  },
  (table) => [
    index("idx_plan_occupation_statut").on(table.statutValidation),
    index("idx_plan_occupation_date_creation").on(table.dateCreation),
    check(
      "chk_plan_occupation_statut",
      checkIn("statut_validation", STATUTS_VALIDATION),
    ),
  ],
);

export const instructionOccupation = sqliteTable(
  "instruction_occupation",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    planOccupationId: integer("plan_occupation_id")
      .notNull()
      .references(() => planOccupation.id, { onDelete: "cascade" }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    emplacementImposeId: integer("emplacement_impose_id").references(
      () => emplacement.id,
      { onDelete: "restrict" },
    ),
    quantiteCible: integer("quantite_cible").notNull(),
    dateDebut: text("date_debut").notNull(),
    dateFin: text("date_fin").notNull(),
  },
  (table) => [
    index("idx_instruction_occupation_plan_id").on(table.planOccupationId),
    index("idx_instruction_occupation_variete_id").on(table.varieteId),
  ],
);

export const affectationOccupation = sqliteTable(
  "affectation_occupation",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    planOccupationId: integer("plan_occupation_id")
      .notNull()
      .references(() => planOccupation.id, { onDelete: "cascade" }),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    emplacementId: integer("emplacement_id")
      .notNull()
      .references(() => emplacement.id, { onDelete: "restrict" }),
    dateDebut: text("date_debut").notNull(),
    dateFin: text("date_fin").notNull(),
    justification: text("justification"),
  },
  (table) => [
    index("idx_affectation_occupation_plan_id").on(table.planOccupationId),
    index("idx_affectation_occupation_variete_id").on(table.varieteId),
    index("idx_affectation_occupation_emplacement_id").on(table.emplacementId),
  ],
);
