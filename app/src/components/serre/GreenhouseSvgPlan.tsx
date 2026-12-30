"use client";

import React, { useMemo, useState } from "react";
import { Layers, Sparkles, Sprout, SquareDashed } from "lucide-react";
import {
  STYLES_ETATS_PLANT,
  type EtatVisuelEmplacement,
} from "@/shared/domain/constants";
import {
  compterAffectationsTour,
  getAffectationsEmplacement,
  getEtatSyntheseSeau,
  getEtatSyntheseTour,
  getEtatSyntheseZone,
  getSeauCode,
  type AffectationOverrideMap,
  type AgencementVisuelVue,
  type BacOccupationVue,
  type CalqueSerre,
  type OccupationSerreVue,
  type SelectionSerre,
  type TourOccupationVue,
} from "./types";

export interface GreenhouseSvgPlanProps {
  occupation: OccupationSerreVue;
  selected?: SelectionSerre;
  onSelect?: (selection: NonNullable<SelectionSerre>) => void;
  /** Permet de contrôler le calque depuis l'extérieur (optionnel) */
  calque?: CalqueSerre;
  onCalqueChange?: (calque: CalqueSerre) => void;
  /** Surcharge des coordonnées visuelles (ex. prévisualisation temps réel dans LayoutEditor) */
  agencementOverride?: readonly AgencementVisuelVue[];
  /** Surcharge des affectations Plan IA par emplacementId (ex. Studio Plan IA Task 18) */
  affectationsOverride?: AffectationOverrideMap;
  /** Masque la barre de sélection de calques si gérée par le parent */
  hideLayerBar?: boolean;
  className?: string;
}

const CALQUES: ReadonlyArray<{
  id: CalqueSerre;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  {
    id: "etats",
    label: "États",
    description: "Code couleur des états du plant",
    icon: Sprout,
  },
  {
    id: "places_libres",
    label: "Places libres",
    description: "Godets et zones disponibles",
    icon: SquareDashed,
  },
  {
    id: "plan_ia",
    label: "Plan IA",
    description: "Affectations du plan d'occupation",
    icon: Sparkles,
  },
];

const ETATS_LEGENDE: readonly EtatVisuelEmplacement[] = [
  "libre",
  "semé",
  "germé",
  "en croissance",
  "récoltable",
  "en production de graines",
];

function fallbackAgencementTour(index: number, tour: TourOccupationVue): AgencementVisuelVue {
  const isLeft = index < 6;
  const row = index % 6;
  return {
    id: -100 - index,
    typeElement: "tour",
    codeElement: tour.numero,
    tourId: tour.id,
    bacId: null,
    x: isLeft ? 60 : 856,
    y: 60 + row * 96,
    largeur: 84,
    hauteur: 78,
    orientation: 0,
    label: `Tour ${tour.numero}`,
  };
}

function fallbackAgencementBac(index: number, bac: BacOccupationVue): AgencementVisuelVue {
  return {
    id: -200 - index,
    typeElement: "bac",
    codeElement: bac.numero,
    tourId: null,
    bacId: bac.id,
    x: 240,
    y: 80 + index * 135,
    largeur: 520,
    hauteur: 100,
    orientation: 0,
    label: `Bac ${bac.numero} (100×40 cm)`,
  };
}

const FALLBACK_BASSIN: AgencementVisuelVue = {
  id: -300,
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
};

function handleSvgKeyDown(
  event: React.KeyboardEvent,
  callback: () => void,
): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    callback();
  }
}

