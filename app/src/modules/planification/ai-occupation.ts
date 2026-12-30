import type { StatutValidation } from "@/db/schema/00-enums";
import type { AffectationOccupationRecord } from "./queries";

export interface ResultatCalculPlanOccupationIA {
  planId: number;
  statutValidation: StatutValidation;
  affectations: AffectationOccupationRecord[];
  justification: string;
  avertissements: string[];
  providerUsed: string;
}
