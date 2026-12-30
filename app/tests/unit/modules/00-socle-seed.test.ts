import { describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import {
  agencementVisuel,
  bac,
  campagne,
  consommableSemis,
  culture,
  emplacement,
  emplacementAdapte,
  motifGaspillage,
  plateauSemis,
  tour,
  typeTache,
  valeurCibleEau,
  variete,
} from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { eq } from "drizzle-orm";

describe("Phase 0 — Socle SQLite, migrations et seed idempotent MyFarm Passion", () => {
  it("active PRAGMA foreign_keys = ON et applique les migrations sur :memory:", () => {
    const { sqlite, db, close } = createTestDb();
    try {
      const fkStatus = sqlite.pragma("foreign_keys", { simple: true });
      expect(fkStatus).toBe(1);

      // Vérifie qu'une violation de clé étrangère est rejetée par SQLite
      expect(() =>
        db
          .insert(variete)
          .values({
            nom: "Variété orpheline",
            cultureId: 999999,
          })
          .run(),
      ).toThrow();
    } finally {
      close();
    }
  });

  it("exécute le seed MyFarm Passion de façon strictement idempotente (2 exécutions consécutives)", () => {
    const { db, close } = createTestDb();
    try {
      const firstRun = seedDatabase(db, { anneeCampagne: 2026 });
      const secondRun = seedDatabase(db, { anneeCampagne: 2026 });

      expect(secondRun).toEqual(firstRun);

      // Structure physique exacte MyFarm Passion
      expect(db.select().from(bac).all()).toHaveLength(3);
      expect(db.select().from(tour).all()).toHaveLength(12);
      expect(db.select().from(plateauSemis).all()).toHaveLength(8);

      const allEmplacements = db.select().from(emplacement).all();
      const godets = allEmplacements.filter((e) => e.type === "godet");
      const seaux = allEmplacements.filter((e) => e.type === "seau");
      const alveoles = allEmplacements.filter((e) => e.type === "alvéole");

      expect(godets).toHaveLength(108); // 12 tours × 9 godets
      expect(seaux).toHaveLength(12); // 12 tours × 1 seau (S1..S12)
      expect(alveoles).toHaveLength(192); // 8 plateaux × 24 alvéoles

      // Référentiels métier
      expect(db.select().from(culture).all()).toHaveLength(55);
      expect(db.select().from(emplacementAdapte).all().length).toBeGreaterThanOrEqual(
        55,
      );
      expect(db.select().from(valeurCibleEau).all()).toHaveLength(5);
      expect(db.select().from(consommableSemis).all()).toHaveLength(2);
      expect(db.select().from(typeTache).all().length).toBeGreaterThanOrEqual(10);
      expect(db.select().from(motifGaspillage).all().length).toBeGreaterThanOrEqual(5);
      expect(db.select().from(campagne).all()).toHaveLength(1);

      // Agencement visuel par défaut : 12 tours + 3 bacs + 1 bassin = 16 éléments
      expect(db.select().from(agencementVisuel).all()).toHaveLength(16);

      // Vérifie les 2 consommables exacts
      const easyplug = db
        .select()
        .from(consommableSemis)
        .where(eq(consommableSemis.type, "easyplug"))
        .get();
      expect(easyplug).toMatchObject({
        type: "easyplug",
        stock: 200,
        seuilAlerte: 50,
      });

      const plateauConso = db
        .select()
        .from(consommableSemis)
        .where(eq(consommableSemis.type, "plateau"))
        .get();
      expect(plateauConso).toMatchObject({
        type: "plateau",
        stock: 8,
        seuilAlerte: 2,
      });

      // Vérifie les 5 cibles d'eau exactes
      const cibles = new Map(
        db
          .select()
          .from(valeurCibleEau)
          .all()
          .map((c) => [c.parametre, c]),
      );
      expect(cibles.get("NO3")).toMatchObject({
        valeurMin: 25,
        valeurMax: 100,
        unite: "mg/L",
      });
      expect(cibles.get("pH")).toMatchObject({
        valeurMin: 6.5,
        valeurMax: 7,
      });
      expect(cibles.get("température")).toMatchObject({
        valeurMin: null,
        valeurMax: 30,
        unite: "°C",
      });
      expect(cibles.get("KH")).toMatchObject({
        valeurMin: 60,
        valeurMax: null,
        unite: "mg/L",
      });
      expect(cibles.get("NO2")).toMatchObject({
        valeurMin: 0,
        valeurMax: 0,
        unite: "mg/L",
      });
    } finally {
      close();
    }
  });

  it("peuple des données de démonstration sans doublon en mode --demo", () => {
    const { db, close } = createTestDb();
    try {
      seedDatabase(db, { demo: true, anneeCampagne: 2026 });
      const nbVarietes1 = db.select().from(variete).all().length;

      seedDatabase(db, { demo: true, anneeCampagne: 2026 });
      const nbVarietes2 = db.select().from(variete).all().length;

      expect(nbVarietes1).toBe(5);
      expect(nbVarietes2).toBe(5);
      expect(db.select().from(culture).all()).toHaveLength(55);
    } finally {
      close();
    }
  });
});
