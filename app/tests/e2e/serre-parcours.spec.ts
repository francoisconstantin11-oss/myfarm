import { expect, test, type Page } from "@playwright/test";

/**
 * Suite E2E Playwright — Serre Aquaponique MyFarm Passion
 * Exécutée sur desktop (1280×800) et mobile (390×844) avec AI_PROVIDER=mock.
 *
 * Prérequis : base initialisée (`npm run db:seed -- --demo`) ou socle seedé.
 */

async function fermerModaleMobileSiOuverte(page: Page) {
  const dialog = page.getByRole("dialog");
  if (await dialog.isVisible().catch(() => false)) {
    const closeBtn = dialog.getByRole("button", { name: /Fermer/i }).first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(dialog).toBeHidden();
  }
}

test.describe("Parcours complet Serre Aquaponique MyFarm Passion", () => {
  test("Plan SVG de la serre, élévation T1 (9 godets + S1), bac B1, bassin 800 L et plateaux 6×4", async ({
    page,
  }) => {
    await page.goto("/serre");

    // 1. Rendu du plan SVG MyFarm Passion + calques
    await expect(
      page.getByRole("heading", { name: /Serre & Plateaux de semis/i }),
    ).toBeVisible();
    await expect(page.getByTestId("svg-tour-T1")).toBeVisible();
    await expect(page.getByTestId("svg-bac-B1")).toBeVisible();
    await expect(page.getByTestId("svg-bassin")).toBeVisible();

    // Bascule rapide sur les 3 calques du plan SVG
    await page.getByRole("radio", { name: /Places libres/i }).click();
    await page.getByRole("radio", { name: /Plan IA/i }).click();
    await page.getByRole("radio", { name: /États/i }).click();

    // 2. Clic sur la tour T1 → élévation 9 godets (G1..G9) + seau S1
    await page.getByTestId("svg-tour-T1").click();
    for (let pos = 1; pos <= 9; pos += 1) {
      await expect(page.getByTestId(`godet-G${pos}`)).toBeVisible();
    }
    await expect(page.getByTestId("seau-S1")).toBeVisible();
    await fermerModaleMobileSiOuverte(page);

    // 3. Clic sur le bac B1 → panneau des zones dynamiques
    await page.getByTestId("svg-bac-B1").click();
    await expect(page.getByText(/Bac B1/i).first()).toBeVisible();
    await fermerModaleMobileSiOuverte(page);

    // 4. Clic sur le bassin bois 800 L
    await page.getByTestId("svg-bassin").click();
    await expect(page.getByText(/Bassin bois 800 L/i).first()).toBeVisible();
    await fermerModaleMobileSiOuverte(page);

    // 5. Onglet Plateaux (8) → grille 6×4 (24 alvéoles)
    await page.getByRole("tab", { name: /Plateaux \(8\)/i }).click();
    await expect(page.getByTestId("grille-plateau-P1")).toBeVisible();
    await expect(page.getByTestId("alveole-1")).toBeVisible();
    await expect(page.getByTestId("alveole-24")).toBeVisible();
  });

  test("Enregistrer une mesure d'eau dans le Carnet Aquaponique", async ({
    page,
  }) => {
    await page.goto("/taches/maintenance");

    await expect(
      page.getByRole("heading", { name: /Carnet Aquaponique/i }),
    ).toBeVisible();

    const formMesure = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: /Enregistrer la mesure/i }) });

    await formMesure.locator('select').selectOption("pH");
    await formMesure.locator('input[type="number"]').fill("6.9");
    await formMesure.getByRole("button", { name: "Goutte", exact: true }).click();
    await formMesure
      .getByRole("button", { name: /Enregistrer la mesure/i })
      .click();

    await expect(page.getByText(/Mesure pH enregistrée/i)).toBeVisible();
    await expect(page.locator("table").getByText("6.9").first()).toBeVisible();
  });

  test("Enregistrer une récolte rapide sur un plant actif", async ({
    page,
    request,
  }) => {
    // Garantit la présence d'au moins un plant récoltable (utile sur une base vierge sans --demo)
    const plantsRes = await request.get("/api/plants?actifsUniquement=true");
    const plantsJson = (await plantsRes.json()) as {
      plants?: Array<{ id: number; etat: string }>;
    };

    if (!plantsJson.plants || plantsJson.plants.length === 0) {
      const culturesRes = await request.get("/api/cultures");
      const culturesJson = (await culturesRes.json()) as {
        items?: Array<{ id: number; nom: string }>;
      };
      const basilic = culturesJson.items?.find((c) => c.nom === "Basilic");
      if (basilic) {
        const varRes = await request.post("/api/varietes", {
          data: { cultureId: basilic.id, nom: `Basilic E2E ${Date.now()}` },
        });
        const varJson = (await varRes.json()) as { id?: number };
        const empRes = await request.get("/api/emplacements?type=godet");
        const empJson = (await empRes.json()) as {
          emplacements?: Array<{ id: number }>;
        };
        const firstGodet = empJson.emplacements?.[0];
        if (varJson.id && firstGodet) {
          await request.post("/api/plants/achat", {
            data: {
              varieteId: varJson.id,
              emplacementIds: [firstGodet.id],
              dateAchat: new Date().toISOString().slice(0, 10),
            },
          });
        }
      }
    }

    await page.goto("/recoltes");
    await expect(
      page.getByRole("heading", { name: /Récoltes & Gaspillage/i }),
    ).toBeVisible();

    await page.locator("#rec-quantite").fill("120");
    await page
      .getByRole("button", { name: /Enregistrer la récolte/i })
      .click();

    await expect(page.getByText(/Récolte enregistrée/i)).toBeVisible();
  });

  test("Exécuter un import IA mocké avec révision et validation humaine obligatoire", async ({
    page,
  }) => {
    await page.goto("/referentiels/import-ia");

    await expect(
      page.getByRole("heading", { name: /Assistant Import IA/i }),
    ).toBeVisible();

    const suffix = Date.now();
    const texteFiche = [
      `Culture : Basilic`,
      `Variété : Basilic Citron E2E ${suffix}`,
      `Semis de mars à juillet, récolte de mai à octobre.`,
      `Germination entre 18°C et 25°C en 7 à 14 jours à la lumière.`,
      `Excellente association avec la Tomate cerise.`,
    ].join("\n");

    await page
      .getByRole("button", { name: /Coller le texte d'une fiche fournisseur/i })
      .click();
    await page.locator("textarea").first().fill(texteFiche);
    await page.getByRole("button", { name: /Analyser la fiche/i }).click();

    // Vérifie la phase de révision humaine obligatoire (aucune écriture avant confirmation)
    await expect(
      page.getByText(/2\. Brouillon extrait/i),
    ).toBeVisible();
    await expect(page.getByText(/Moteur : mock/i)).toBeVisible();

    // Personnalisation du nom de variété dans le brouillon avant validation
    const inputVariete = page.getByLabel(/Nom de la variété/i);
    await inputVariete.fill(`Basilic Citron E2E ${suffix}`);

    await page
      .getByRole("button", { name: /Valider et enregistrer/i })
      .click();

    await expect(
      page.getByText(/Import enregistré avec succès/i),
    ).toBeVisible();
  });

  test("Générer et valider un plan d'occupation IA mocké", async ({ page }) => {
    await page.goto("/planification/occupation");

    await expect(
      page.getByRole("heading", { name: /Plan d'occupation de la serre/i }),
    ).toBeVisible();

    // 1. Créer un nouveau plan d'occupation (statut : en attente)
    await page
      .getByRole("button", { name: /Nouveau plan d'occupation/i })
      .click();
    await expect(page.getByText(/En attente/i).first()).toBeVisible();

    // 2. Ajouter une instruction structurée et enregistrer
    await page
      .getByRole("button", { name: /Ajouter une instruction/i })
      .click();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

    // 3. Calculer le plan avec le fournisseur IA mock
    await page
      .getByRole("button", { name: /Calculer le plan avec l'IA/i })
      .click();
    await expect(page.getByText(/Synthèse du calcul IA/i)).toBeVisible();
    await expect(page.getByText(/Fournisseur IA : mock/i)).toBeVisible();

    // 4. Valider le plan d'occupation
    await page.getByRole("button", { name: /Valider le plan/i }).click();
    await page
      .getByRole("button", { name: /Confirmer la validation/i })
      .click();

    await expect(page.getByText(/Plan d'occupation #\d+ validé/i)).toBeVisible();
  });
});
