import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(
    message: string,
    code = "ERREUR_INTERNE",
    statusCode = 500,
    details?: unknown,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "VALIDATION_INVALIDE", 400, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "RESSOURCE_INTROUVABLE", 404, details);
  }
}

export class CapacityError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "CAPACITE_DEPASSEE", 409, details);
  }
}

export class InvalidTransitionError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "TRANSITION_INTERDITE", 422, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "CONFLIT_METIER", 409, details);
  }
}

export interface HttpErrorPayload {
  erreur: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function toHttpResponse(err: unknown): NextResponse<HttpErrorPayload> {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        erreur: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        erreur: {
          code: "VALIDATION_INVALIDE",
          message: "Les données fournies ne respectent pas le format attendu.",
          details: err.flatten(),
        },
      },
      { status: 400 },
    );
  }

  const message =
    err instanceof Error
      ? err.message
      : "Une erreur inattendue s'est produite.";

  return NextResponse.json(
    {
      erreur: {
        code: "ERREUR_INTERNE",
        message,
      },
    },
    { status: 500 },
  );
}
