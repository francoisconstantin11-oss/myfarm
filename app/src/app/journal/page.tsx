"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  Check,
  Edit3,
  Filter,
  FolderKanban,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  ApiError,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import { TYPES_OPERATION, type TypeOperation } from "@/db/schema/00-enums";

interface JournalOperationItem {
  id: number;
  date: string;
  typeOperation: TypeOperation;
  details: string | null;
  resultat: string | null;
  operationSource: string | null;
  createdAt: string;
}

interface JournalListeResponse {
  items: JournalOperationItem[];
  total: number;
  limit: number;
  offset: number;
}

interface CampagneItem {
  id: number;
  nom: string;
  dateDebut: string;
  dateFin: string;
  nombreOperations: number;
}

const PAGE_SIZE = 50;

const TYPE_OPERATION_STYLES: Record<
  TypeOperation,
  { badge: string; dot: string; label: string }
> = {
  semis: {
    badge:
      "border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] text-[#8A4F10]",
    dot: "bg-[var(--color-ambre)]",
    label: "Semis",
  },
  germination: {
    badge:
      "border-[var(--color-eau)]/40 bg-[var(--color-eau-light)] text-[#145D73]",
    dot: "bg-[var(--color-eau)]",
    label: "Germination",
  },
  déplacement: {
    badge: "border-indigo-300 bg-indigo-50 text-indigo-900",
    dot: "bg-indigo-500",
    label: "Déplacement",
  },
  repiquage: {
    badge:
      "border-[var(--color-pousse)]/40 bg-[var(--color-pousse-light)] text-[#2B6624]",
    dot: "bg-[var(--color-pousse)]",
    label: "Repiquage",
  },
  récolte: {
    badge:
      "border-[var(--color-foret)]/35 bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]",
    dot: "bg-[var(--color-foret)]",
    label: "Récolte",
  },
  arrachage: {
    badge: "border-gray-300 bg-gray-100 text-gray-700",
    dot: "bg-gray-500",
    label: "Arrachage",
  },
  "production de graines": {
    badge:
      "border-[var(--color-graine)]/40 bg-[var(--color-graine-light)] text-[#5B21B6]",
    dot: "bg-[var(--color-graine)]",
    label: "Production de graines",
  },
  achat: {
    badge:
      "border-[var(--color-bois)]/50 bg-[var(--color-bois-light)] text-[#6B4423]",
    dot: "bg-[var(--color-bois)]",
    label: "Achat",
  },
  maintenance: {
    badge: "border-emerald-300 bg-emerald-50 text-emerald-900",
    dot: "bg-emerald-600",
    label: "Maintenance",
  },
  "distribution d'alimentation": {
    badge: "border-amber-300 bg-amber-50 text-amber-900",
    dot: "bg-amber-600",
    label: "Alimentation",
  },
  "apport de sels minéraux": {
    badge: "border-cyan-300 bg-cyan-50 text-cyan-900",
    dot: "bg-cyan-600",
    label: "Sels minéraux",
  },
  "mesure d'eau": {
    badge: "border-sky-300 bg-sky-50 text-sky-900",
    dot: "bg-sky-600",
    label: "Mesure d'eau",
  },
  "note libre": {
    badge: "border-violet-300 bg-violet-50 text-violet-900",
    dot: "bg-violet-500",
    label: "Note libre",
  },
};

