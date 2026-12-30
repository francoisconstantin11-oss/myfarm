export * from "./00-enums";
export * from "./01-cultures-semences";
export * from "./02-emplacements";
export * from "./03-plants";
export * from "./04-recoltes";
export * from "./05-taches";
export * from "./06-planification";
export * from "./07-tracabilite";
export * from "./08-achat";
export * from "./09-agencement";

import * as culturesSemences from "./01-cultures-semences";
import * as emplacements from "./02-emplacements";
import * as plants from "./03-plants";
import * as recoltes from "./04-recoltes";
import * as taches from "./05-taches";
import * as planification from "./06-planification";
import * as tracabilite from "./07-tracabilite";
import * as achat from "./08-achat";
import * as agencement from "./09-agencement";

export const schema = {
  ...culturesSemences,
  ...emplacements,
  ...plants,
  ...recoltes,
  ...taches,
  ...planification,
  ...tracabilite,
  ...achat,
  ...agencement,
};

export type AppSchema = typeof schema;
