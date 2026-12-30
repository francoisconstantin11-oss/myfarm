import { and, asc, eq, gte, lte, type SQL } from "drizzle-orm";
import {
  achatARealiser,
  culture,
  fournisseur,
  lotGraines,
  planSemis,
  variete,
} from "@/db/schema";
import type {
  ModeSemis,
  StatutPlanSemis,
  TypeSemence,
  UniteQuantiteGraines,
  UniteRecolte,
} from "@/db/schema/00-enums";
import type { DbOrTx } from "@/modules/emplacements";
import { NotFoundError } from "@/shared/errors";
import {
  filtrerAchatsSchema,
  type FiltrerAchatsInput,
} from "./schemas";

export type AchatARealiserRecord = typeof achatARealiser.$inferSelect;

export interface AchatPlanSemisResume {
  id: number;
  datePrevue: string;
  mode: ModeSemis;
  quantite: number;
  statut: StatutPlanSemis;
}

export interface AchatLotCreeResume {
  id: number;
  typeSemence: TypeSemence;
  quantiteInitiale: number;
  unite: UniteQuantiteGraines;
  dateAchat: string | null;
  referenceFournisseur: string | null;
}

export interface AchatEnrichi extends AchatARealiserRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  fournisseurNom: string | null;
  planSemis: AchatPlanSemisResume | null;
  lotCree: AchatLotCreeResume | null;
}

function construireSelectEnrichi(dbOrTx: DbOrTx) {
  return dbOrTx
    .select({
      achat: achatARealiser,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      fournisseurNom: fournisseur.nom,
      planSemisIdRef: planSemis.id,
      planSemisDatePrevue: planSemis.datePrevue,
      planSemisMode: planSemis.mode,
      planSemisQuantite: planSemis.quantite,
      planSemisStatut: planSemis.statut,
      lotCreeIdRef: lotGraines.id,
      lotCreeTypeSemence: lotGraines.typeSemence,
      lotCreeQuantiteInitiale: lotGraines.quantiteInitiale,
      lotCreeUnite: lotGraines.unite,
      lotCreeDateAchat: lotGraines.dateAchat,
      lotCreeReferenceFournisseur: lotGraines.referenceFournisseur,
    })
    .from(achatARealiser)
    .innerJoin(variete, eq(achatARealiser.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .leftJoin(fournisseur, eq(achatARealiser.fournisseurId, fournisseur.id))
    .leftJoin(planSemis, eq(achatARealiser.planSemisId, planSemis.id))
    .leftJoin(lotGraines, eq(achatARealiser.lotCreeId, lotGraines.id));
}

type EnrichedRow = ReturnType<
  ReturnType<typeof construireSelectEnrichi>["all"]
>[number];

function mapperRowEnrichie(row: EnrichedRow): AchatEnrichi {
  return {
    ...row.achat,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    fournisseurNom: row.fournisseurNom ?? null,
    planSemis:
      row.planSemisIdRef !== null &&
      row.planSemisDatePrevue !== null &&
      row.planSemisMode !== null &&
      row.planSemisQuantite !== null &&
      row.planSemisStatut !== null
        ? {
            id: row.planSemisIdRef,
            datePrevue: row.planSemisDatePrevue,
            mode: row.planSemisMode,
            quantite: row.planSemisQuantite,
            statut: row.planSemisStatut,
          }
        : null,
    lotCree:
      row.lotCreeIdRef !== null &&
      row.lotCreeTypeSemence !== null &&
      row.lotCreeQuantiteInitiale !== null &&
      row.lotCreeUnite !== null
        ? {
            id: row.lotCreeIdRef,
            typeSemence: row.lotCreeTypeSemence,
            quantiteInitiale: row.lotCreeQuantiteInitiale,
            unite: row.lotCreeUnite,
            dateAchat: row.lotCreeDateAchat ?? null,
            referenceFournisseur: row.lotCreeReferenceFournisseur ?? null,
          }
        : null,
  };
}

// ============================================================================
// F-AC-03 — Consulter les achats à réaliser
// ============================================================================

export function listerAchats(
  dbOrTx: DbOrTx,
  filtresBruts: FiltrerAchatsInput = {},
): AchatEnrichi[] {
  const filtres = filtrerAchatsSchema.parse(filtresBruts);
  const conditions: SQL[] = [];

  if (filtres.statut !== undefined) {
    conditions.push(eq(achatARealiser.statut, filtres.statut));
  }
  if (filtres.type !== undefined) {
    conditions.push(eq(achatARealiser.type, filtres.type));
  }
  if (filtres.origine !== undefined) {
    conditions.push(eq(achatARealiser.origine, filtres.origine));
  }
  if (filtres.varieteId !== undefined) {
    conditions.push(eq(achatARealiser.varieteId, filtres.varieteId));
  }
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(achatARealiser.dateCible, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(achatARealiser.dateCible, filtres.dateFin));
  }

  const baseQuery = construireSelectEnrichi(dbOrTx);
  const rows =
    conditions.length > 0
      ? baseQuery
          .where(and(...conditions))
          .orderBy(asc(achatARealiser.dateCible), asc(achatARealiser.id))
          .all()
      : baseQuery
          .orderBy(asc(achatARealiser.dateCible), asc(achatARealiser.id))
          .all();

  return rows.map(mapperRowEnrichie);
}

export function obtenirAchat(dbOrTx: DbOrTx, id: number): AchatEnrichi {
  const row = construireSelectEnrichi(dbOrTx)
    .where(eq(achatARealiser.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Achat à réaliser introuvable (id=${id}).`);
  }

  return mapperRowEnrichie(row);
}