export default function JournalPage() {
  const toast = useToast();

  const [campagnes, setCampagnes] = useState<CampagneItem[]>([]);
  const [selectedCampagneId, setSelectedCampagneId] = useState<string>("");

  // Filtres journal
  const [filtreType, setFiltreType] = useState<string>("");
  const [filtreDateDebut, setFiltreDateDebut] = useState<string>("");
  const [filtreDateFin, setFiltreDateFin] = useState<string>("");
  const [filtreRecherche, setFiltreRecherche] = useState<string>("");
  const [rechercheAppliquee, setRechercheAppliquee] = useState<string>("");
  const [offset, setOffset] = useState<number>(0);

  // Données journal
  const [operations, setOperations] = useState<JournalOperationItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Formulaire rapide Note libre (F-TR-02)
  const [noteDate, setNoteDate] = useState<string>(todayIsoClient());
  const [noteDetails, setNoteDetails] = useState<string>("");
  const [noteResultat, setNoteResultat] = useState<string>("");
  const [noteSaving, setNoteSaving] = useState<boolean>(false);

  // Modale CRUD Campagnes (F-TR-03)
  const [campagnesModalOpen, setCampagnesModalOpen] = useState<boolean>(false);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [campNom, setCampNom] = useState<string>("");
  const [campDateDebut, setCampDateDebut] = useState<string>(
    `${currentYear}-01-01`,
  );
  const [campDateFin, setCampDateFin] = useState<string>(
    `${currentYear}-12-31`,
  );
  const [editingCampagneId, setEditingCampagneId] = useState<number | null>(
    null,
  );
  const [campSaving, setCampSaving] = useState<boolean>(false);

  const chargerCampagnes = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: CampagneItem[] }>("/api/campagnes");
      setCampagnes(res.items);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger les campagnes.",
      );
    }
  }, [toast]);

  const chargerJournal = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const sp = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (selectedCampagneId) sp.set("campagneId", selectedCampagneId);
      if (filtreType) sp.set("typeOperation", filtreType);
      if (filtreDateDebut) sp.set("dateDebut", filtreDateDebut);
      if (filtreDateFin) sp.set("dateFin", filtreDateFin);
      if (rechercheAppliquee.trim()) {
        sp.set("recherche", rechercheAppliquee.trim());
      }

      const res = await apiFetch<JournalListeResponse>(
        `/api/journal?${sp.toString()}`,
      );
      setOperations(res.items);
      setTotal(res.total);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger le journal des opérations.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    offset,
    selectedCampagneId,
    filtreType,
    filtreDateDebut,
    filtreDateFin,
    rechercheAppliquee,
  ]);

  useEffect(() => {
    void chargerCampagnes();
  }, [chargerCampagnes]);

  useEffect(() => {
    void chargerJournal();
  }, [chargerJournal]);

  const campagneActive = useMemo(
    () =>
      campagnes.find((c) => String(c.id) === selectedCampagneId) ?? null,
    [campagnes, selectedCampagneId],
  );

  // Regroupement par date pour une lecture chronologique limpide
  const operationsParDate = useMemo(() => {
    const groups: Array<{ date: string; items: JournalOperationItem[] }> = [];
    for (const op of operations) {
      const last = groups[groups.length - 1];
      if (last && last.date === op.date) {
        last.items.push(op);
      } else {
        groups.push({ date: op.date, items: [op] });
      }
    }
    return groups;
  }, [operations]);

  const handleAjouterNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!noteDetails.trim()) {
      toast.error("Veuillez saisir le contenu de votre note.");
      return;
    }
    setNoteSaving(true);
    try {
      await apiFetch<JournalOperationItem>("/api/journal", {
        method: "POST",
        body: JSON.stringify({
          date: noteDate,
          details: noteDetails.trim(),
          resultat: noteResultat.trim() || null,
        }),
      });
      setNoteDetails("");
      setNoteResultat("");
      toast.success("Note libre ajoutée au journal.");
      setOffset(0);
      await Promise.all([chargerJournal(), chargerCampagnes()]);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'ajouter la note libre.",
      );
    } finally {
      setNoteSaving(false);
    }
  };

  const reinitialiserFormCampagne = () => {
    setEditingCampagneId(null);
    setCampNom("");
    setCampDateDebut(`${currentYear}-01-01`);
    setCampDateFin(`${currentYear}-12-31`);
  };

  const handleSoumettreCampagne = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!campNom.trim()) {
      toast.error("Le nom de la campagne est obligatoire.");
      return;
    }
    if (campDateDebut && campDateFin && campDateDebut > campDateFin) {
      toast.error(
        "La date de début doit être antérieure ou égale à la date de fin.",
      );
      return;
    }

    setCampSaving(true);
    try {
      if (editingCampagneId !== null) {
        await apiFetch<CampagneItem>(`/api/campagnes/${editingCampagneId}`, {
          method: "PATCH",
          body: JSON.stringify({
            nom: campNom.trim(),
            dateDebut: campDateDebut,
            dateFin: campDateFin,
          }),
        });
        toast.success("Campagne mise à jour.");
      } else {
        const created = await apiFetch<CampagneItem>("/api/campagnes", {
          method: "POST",
          body: JSON.stringify({
            nom: campNom.trim(),
            dateDebut: campDateDebut || undefined,
            dateFin: campDateFin || undefined,
          }),
        });
        toast.success(`Campagne « ${created.nom} » créée.`);
      }
      reinitialiserFormCampagne();
      await Promise.all([chargerCampagnes(), chargerJournal()]);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'enregistrer la campagne.",
      );
    } finally {
      setCampSaving(false);
    }
  };

  const handleSupprimerCampagne = async (camp: CampagneItem) => {
    if (
      !window.confirm(
        `Supprimer la campagne « ${camp.nom} » ? Les opérations du journal seront conservées.`,
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/campagnes/${camp.id}`, { method: "DELETE" });
      if (selectedCampagneId === String(camp.id)) {
        setSelectedCampagneId("");
        setOffset(0);
      }
      if (editingCampagneId === camp.id) {
        reinitialiserFormCampagne();
      }
      toast.success(`Campagne « ${camp.nom} » supprimée.`);
      await chargerCampagnes();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de supprimer cette campagne.",
      );
    }
  };

  const hasFiltresActifs =
    selectedCampagneId !== "" ||
    filtreType !== "" ||
    filtreDateDebut !== "" ||
    filtreDateFin !== "" ||
    rechercheAppliquee !== "";

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-5">
      {/* En-tête + Sélecteur de campagne */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Journal &amp; Campagnes
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Traçabilité chronologique de toutes les opérations de la serre et
            notes d&apos;observation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5">
            <CalendarRange
              className="h-4 w-4 shrink-0 text-[var(--color-foret)]"
              aria-hidden="true"
            />
            <select
              aria-label="Filtrer par campagne"
              value={selectedCampagneId}
              onChange={(e) => {
                setSelectedCampagneId(e.target.value);
                setOffset(0);
              }}
              className="bg-transparent pr-2 text-sm font-semibold text-[var(--color-ink)] focus:outline-none"
            >
              <option value="">Toutes les campagnes</option>
              {campagnes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nom} ({formatDateFr(c.dateDebut)} –{" "}
                  {formatDateFr(c.dateFin)} · {c.nombreOperations})
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="secondary"
            size="sm"
            icon={<FolderKanban className="h-4 w-4" />}
            onClick={() => {
              reinitialiserFormCampagne();
              setCampagnesModalOpen(true);
            }}
          >
            Gérer les campagnes
          </Button>
        </div>
      </div>

      {campagneActive && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-foret)]/30 bg-[var(--color-foret-light)]/70 px-4 py-2.5 text-sm text-[var(--color-foret-dark)]">
          <span>
            Campagne sélectionnée : <strong>{campagneActive.nom}</strong> · du{" "}
            <strong>{formatDateFr(campagneActive.dateDebut)}</strong> au{" "}
            <strong>{formatDateFr(campagneActive.dateFin)}</strong> (
            {campagneActive.nombreOperations} opération
            {campagneActive.nombreOperations > 1 ? "s" : ""})
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedCampagneId("");
              setOffset(0);
            }}
            className="text-xs font-semibold underline hover:no-underline"
          >
            Afficher tout le journal
          </button>
        </div>
      )}

      {errorMessage && (
        <ToastBanner
          type="error"
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}

      {/* Formulaire rapide en haut : Ajouter une note libre datée (F-TR-02) */}
      <Card>
        <CardHeader className="pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <NotebookPen className="h-4 w-4 text-[var(--color-graine)]" />
              <span>Ajouter une note libre datée</span>
            </CardTitle>
            <CardDescription>
              Consignez une observation météo, un comportement de culture, une
              idée d&apos;amélioration ou un incident.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleAjouterNote(e)}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-3 lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Date *
              </label>
              <input
                type="date"
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-9 lg:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Observation / note *
              </label>
              <input
                type="text"
                value={noteDetails}
                onChange={(e) => setNoteDetails(e.target.value)}
                placeholder="Ex. Gelée matinale -2 °C, voile d'hivernage posé sur Bac B1..."
                required
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-8 lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Résultat / suivi (optionnel)
              </label>
              <input
                type="text"
                value={noteResultat}
                onChange={(e) => setNoteResultat(e.target.value)}
                placeholder="Ex. Plants protégés"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4 lg:col-span-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                icon={<Send className="h-4 w-4" />}
                loading={noteSaving}
              >
                Noter
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filtres du journal (F-TR-01) */}
      <Card padding="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRechercheAppliquee(filtreRecherche);
            setOffset(0);
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
        >
          <div className="lg:col-span-3">
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--color-ink-muted)]">
              <Filter className="h-3.5 w-3.5 text-[var(--color-foret)]" />
              Type d&apos;opération
            </label>
            <select
              value={filtreType}
              onChange={(e) => {
                setFiltreType(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous les types ({TYPES_OPERATION.length})</option>
              {TYPES_OPERATION.map((t) => (
                <option key={t} value={t}>
                  {TYPE_OPERATION_STYLES[t].label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)]">
              Du
            </label>
            <input
              type="date"
              value={filtreDateDebut}
              onChange={(e) => {
                setFiltreDateDebut(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)]">
              Au
            </label>
            <input
              type="date"
              value={filtreDateFin}
              onChange={(e) => {
                setFiltreDateFin(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)]">
              Recherche texte
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filtreRecherche}
                onChange={(e) => setFiltreRecherche(e.target.value)}
                placeholder="Variété, détail, résultat..."
                className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 lg:col-span-2 lg:justify-end">
            <Button type="submit" variant="primary" size="sm">
              Filtrer
            </Button>
            {hasFiltresActifs && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<X className="h-4 w-4" />}
                onClick={() => {
                  setSelectedCampagneId("");
                  setFiltreType("");
                  setFiltreDateDebut("");
                  setFiltreDateFin("");
                  setFiltreRecherche("");
                  setRechercheAppliquee("");
                  setOffset(0);
                }}
              >
                Effacer
              </Button>
            )}
          </div>
        </form>
      </Card>

      {/* Fil chronologique des opérations */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)] sm:text-sm">
          <span>
            <strong className="text-[var(--color-ink)]">{total}</strong>{" "}
            opération{total > 1 ? "s" : ""} enregistrée{total > 1 ? "s" : ""}
          </span>
          <Button
            variant="ghost"
            size="xs"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void chargerJournal()}
            loading={loading}
          >
            Actualiser
          </Button>
        </div>

        {loading ? (
          <Card>
            <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
              Chargement du fil chronologique...
            </p>
          </Card>
        ) : operations.length === 0 ? (
          <EmptyState
            title="Aucune opération dans cette vue"
            description="Ajoutez une note libre ci-dessus ou ajustez les filtres de campagne, de type ou de dates."
            icon={<NotebookPen className="h-5 w-5" />}
          />
        ) : (
          <div className="space-y-4">
            {operationsParDate.map((groupe) => (
              <div key={groupe.date} className="space-y-2">
                <div className="sticky top-14 z-10 inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white/95 px-3 py-1 text-xs font-bold text-[var(--color-foret)] shadow-2xs backdrop-blur-xs lg:top-2">
                  <span>{formatDateFr(groupe.date)}</span>
                  <span className="text-[var(--color-ink-muted)] font-normal">
                    ({groupe.items.length})
                  </span>
                </div>

                <div className="relative space-y-2.5 border-l-2 border-[var(--color-border)] pl-4 ml-2.5">
                  {groupe.items.map((op) => {
                    const style = TYPE_OPERATION_STYLES[op.typeOperation];
                    return (
                      <article
                        key={op.id}
                        className="relative rounded-2xl border border-[var(--color-border)] bg-white p-3.5 shadow-2xs"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-5 -left-[23px] h-3 w-3 rounded-full border-2 border-white ${style.dot}`}
                        />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}
                            >
                              {style.label}
                            </span>
                            {op.resultat && (
                              <span className="rounded-lg bg-[var(--color-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--color-ink)]">
                                {op.resultat}
                              </span>
                            )}
                          </div>
                          {op.operationSource && (
                            <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                              {op.operationSource}
                            </span>
                          )}
                        </div>

                        {op.details && (
                          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink)]">
                            {op.details}
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Pagination */}
            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between rounded-2xl border border-[var(--color-border)] bg-white px-4 py-3 text-xs sm:text-sm">
                <span className="text-[var(--color-ink-muted)]">
                  Page {currentPage} / {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  >
                    Précédent
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={offset + PAGE_SIZE >= total}
                    onClick={() => setOffset(offset + PAGE_SIZE)}
                  >
                    Suivant
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODALE : Gestion CRUD des Campagnes (F-TR-03) */}
      <Modal
        open={campagnesModalOpen}
        onClose={() => setCampagnesModalOpen(false)}
        title="Gérer les campagnes"
        description="Définissez des périodes libres (année civile, printemps-été, saison d'hiver…). Les opérations du journal y sont rattachées dynamiquement par date."
        size="lg"
      >
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleSoumettreCampagne(e)}
            className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                {editingCampagneId !== null
                  ? "Modifier la campagne"
                  : "Nouvelle campagne"}
              </h3>
              {editingCampagneId !== null && (
                <button
                  type="button"
                  onClick={reinitialiserFormCampagne}
                  className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
                >
                  Annuler l&apos;édition
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Nom de la campagne *
                </label>
                <input
                  type="text"
                  value={campNom}
                  onChange={(e) => setCampNom(e.target.value)}
                  placeholder={`Ex. Saison ${currentYear}, Printemps-Été ${currentYear}...`}
                  required
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Date de début *
                </label>
                <input
                  type="date"
                  value={campDateDebut}
                  onChange={(e) => setCampDateDebut(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Date de fin *
                </label>
                <input
                  type="date"
                  value={campDateFin}
                  onChange={(e) => setCampDateFin(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>

              <div className="flex items-end">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  loading={campSaving}
                  icon={
                    editingCampagneId !== null ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )
                  }
                >
                  {editingCampagneId !== null ? "Mettre à jour" : "Créer"}
                </Button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              Campagnes existantes ({campagnes.length})
            </h3>
            {campagnes.length === 0 ? (
              <EmptyState
                title="Aucune campagne enregistrée"
                description="Créez une première campagne pour regrouper les opérations d'une saison."
              />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-white">
                {campagnes.map((camp) => (
                  <li
                    key={camp.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--color-ink)]">
                        {camp.nom}
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Du {formatDateFr(camp.dateDebut)} au{" "}
                        {formatDateFr(camp.dateFin)} ·{" "}
                        <strong className="text-[var(--color-ink)]">
                          {camp.nombreOperations}
                        </strong>{" "}
                        opération{camp.nombreOperations > 1 ? "s" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="xs"
                        variant={
                          selectedCampagneId === String(camp.id)
                            ? "primary"
                            : "secondary"
                        }
                        onClick={() => {
                          setSelectedCampagneId(String(camp.id));
                          setOffset(0);
                          setCampagnesModalOpen(false);
                        }}
                      >
                        Consulter
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                        aria-label={`Modifier ${camp.nom}`}
                        onClick={() => {
                          setEditingCampagneId(camp.id);
                          setCampNom(camp.nom);
                          setCampDateDebut(camp.dateDebut);
                          setCampDateFin(camp.dateFin);
                        }}
                      />
                      <Button
                        size="xs"
                        variant="ghost"
                        icon={
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        }
                        aria-label={`Supprimer ${camp.nom}`}
                        onClick={() => void handleSupprimerCampagne(camp)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
