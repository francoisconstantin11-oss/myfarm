import React from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { BadgeEtat } from "@/components/ui";
import {
  GreenhouseSvgPlan,
  TourElevationPanel,
  TraysGridView,
  type AgencementVisuelVue,
  type OccupationSerreVue,
  type PlantActifVue,
  type PlateauOccupationVue,
  type TourOccupationVue,
} from "@/components/serre";
import type { EtatVisuelEmplacement } from "@/shared/domain/constants";

afterEach(() => {
  cleanup();
});

function buildSamplePlant(overrides: Partial<PlantActifVue> = {}): PlantActifVue {
  return {
    id: 101,
    emplacementId: 1001,
    etat: "récoltable",
    origine: "semis",
    dateSemis: "2026-03-01",
    dateAchat: null,
    nombreGraines: 2,
    productionGraines: false,
    dateCibleGermination: "2026-03-08",
    dateCibleRecolte: "2026-04-15",
    varieteId: 10,
    varieteNom: "Laitue Batavia",
    cultureId: 1,
    cultureNom: "Laitues",
    uniteRecolte: "pièce",
    eclairageGermination: true,
    temperatureGerminationMin: 12,
    ...overrides,
  };
}

function buildMockOccupation(): OccupationSerreVue {
  let empId = 1000;

  const tours: TourOccupationVue[] = Array.from({ length: 12 }, (_, idx) => {
    const num = idx + 1;
    const tourId = num;
    const godets = Array.from({ length: 9 }, (_, gIdx) => {
      const position = 9 - gIdx;
      const id = ++empId;
      const isT1G1 = num === 1 && position === 1;
      const isT1G2 = num === 1 && position === 2;
      const plantActif = isT1G1
        ? buildSamplePlant({ id: 101, emplacementId: id, etat: "récoltable" })
        : isT1G2
          ? buildSamplePlant({
              id: 102,
              emplacementId: id,
              etat: "en croissance",
              varieteNom: "Basilic Grand Vert",
              cultureNom: "Basilic",
              uniteRecolte: "g",
            })
          : null;

      return {
        id,
        type: "godet" as const,
        tourId,
        position,
        plantActif,
        plantsActifs: plantActif ? [plantActif] : [],
        affectationPlanValide:
          num === 1 && position === 5
            ? {
                id: 501,
                planOccupationId: 1,
                emplacementId: id,
                varieteId: 10,
                varieteNom: "Fraisier Charlotte",
                cultureId: 5,
                cultureNom: "Fraise",
                dateDebut: "2026-04-01",
                dateFin: "2026-09-30",
                justification: "Exposition lumineuse",
              }
            : null,
        affectationsPlanValide:
          num === 1 && position === 5
            ? [
                {
                  id: 501,
                  planOccupationId: 1,
                  emplacementId: id,
                  varieteId: 10,
                  varieteNom: "Fraisier Charlotte",
                  cultureId: 5,
                  cultureNom: "Fraise",
                  dateDebut: "2026-04-01",
                  dateFin: "2026-09-30",
                  justification: "Exposition lumineuse",
                },
              ]
            : [],
      };
    });

    const seauId = ++empId;
    const tomatePlant =
      num === 1
        ? buildSamplePlant({
            id: 103,
            emplacementId: seauId,
            etat: "en croissance",
            varieteNom: "Tomate Cerise Sweet 100",
            cultureNom: "Tomate cerise",
            uniteRecolte: "kg",
          })
        : null;

    return {
      id: tourId,
      numero: `T${num}`,
      godets,
      seau: {
        id: seauId,
        type: "seau",
        tourId,
        nom: `S${num}`,
        plantsActifs: tomatePlant ? [tomatePlant] : [],
        groupesActifs: [],
        affectationPlanValide: null,
        affectationsPlanValide: [],
      },
      nbGodetsOccupes: godets.filter((g) => g.plantActif !== null).length,
      nbGodetsTotal: 9,
    };
  });

  const bacs = [1, 2, 3].map((num) => {
    const z1Id = ++empId;
    const z2Id = ++empId;
    return {
      id: num,
      numero: `B${num}`,
      zones:
        num === 1
          ? [
              {
                id: z1Id,
                type: "zone de bac" as const,
                bacId: num,
                nom: "Zone Ouest",
                ordre: 1,
                plantsActifs: [],
                groupesActifs: [],
                nbOccupants: 0,
                affectationPlanValide: null,
                affectationsPlanValide: [],
              },
              {
                id: z2Id,
                type: "zone de bac" as const,
                bacId: num,
                nom: "Zone Est",
                ordre: 2,
                plantsActifs: [],
                groupesActifs: [],
                nbOccupants: 0,
                affectationPlanValide: null,
                affectationsPlanValide: [],
              },
            ]
          : [],
    };
  });

  const plateaux: PlateauOccupationVue[] = Array.from({ length: 8 }, (_, idx) => {
    const num = idx + 1;
    const plateauId = num;
    const alveoles = Array.from({ length: 24 }, (_, aIdx) => {
      const position = aIdx + 1;
      const id = ++empId;
      const plantActif =
        num === 1 && position === 1
          ? buildSamplePlant({
              id: 201,
              emplacementId: id,
              etat: "semé",
              varieteNom: "Basilic Grand Vert",
              cultureNom: "Basilic",
            })
          : null;
      return {
        id,
        type: "alvéole" as const,
        plateauId,
        position,
        plantActif,
        plantsActifs: plantActif ? [plantActif] : [],
      };
    });

    return {
      id: plateauId,
      numero: `P${num}`,
      statut: num === 1 ? "occupé" : "disponible",
      nbAlveolesOccupees: num === 1 ? 1 : 0,
      nbAlveolesTotal: 24,
      placementCourant:
        num === 1
          ? {
              id: 1,
              plateauId,
              date: "2026-04-10",
              lieu: "maison",
              exposition: "lumière",
              statut: "suggéré",
              createdAt: "2026-04-10T09:00:00.000Z",
            }
          : null,
      historiquePlacements: [],
      suggestionPlacement: {
        lieu: num === 1 ? "maison" : "serre",
        exposition: num === 1 ? "lumière" : "noir",
        motif: "Suggestion automatique de test.",
        nbPlantsActifs: num === 1 ? 1 : 0,
        nbPlantsGermes: 0,
        eclairageRequis: num === 1,
        temperatureMinMax: num === 1 ? 18 : null,
        saisonFroide: false,
      },
      alveoles,
    };
  });

  const agencement: AgencementVisuelVue[] = [
    ...tours.map((t, i) => ({
      id: i + 1,
      typeElement: "tour" as const,
      codeElement: t.numero,
      tourId: t.id,
      bacId: null,
      x: i < 6 ? 60 : 856,
      y: 60 + (i % 6) * 96,
      largeur: 84,
      hauteur: 78,
      orientation: 0,
      label: `Tour ${t.numero}`,
    })),
    ...bacs.map((b, i) => ({
      id: 20 + i,
      typeElement: "bac" as const,
      codeElement: b.numero,
      tourId: null,
      bacId: b.id,
      x: 240,
      y: 80 + i * 135,
      largeur: 520,
      hauteur: 100,
      orientation: 0,
      label: `Bac ${b.numero}`,
    })),
    {
      id: 30,
      typeElement: "bassin",
      codeElement: "BASSIN",
      tourId: null,
      bacId: null,
      x: 240,
      y: 500,
      largeur: 520,
      hauteur: 130,
      orientation: 0,
      label: "Bassin bois 800 L",
    },
  ];

  return {
    tours,
    bacs,
    plateaux,
    bassin: {
      mesures: [
        {
          parametre: "pH",
          derniereMesure: {
            id: 1,
            date: "2026-04-10",
            valeur: 6.8,
            typeTest: "numérique",
          },
          cible: { valeurMin: 6.5, valeurMax: 7.0, unite: "pH" },
          conforme: true,
        },
        {
          parametre: "NO3",
          derniereMesure: {
            id: 2,
            date: "2026-04-10",
            valeur: 50,
            typeTest: "bandelette",
          },
          cible: { valeurMin: 25, valeurMax: 100, unite: "mg/L" },
          conforme: true,
        },
        {
          parametre: "température",
          derniereMesure: {
            id: 3,
            date: "2026-04-10",
            valeur: 21.5,
            typeTest: "numérique",
          },
          cible: { valeurMin: null, valeurMax: 30, unite: "°C" },
          conforme: true,
        },
        {
          parametre: "KH",
          derniereMesure: null,
          cible: { valeurMin: 60, valeurMax: null, unite: "mg/L" },
          conforme: null,
        },
        {
          parametre: "NO2",
          derniereMesure: null,
          cible: { valeurMin: 0, valeurMax: 0, unite: "mg/L" },
          conforme: null,
        },
      ],
      conformeGlobal: true,
      dernierApportSels: null,
      dernierReglageDistributeur: { id: 1, date: "2026-04-10", valeur: 3 },
      derniereDistribution: null,
    },
    agencement,
    stats: {
      totalGodets: 108,
      godetsOccupes: 2,
      plantsRecoltables: 1,
      plateauxDisponibles: 7,
      totalPlateaux: 8,
      totalPlantsActifs: 4,
      totalGroupesActifs: 0,
    },
  };
}