function truncateText(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen - 1)}…`;
}

export function GreenhouseSvgPlan({
  occupation,
  selected = null,
  onSelect,
  calque: controlledCalque,
  onCalqueChange,
  agencementOverride,
  affectationsOverride,
  hideLayerBar = false,
  className = "",
}: GreenhouseSvgPlanProps) {
  const [internalCalque, setInternalCalque] = useState<CalqueSerre>("etats");
  const activeCalque = controlledCalque ?? internalCalque;

  const setCalque = (next: CalqueSerre) => {
    if (controlledCalque === undefined) {
      setInternalCalque(next);
    }
    onCalqueChange?.(next);
  };

  const agencementList = agencementOverride ?? occupation.agencement;

  const { tourLayouts, bacLayouts, bassinLayout } = useMemo(() => {
    const byTourId = new Map<number, AgencementVisuelVue>();
    const byCode = new Map<string, AgencementVisuelVue>();
    const byBacId = new Map<number, AgencementVisuelVue>();
    let bassinItem: AgencementVisuelVue | undefined;

    for (const item of agencementList) {
      byCode.set(item.codeElement.toUpperCase(), item);
      if (item.typeElement === "tour" && item.tourId !== null) {
        byTourId.set(item.tourId, item);
      } else if (item.typeElement === "bac" && item.bacId !== null) {
        byBacId.set(item.bacId, item);
      } else if (item.typeElement === "bassin") {
        bassinItem = item;
      }
    }

    const toursResolved = occupation.tours.map((tour, index) => ({
      tour,
      layout:
        byTourId.get(tour.id) ??
        byCode.get(tour.numero.toUpperCase()) ??
        fallbackAgencementTour(index, tour),
    }));

    const bacsResolved = occupation.bacs.map((bac, index) => ({
      bac,
      layout:
        byBacId.get(bac.id) ??
        byCode.get(bac.numero.toUpperCase()) ??
        fallbackAgencementBac(index, bac),
    }));

    return {
      tourLayouts: toursResolved,
      bacLayouts: bacsResolved,
      bassinLayout: bassinItem ?? FALLBACK_BASSIN,
    };
  }, [agencementList, occupation.bacs, occupation.tours]);

  // Données clés du bassin pour pastilles SVG
  const phMesure = occupation.bassin.mesures.find((m) => m.parametre === "pH");
  const no3Mesure = occupation.bassin.mesures.find(
    (m) => m.parametre === "NO3",
  );
  const tempMesure = occupation.bassin.mesures.find(
    (m) => m.parametre === "température",
  );

  const bassinCx = bassinLayout.x + bassinLayout.largeur / 2;
  const bassinCy = bassinLayout.y + bassinLayout.hauteur / 2;
  const bassinSelected = selected?.type === "bassin";

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Sélecteur des 3 calques */}
      {!hideLayerBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-white px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-muted)]">
            <Layers className="h-4 w-4 text-[var(--color-foret)]" aria-hidden="true" />
            <span>Calque d&apos;affichage</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Calque du plan de la serre"
            className="inline-flex flex-wrap gap-1 rounded-xl bg-[var(--color-surface)] p-1"
          >
            {CALQUES.map((layer) => {
              const Icon = layer.icon;
              const isActive = activeCalque === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setCalque(layer.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? layer.id === "plan_ia"
                        ? "bg-[var(--color-graine)] text-white shadow-xs"
                        : "bg-[var(--color-foret)] text-white shadow-xs"
                      : "text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>{layer.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Plan 2D SVG interactif */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white p-2 shadow-xs sm:p-3">
        <svg
          viewBox="0 0 1000 700"
          role="img"
          aria-label="Plan 2D interactif de la serre aquaponique MyFarm Passion"
          data-calque={activeCalque}
          className="h-auto w-full select-none"
        >
          <defs>
            <pattern
              id="greenhouse-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#E5EFE9"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id="water-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E88A8" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#156C87" stopOpacity="0.96" />
            </linearGradient>
            <linearGradient id="wood-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C49464" />
              <stop offset="100%" stopColor="#A67647" />
            </linearGradient>
          </defs>

          {/* Enveloppe physique de la serre */}
          <rect
            x="14"
            y="14"
            width="972"
            height="672"
            rx="24"
            fill="#F6FAF7"
            stroke="#1F5E3B"
            strokeWidth="3"
          />
          <rect
            x="22"
            y="22"
            width="956"
            height="656"
            rx="18"
            fill="url(#greenhouse-grid)"
          />

          {/* Repère Nord / Titre serre */}
          <g aria-hidden="true">
            <rect
              x="385"
              y="22"
              width="230"
              height="24"
              rx="12"
              fill="#E8F3EC"
              stroke="#1F5E3B"
              strokeOpacity="0.25"
            />
            <text
              x="500"
              y="38"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#1F5E3B"
            >
              SERRE MYFARM PASSION · NORD ↑
            </text>
          </g>

          {/* Allées de circulation */}
          <g aria-hidden="true" opacity="0.55">
            <rect x="172" y="54" width="44" height="585" rx="10" fill="#E9EFEA" />
            <rect x="784" y="54" width="44" height="585" rx="10" fill="#E9EFEA" />
            <text
              x="194"
              y="346"
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#6A8073"
              transform="rotate(-90 194 346)"
            >
              ALLÉE OUEST
            </text>
            <text
              x="806"
              y="346"
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#6A8073"
              transform="rotate(90 806 346)"
            >
              ALLÉE EST
            </text>
          </g>

          {/* Circuit d'eau aquaponique stylisé (Bassin -> Tours & Bacs) */}
          <g
            aria-hidden="true"
            fill="none"
            stroke="#1E88A8"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            opacity="0.45"
          >
            {/* Collecteur gauche (T1..T6) */}
            <path
              d={`M ${bassinLayout.x} ${bassinCy} L 154 ${bassinCy} L 154 96`}
            />
            {/* Collecteur droit (T7..T12) */}
            <path
              d={`M ${bassinLayout.x + bassinLayout.largeur} ${bassinCy} L 846 ${bassinCy} L 846 96`}
            />
            {/* Alimentation bacs centraux */}
            <path
              d={`M ${bassinCx} ${bassinLayout.y} L ${bassinCx} 130`}
            />
          </g>

          {/* Porte Sud */}
          <g aria-hidden="true">
            <rect
              x="420"
              y="670"
              width="160"
              height="20"
              rx="6"
              fill="#FFFFFF"
              stroke="#1F5E3B"
              strokeWidth="2"
            />
            <text
              x="500"
              y="684"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#1F5E3B"
            >
              PORTE SUD · ENTRÉE
            </text>
          </g>

          {/* ==================== 3 BACS (B1–B3) ==================== */}
          {bacLayouts.map(({ bac, layout }) => {
            const isSelected =
              selected?.type === "bac" && selected.id === bac.id;
            const cx = layout.x + layout.largeur / 2;
            const cy = layout.y + layout.hauteur / 2;
            const headerH = 24;
            const innerY = layout.y + headerH + 4;
            const innerH = Math.max(24, layout.hauteur - headerH - 10);
            const innerX = layout.x + 6;
            const innerW = Math.max(40, layout.largeur - 12);
            const zones = bac.zones;

            return (
              <g
                key={bac.id}
                role="button"
                tabIndex={0}
                data-testid={`svg-bac-${bac.numero}`}
                aria-label={`Bac ${bac.numero} — ${zones.length} zone${zones.length > 1 ? "s" : ""}`}
                transform={
                  layout.orientation
                    ? `rotate(${layout.orientation} ${cx} ${cy})`
                    : undefined
                }
                onClick={() => onSelect?.({ type: "bac", id: bac.id })}
                onKeyDown={(e) =>
                  handleSvgKeyDown(e, () =>
                    onSelect?.({ type: "bac", id: bac.id }),
                  )
                }
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={layout.x}
                  y={layout.y}
                  width={layout.largeur}
                  height={layout.hauteur}
                  rx="14"
                  fill="#FFFFFF"
                  stroke={isSelected ? "#1F5E3B" : "#9BB5A6"}
                  strokeWidth={isSelected ? 3.5 : 2}
                />
                {/* Bandeau d'en-tête du bac */}
                <rect
                  x={layout.x + 2}
                  y={layout.y + 2}
                  width={layout.largeur - 4}
                  height={headerH}
                  rx="11"
                  fill={isSelected ? "#1F5E3B" : "#E8F3EC"}
                />
                <text
                  x={layout.x + 12}
                  y={layout.y + 18}
                  fontSize="12"
                  fontWeight="700"
                  fill={isSelected ? "#FFFFFF" : "#1F5E3B"}
                >
                  {bac.numero} · 100×40 cm
                </text>
                <text
                  x={layout.x + layout.largeur - 12}
                  y={layout.y + 18}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill={isSelected ? "#DCEEE3" : "#4C6357"}
                >
                  {zones.length === 0
                    ? "Non découpé"
                    : `${zones.length} zone${zones.length > 1 ? "s" : ""}`}
                </text>

                {/* Zones dynamiques ordonnées */}
                {zones.length === 0 ? (
                  <g>
                    <rect
                      x={innerX}
                      y={innerY}
                      width={innerW}
                      height={innerH}
                      rx="8"
                      fill={
                        activeCalque === "places_libres" ? "#EAF6E8" : "#F4F7F5"
                      }
                      stroke="#B8C9BF"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={innerX + innerW / 2}
                      y={innerY + innerH / 2 + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#4C6357"
                    >
                      Bac libre — cliquer pour découper des zones
                    </text>
                  </g>
                ) : (
                  zones.map((zone, zIdx) => {
                    const gap = 6;
                    const zoneW =
                      (innerW - gap * (zones.length - 1)) / zones.length;
                    const zx = innerX + zIdx * (zoneW + gap);
                    const etatZone = getEtatSyntheseZone(zone);
                    const styleEtat = STYLES_ETATS_PLANT[etatZone];
                    const affs = getAffectationsEmplacement(
                      zone.id,
                      zone.affectationsPlanValide,
                      affectationsOverride,
                    );
                    const premiereAff = affs[0] ?? null;

                    let fill = styleEtat.fond;
                    let stroke = styleEtat.couleur;
                    let subtitle =
                      zone.nbOccupants > 0
                        ? `${zone.nbOccupants} occ. · ${styleEtat.label}`
                        : "Libre";

                    if (activeCalque === "places_libres") {
                      const libre = zone.nbOccupants === 0;
                      fill = libre ? "#DCFCE7" : "#F1F5F2";
                      stroke = libre ? "#1F5E3B" : "#CBD5CE";
                      subtitle = libre
                        ? "Disponible"
                        : `${zone.nbOccupants} occupé(s)`;
                    } else if (activeCalque === "plan_ia") {
                      if (premiereAff) {
                        fill = "#F2EDFE";
                        stroke = "#8B5CF6";
                        subtitle = `IA : ${premiereAff.varieteNom}`;
                      } else {
                        fill = "#F4F7F5";
                        stroke = "#CBD5CE";
                        subtitle = "Aucune affectation IA";
                      }
                    }

                    const maxChars = Math.max(8, Math.floor(zoneW / 7.2));

                    return (
                      <g key={zone.id}>
                        <rect
                          x={zx}
                          y={innerY}
                          width={zoneW}
                          height={innerH}
                          rx="8"
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="1.5"
                        />
                        <text
                          x={zx + zoneW / 2}
                          y={innerY + innerH / 2 - 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#16261E"
                        >
                          {truncateText(zone.nom, maxChars)}
                        </text>
                        <text
                          x={zx + zoneW / 2}
                          y={innerY + innerH / 2 + 12}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="500"
                          fill={
                            activeCalque === "plan_ia" && premiereAff
                              ? "#5B21B6"
                              : "#4C6357"
                          }
                        >
                          {truncateText(subtitle, maxChars + 2)}
                        </text>
                      </g>
                    );
                  })
                )}
              </g>
            );
          })}

          {/* ==================== BASSIN BOIS 800 L ==================== */}
          <g
            role="button"
            tabIndex={0}
            data-testid="svg-bassin"
            aria-label="Bassin bois 800 L"
            transform={
              bassinLayout.orientation
                ? `rotate(${bassinLayout.orientation} ${bassinCx} ${bassinCy})`
                : undefined
            }
            onClick={() => onSelect?.({ type: "bassin" })}
            onKeyDown={(e) =>
              handleSvgKeyDown(e, () => onSelect?.({ type: "bassin" }))
            }
            className="cursor-pointer focus:outline-none"
          >
            {/* Habillage bois PEFC */}
            <rect
              x={bassinLayout.x}
              y={bassinLayout.y}
              width={bassinLayout.largeur}
              height={bassinLayout.hauteur}
              rx="18"
              fill="url(#wood-grad)"
              stroke={bassinSelected ? "#1F5E3B" : "#8A5E34"}
              strokeWidth={bassinSelected ? 4 : 2.5}
            />
            {/* Eau claire intérieure */}
            <rect
              x={bassinLayout.x + 12}
              y={bassinLayout.y + 12}
              width={bassinLayout.largeur - 24}
              height={bassinLayout.hauteur - 24}
              rx="12"
              fill="url(#water-grad)"
            />
            {/* Ondes discrètes */}
            <path
              d={`M ${bassinLayout.x + 36} ${bassinCy + 16} Q ${bassinLayout.x + 90} ${bassinCy + 6} ${bassinLayout.x + 144} ${bassinCy + 16} T ${bassinLayout.x + 252} ${bassinCy + 16}`}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.22"
              strokeWidth="2"
            />

            {/* Titre + conformité */}
            <text
              x={bassinLayout.x + 26}
              y={bassinLayout.y + 38}
              fontSize="14"
              fontWeight="700"
              fill="#FFFFFF"
            >
              {bassinLayout.label ?? "Bassin bois 800 L"}
            </text>
            <text
              x={bassinLayout.x + 26}
              y={bassinLayout.y + 56}
              fontSize="11"
              fill="#E6F4F8"
            >
              {occupation.bassin.conformeGlobal === true
                ? "Paramètres d'eau conformes"
                : occupation.bassin.conformeGlobal === false
                  ? "Attention : paramètre hors cible"
                  : "Cliquer pour consulter & saisir"}
            </text>

            {/* Distributeur automatique stylisé */}
            <g>
              <rect
                x={bassinLayout.x + bassinLayout.largeur - 128}
                y={bassinLayout.y + 20}
                width="104"
                height="30"
                rx="8"
                fill="#FFFFFF"
                fillOpacity="0.18"
                stroke="#FFFFFF"
                strokeOpacity="0.4"
              />
              <text
                x={bassinLayout.x + bassinLayout.largeur - 76}
                y={bassinLayout.y + 39}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#FFFFFF"
              >
                Distrib.{" "}
                {occupation.bassin.dernierReglageDistributeur
                  ? `${occupation.bassin.dernierReglageDistributeur.valeur}`
                  : "—"}
              </text>
            </g>

            {/* Pastilles pH / NO3 / T° */}
            <g>
              {[
                {
                  label: "pH",
                  val: phMesure?.derniereMesure
                    ? String(phMesure.derniereMesure.valeur)
                    : "—",
                  conforme: phMesure?.conforme ?? null,
                },
                {
                  label: "NO₃",
                  val: no3Mesure?.derniereMesure
                    ? `${no3Mesure.derniereMesure.valeur} mg/L`
                    : "—",
                  conforme: no3Mesure?.conforme ?? null,
                },
                {
                  label: "T°",
                  val: tempMesure?.derniereMesure
                    ? `${tempMesure.derniereMesure.valeur} °C`
                    : "—",
                  conforme: tempMesure?.conforme ?? null,
                },
              ].map((pill, idx) => {
                const px = bassinLayout.x + 26 + idx * 148;
                const py = bassinLayout.y + bassinLayout.hauteur - 44;
                const dotColor =
                  pill.conforme === true
                    ? "#52A447"
                    : pill.conforme === false
                      ? "#F59E0B"
                      : "#94A3B8";
                return (
                  <g key={pill.label}>
                    <rect
                      x={px}
                      y={py}
                      width="136"
                      height="24"
                      rx="12"
                      fill="#FFFFFF"
                      fillOpacity="0.94"
                    />
                    <circle cx={px + 13} cy={py + 12} r="4.5" fill={dotColor} />
                    <text
                      x={px + 24}
                      y={py + 16}
                      fontSize="11"
                      fontWeight="700"
                      fill="#16261E"
                    >
                      {pill.label} : {pill.val}
                    </text>
                  </g>
                );
              })}
            </g>
          </g>

          {/* ==================== 12 TOURS (T1–T12) + SEAUX ==================== */}
          {tourLayouts.map(({ tour, layout }) => {
            const isSelected =
              selected?.type === "tour" && selected.id === tour.id;
            const cx = layout.x + layout.largeur / 2;
            const cy = layout.y + layout.hauteur / 2;

            const etatTour = getEtatSyntheseTour(tour);
            const styleTour = STYLES_ETATS_PLANT[etatTour];
            const nbLibres = Math.max(
              0,
              tour.nbGodetsTotal - tour.nbGodetsOccupes,
            );
            const nbAffIa = compterAffectationsTour(tour, affectationsOverride);

            // Couleurs de la tour selon le calque actif
            let discFill = styleTour.fond;
            let discStroke = styleTour.couleur;
            let textColor = styleTour.texte;
            let counterLabel = `${tour.nbGodetsOccupes}/${tour.nbGodetsTotal}`;

            if (activeCalque === "places_libres") {
              if (nbLibres > 0) {
                discFill = "#DCFCE7";
                discStroke = "#1F5E3B";
                textColor = "#16442A";
                counterLabel = `+${nbLibres} libre${nbLibres > 1 ? "s" : ""}`;
              } else {
                discFill = "#E5EBE7";
                discStroke = "#94A3B8";
                textColor = "#4C6357";
                counterLabel = "Pleine";
              }
            } else if (activeCalque === "plan_ia") {
              if (nbAffIa > 0) {
                discFill = "#F2EDFE";
                discStroke = "#8B5CF6";
                textColor = "#5B21B6";
                counterLabel = `IA: ${nbAffIa}`;
              } else {
                discFill = "#F4F7F5";
                discStroke = "#CBD5CE";
                textColor = "#64748B";
                counterLabel = "IA: 0";
              }
            }

            // Couleur du seau accolé (S1..S12)
            const seauCode = getSeauCode(tour);
            const etatSeau = getEtatSyntheseSeau(tour.seau);
            const styleSeau = STYLES_ETATS_PLANT[etatSeau];
            const seauAffs = tour.seau
              ? getAffectationsEmplacement(
                  tour.seau.id,
                  tour.seau.affectationsPlanValide,
                  affectationsOverride,
                )
              : [];

            let seauFill = styleSeau.fond;
            let seauStroke = styleSeau.couleur;
            if (activeCalque === "places_libres") {
              const seauLibre = etatSeau === "libre";
              seauFill = seauLibre ? "#DCFCE7" : "#E5EBE7";
              seauStroke = seauLibre ? "#1F5E3B" : "#94A3B8";
            } else if (activeCalque === "plan_ia") {
              seauFill = seauAffs.length > 0 ? "#F2EDFE" : "#F4F7F5";
              seauStroke = seauAffs.length > 0 ? "#8B5CF6" : "#CBD5CE";
            }

            // Position relative : disque tour + carré seau sur le côté intérieur
            const isLeftHalf = cx < 500;
            const discR = Math.min(28, layout.hauteur * 0.38);
            const discCx = isLeftHalf
              ? layout.x + discR + 4
              : layout.x + layout.largeur - discR - 4;
            const discCy = cy;
            const seauSize = 24;
            const seauX = isLeftHalf
              ? layout.x + layout.largeur - seauSize - 2
              : layout.x + 2;
            const seauY = cy - seauSize / 2;

            return (
              <g
                key={tour.id}
                role="button"
                tabIndex={0}
                data-testid={`svg-tour-${tour.numero}`}
                aria-label={`Tour ${tour.numero} — ${tour.nbGodetsOccupes} sur ${tour.nbGodetsTotal} godets occupés`}
                transform={
                  layout.orientation
                    ? `rotate(${layout.orientation} ${cx} ${cy})`
                    : undefined
                }
                onClick={() => onSelect?.({ type: "tour", id: tour.id })}
                onKeyDown={(e) =>
                  handleSvgKeyDown(e, () =>
                    onSelect?.({ type: "tour", id: tour.id }),
                  )
                }
                className="cursor-pointer focus:outline-none"
              >
                {/* Halo de sélection */}
                {isSelected && (
                  <rect
                    x={layout.x - 4}
                    y={layout.y - 4}
                    width={layout.largeur + 8}
                    height={layout.hauteur + 8}
                    rx="16"
                    fill="#1F5E3B"
                    fillOpacity="0.1"
                    stroke="#1F5E3B"
                    strokeWidth="2.5"
                  />
                )}

                {/* Disque Tour */}
                <circle
                  cx={discCx}
                  cy={discCy}
                  r={discR}
                  fill={discFill}
                  stroke={isSelected ? "#1F5E3B" : discStroke}
                  strokeWidth={isSelected ? 3.5 : 2.5}
                />
                <text
                  x={discCx}
                  y={discCy - 3}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="800"
                  fill={textColor}
                >
                  {tour.numero}
                </text>
                <text
                  x={discCx}
                  y={discCy + 12}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={textColor}
                >
                  {counterLabel}
                </text>

                {/* Carré Seau (S1–S12) */}
                <rect
                  x={seauX}
                  y={seauY}
                  width={seauSize}
                  height={seauSize}
                  rx="6"
                  fill={seauFill}
                  stroke={seauStroke}
                  strokeWidth="1.8"
                />
                <text
                  x={seauX + seauSize / 2}
                  y={seauY + seauSize / 2 + 3.5}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#16261E"
                >
                  {seauCode}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Légende contextuelle selon le calque */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs text-[var(--color-ink-muted)]">
        {activeCalque === "etats" && (
          <>
            <span className="font-semibold text-[var(--color-ink)]">
              Légende :
            </span>
            {ETATS_LEGENDE.map((etat) => {
              const style = STYLES_ETATS_PLANT[etat];
              return (
                <span key={etat} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{
                      backgroundColor: style.couleur,
                      borderColor: style.texte,
                    }}
                  />
                  <span>{style.label}</span>
                </span>
              );
            })}
          </>
        )}
        {activeCalque === "places_libres" && (
          <>
            <span className="font-semibold text-[var(--color-ink)]">
              Calque Places libres :
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1F5E3B]" />
              <span>Emplacements disponibles (godets libres / zones vides)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
              <span>Complet / occupé</span>
            </span>
          </>
        )}
        {activeCalque === "plan_ia" && (
          <>
            <span className="font-semibold text-[var(--color-ink)]">
              Calque Plan IA :
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#8B5CF6]" />
              <span>Affectation prévue par le plan d&apos;occupation</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5CE]" />
              <span>Non affecté</span>
            </span>
          </>
        )}
      </div>
    </div>
  );
}
