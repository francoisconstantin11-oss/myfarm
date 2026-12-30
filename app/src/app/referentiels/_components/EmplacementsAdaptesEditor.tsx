"use client";

import React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  TYPES_EMPLACEMENT_ADAPTE,
  type TypeEmplacementAdapte,
} from "@/db/schema/00-enums";
import { Button } from "@/components/ui";

export interface EmplacementAdapteItem {
  typeEmplacement: TypeEmplacementAdapte;
  preference: number;
}

export const LABELS_EMPLACEMENT_ADAPTE: Record<TypeEmplacementAdapte, string> = {
  godet: "Godet (tour)",
  seau: "Seau (base de tour)",
  "zone de bac": "Zone de bac",
};

export const BADGE_EMPLACEMENT_CLASSES: Record<TypeEmplacementAdapte, string> = {
  godet: "bg-[var(--color-foret-light)] text-[var(--color-foret-dark)] border-[var(--color-foret)]/25",
  seau: "bg-[var(--color-bois-light)] text-[#6F4B25] border-[var(--color-bois)]/35",
  "zone de bac": "bg-[var(--color-eau-light)] text-[#145D73] border-[var(--color-eau)]/30",
};

function renumeroter(items: EmplacementAdapteItem[]): EmplacementAdapteItem[] {
  return items.map((item, index) => ({
    typeEmplacement: item.typeEmplacement,
    preference: index + 1,
  }));
}

export interface EmplacementsAdaptesEditorProps {
  value: EmplacementAdapteItem[];
  onChange: (next: EmplacementAdapteItem[]) => void;
  title?: string;
  helperText?: string;
}

export function EmplacementsAdaptesEditor({
  value,
  onChange,
  title = "Emplacements adaptés (ordre de préférence)",
  helperText = "Seuls les emplacements de croissance (godet, seau, zone de bac) sont autorisés. Rang 1 = support privilégié.",
}: EmplacementsAdaptesEditorProps) {
  const tries = [...value].sort((a, b) => a.preference - b.preference);
  const typesDejaChoisis = new Set(tries.map((item) => item.typeEmplacement));
  const typesDisponibles = TYPES_EMPLACEMENT_ADAPTE.filter(
    (t) => !typesDejaChoisis.has(t),
  );

  const ajouter = (typeEmplacement: TypeEmplacementAdapte) => {
    onChange(
      renumeroter([
        ...tries,
        { typeEmplacement, preference: tries.length + 1 },
      ]),
    );
  };

  const supprimer = (index: number) => {
    onChange(renumeroter(tries.filter((_, idx) => idx !== index)));
  };

  const deplacer = (index: number, delta: -1 | 1) => {
    const cible = index + delta;
    if (cible < 0 || cible >= tries.length) return;
    const copie = [...tries];
    const [elem] = copie.splice(index, 1);
    if (!elem) return;
    copie.splice(cible, 0, elem);
    onChange(renumeroter(copie));
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3">
      <div>
        <p className="text-sm font-semibold text-[var(--color-ink)]">{title}</p>
        {helperText && (
          <p className="text-xs text-[var(--color-ink-muted)]">{helperText}</p>
        )}
      </div>

      {tries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink-muted)]">
          Aucun support sélectionné pour le moment.
        </p>
      ) : (
        <div className="space-y-1.5">
          {tries.map((item, idx) => (
            <div
              key={item.typeEmplacement}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-white px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-foret)] text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <span
                  className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-semibold ${BADGE_EMPLACEMENT_CLASSES[item.typeEmplacement]}`}
                >
                  {LABELS_EMPLACEMENT_ADAPTE[item.typeEmplacement]}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => deplacer(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Monter ${item.typeEmplacement} au rang ${idx}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)] disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deplacer(idx, 1)}
                  disabled={idx === tries.length - 1}
                  aria-label={`Descendre ${item.typeEmplacement} au rang ${idx + 2}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)] disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => supprimer(idx)}
                  aria-label={`Retirer ${item.typeEmplacement}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {typesDisponibles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs font-medium text-[var(--color-ink-muted)]">
            Ajouter :
          </span>
          {typesDisponibles.map((type) => (
            <Button
              key={type}
              variant="secondary"
              size="xs"
              icon={<Plus className="h-3 w-3" />}
              onClick={() => ajouter(type)}
            >
              {LABELS_EMPLACEMENT_ADAPTE[type]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