describe("BadgeEtat", () => {
  it("affiche les 6 états du plant ainsi que l'état libre", () => {
    const etats: Array<{ etat: EtatVisuelEmplacement; attendu: string }> = [
      { etat: "libre", attendu: "Libre" },
      { etat: "semé", attendu: "Semé" },
      { etat: "germé", attendu: "Germé" },
      { etat: "en croissance", attendu: "En croissance" },
      { etat: "récoltable", attendu: "Récoltable" },
      { etat: "en production de graines", attendu: "En production de graines" },
      { etat: "arraché", attendu: "Arraché" },
    ];

    render(
      <div>
        {etats.map(({ etat }) => (
          <BadgeEtat key={etat} etat={etat} />
        ))}
      </div>,
    );

    for (const { etat, attendu } of etats) {
      const badge = screen.getByText(attendu).closest("[data-etat]");
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveAttribute("data-etat", etat);
    }
  });
});

describe("GreenhouseSvgPlan", () => {
  it("affiche les 12 tours, les 3 bacs et le bassin 800 L, et déclenche onSelect au clic sur T1", () => {
    const occupation = buildMockOccupation();
    const onSelect = vi.fn();

    render(<GreenhouseSvgPlan occupation={occupation} onSelect={onSelect} />);

    // 12 tours
    for (let i = 1; i <= 12; i++) {
      expect(screen.getByTestId(`svg-tour-T${i}`)).toBeInTheDocument();
    }
    // 3 bacs
    for (let i = 1; i <= 3; i++) {
      expect(screen.getByTestId(`svg-bac-B${i}`)).toBeInTheDocument();
    }
    // Bassin 800 L
    const bassin = screen.getByTestId("svg-bassin");
    expect(bassin).toBeInTheDocument();
    expect(bassin).toHaveTextContent("Bassin bois 800 L");

    // Clic sur T1 -> onSelect({ type: "tour", id: 1 })
    fireEvent.click(screen.getByTestId("svg-tour-T1"));
    expect(onSelect).toHaveBeenCalledWith({ type: "tour", id: 1 });

    // Clic sur B1 -> onSelect({ type: "bac", id: 1 })
    fireEvent.click(screen.getByTestId("svg-bac-B1"));
    expect(onSelect).toHaveBeenCalledWith({ type: "bac", id: 1 });

    // Clic sur Bassin -> onSelect({ type: "bassin" })
    fireEvent.click(bassin);
    expect(onSelect).toHaveBeenCalledWith({ type: "bassin" });
  });

  it("bascule entre les 3 calques États, Places libres et Plan IA", () => {
    const occupation = buildMockOccupation();
    render(<GreenhouseSvgPlan occupation={occupation} />);

    const svg = screen.getByRole("img", {
      name: /Plan 2D interactif de la serre/i,
    });
    expect(svg).toHaveAttribute("data-calque", "etats");
    expect(screen.getByTestId("svg-tour-T1")).toHaveTextContent("2/9");

    // Basculer sur Places libres
    fireEvent.click(screen.getByRole("radio", { name: "Places libres" }));
    expect(svg).toHaveAttribute("data-calque", "places_libres");
    expect(screen.getByTestId("svg-tour-T1")).toHaveTextContent("+7 libres");

    // Basculer sur Plan IA
    fireEvent.click(screen.getByRole("radio", { name: "Plan IA" }));
    expect(svg).toHaveAttribute("data-calque", "plan_ia");
    expect(screen.getByTestId("svg-tour-T1")).toHaveTextContent("IA: 1");
  });
});

