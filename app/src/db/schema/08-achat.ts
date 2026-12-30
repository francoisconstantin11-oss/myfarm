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
  ORIGINES_ACHAT,
  STATUTS_ACHAT,
  TYPES_ACHAT,
  UNITES_ACHAT,
  type OrigineAchat,
  type StatutAchat,
  type TypeAchat,
  type UniteAchat,
} from "./00-enums";
import { fournisseur, lotGraines, variete } from "./01-cultures-semences";
import { planSemis } from "./06-planification";

export const achatARealiser = sqliteTable(
  "achat_a_realiser",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<TypeAchat>().notNull(),
    varieteId: integer("variete_id")
      .notNull()
      .references(() => variete.id, { onDelete: "restrict" }),
    quantite: real("quantite").notNull(),
    unite: text("unite").$type<UniteAchat>().notNull(),
    dateCible: text("date_cible").notNull(),
    origine: text("origine").$type<OrigineAchat>().notNull(),
    planSemisId: integer("plan_semis_id").references(() => planSemis.id, {
      onDelete: "set null",
    }),
    statut: text("statut").$type<StatutAchat>().notNull(),
    fournisseurId: integer("fournisseur_id").references(() => fournisseur.id, {
      onDelete: "restrict",
    }),
    referenceFournisseur: text("reference_fournisseur"),
    dateAchat: text("date_achat"),
    lotCreeId: integer("lot_cree_id").references(() => lotGraines.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("idx_achat_statut").on(table.statut),
    index("idx_achat_type").on(table.type),
    index("idx_achat_date_cible").on(table.dateCible),
    index("idx_achat_variete_id").on(table.varieteId),
    index("idx_achat_plan_semis_id").on(table.planSemisId),
    check("chk_achat_type", checkIn("type", TYPES_ACHAT)),
    check("chk_achat_unite", checkIn("unite", UNITES_ACHAT)),
    check("chk_achat_origine", checkIn("origine", ORIGINES_ACHAT)),
    check("chk_achat_statut", checkIn("statut", STATUTS_ACHAT)),
  ],
);
