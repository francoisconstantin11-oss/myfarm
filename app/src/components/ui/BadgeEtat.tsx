"use client";

import React from "react";
import {
  STYLES_ETATS_PLANT,
  type EtatVisuelEmplacement,
} from "@/shared/domain/constants";

export interface BadgeEtatProps {
  etat: EtatVisuelEmplacement;
  size?: "xs" | "sm" | "md";
  showDot?: boolean;
  compact?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BadgeEtatProps["size"]>, string> = {
  xs: "px-1.5 py-0.5 text-[11px] gap-1",
  sm: "px-2 py-0.5 text-xs gap-1.5",
  md: "px-2.5 py-1 text-sm gap-1.5",
};

const COMPACT_LABELS: Partial<Record<EtatVisuelEmplacement, string>> = {
  "en croissance": "Croissance",
  "en production de graines": "Prod. graines",
};

export function BadgeEtat({
  etat,
  size = "sm",
  showDot = true,
  compact = false,
  className = "",
}: BadgeEtatProps) {
  const style = STYLES_ETATS_PLANT[etat];
  const label = compact ? (COMPACT_LABELS[etat] ?? style.label) : style.label;

  return (
    <span
      data-etat={etat}
      className={`inline-flex items-center rounded-full border font-medium whitespace-nowrap ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: style.fond,
        color: style.texte,
        borderColor: `${style.couleur}55`,
      }}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: style.couleur }}
        />
      )}
      <span>{label}</span>
    </span>
  );
}