describe("TourElevationPanel", () => {
  it("affiche les 9 godets ordonnés de G9 à G1 ainsi que le seau de base", () => {
    const occupation = buildMockOccupation();
    const tourT1 = occupation.tours[0]!;

    render(<TourElevationPanel tour={tourT1} />);

    expect(screen.getByText("Tour T1")).toBeInTheDocument();
    expect(screen.getByText("2 / 9 godets")).toBeInTheDocument();

    const list = screen.getByRole("list", { name: /Godets de la tour T1/i });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(9);

    // Vérifie l'ordre G9 → G1
    for (let idx = 0; idx < 9; idx++) {
      const expectedPos = 9 - idx;
      expect(items[idx]).toHaveAttribute("data-testid", `godet-G${expectedPos}`);
      expect(items[idx]).toHaveTextContent(`G${expectedPos}`);
    }

    // Contenu des plants dans G1, G2 et Seau S1
    expect(screen.getByTestId("godet-G1")).toHaveTextContent("Laitue Batavia");
    expect(screen.getByTestId("godet-G2")).toHaveTextContent("Basilic Grand Vert");
    expect(screen.getByTestId("seau-S1")).toHaveTextContent("Seau S1");
    expect(screen.getByTestId("seau-S1")).toHaveTextContent(
      "Tomate Cerise Sweet 100",
    );
  });
});

