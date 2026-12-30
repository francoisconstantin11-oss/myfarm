import type { LotGrainesRecord } from "@/modules/cultures-semences/queries";
import type { PlantRecord } from "@/modules/plants/queries";
import type { AchatEnrichi } from "./queries";

export interface EnregistrerAchatRealiseResult {
  achat: AchatEnrichi;
  lotCree?: LotGrainesRecord;
  plantsCrees?: PlantRecord[];
}
