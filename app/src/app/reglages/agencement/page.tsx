import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LayoutEditor } from "@/components/serre";

export default function AgencementSerrePage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/serre"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foret)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retour au plan de la serre</span>
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Paramétrage de l&apos;agencement 2D
          </h1>
        </div>
      </div>

      <LayoutEditor />
    </div>
  );
}