describe("TraysGridView", () => {
  it("affiche les 8 plateaux et la grille interactive de 24 alvéoles (6×4)", () => {
    const occupation = buildMockOccupation();

    render(<TraysGridView plateaux={occupation.plateaux} />);

    // 8 plateaux P1..P8
    for (let i = 1; i <= 8; i++) {
      expect(screen.getByTestId(`plateau-card-P${i}`)).toBeInTheDocument();
    }

    // Badges statut & placement sur P1
    const p1Card = screen.getByTestId("plateau-card-P1");
    expect(p1Card).toHaveTextContent("occupé");
    expect(p1Card).toHaveTextContent("Maison");
    expect(p1Card).toHaveTextContent("Lumière");
    expect(p1Card).toHaveTextContent("Suggéré");

    // Grille 6×4 = 24 alvéoles
    const grille = screen.getByTestId("grille-plateau-P1");
    const boutonsAlveoles = within(grille).getAllByRole("button");
    expect(boutonsAlveoles).toHaveLength(24);
    expect(screen.getByTestId("alveole-1")).toHaveTextContent("A1");
    expect(screen.getByTestId("alveole-24")).toHaveTextContent("A24");

    // Détail de l'alvéole 1 sélectionnée par défaut (plant actif présent)
    expect(screen.getByText("Basilic Grand Vert")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Valider placement/i }),
    ).toBeInTheDocument();
  });
});
