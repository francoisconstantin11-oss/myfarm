import type { AffectationOccupationEnrichie } from "./queries";

export interface ProlongerOccupationResult {
  planOccupationId: number;
  ancienneDateFin: string;
  nouvelleDateFin: string;
  affectation: AffectationOccupationEnrichie;
  conflitsSuccesseurs: AffectationOccupationEnrichie[];
}
