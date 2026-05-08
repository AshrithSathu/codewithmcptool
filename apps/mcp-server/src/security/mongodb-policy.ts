import type { Document } from "mongodb";

export const MONGODB_FORBIDDEN_QUERY_OPERATORS = new Set([
  "$accumulator",
  "$function",
  "$where",
]);
export const MONGODB_FORBIDDEN_AGGREGATION_STAGES = new Set(["$out", "$merge"]);
export const MONGODB_FORBIDDEN_AGGREGATION_OPERATORS = new Set([
  "$accumulator",
  "$function",
  "$where",
]);

export interface MongoValidationResult {
  isValid: boolean;
  error?: string;
}

export function validateMongoNamespace(database: string, collection?: string): MongoValidationResult {
  if (!database.trim()) {
    return invalid("MongoDB database is required.");
  }

  if (database.includes("\0") || database.includes("/") || database.includes("\\")) {
    return invalid("MongoDB database name contains unsupported characters.");
  }

  if (collection !== undefined && !collection.trim()) {
    return invalid("MongoDB collection is required.");
  }

  if (collection?.includes("\0")) {
    return invalid("MongoDB collection name contains unsupported characters.");
  }

  return { isValid: true };
}

export function validateMongoFilter(filter: Document): MongoValidationResult {
  return validateDocument(filter, MONGODB_FORBIDDEN_QUERY_OPERATORS, "MongoDB query");
}

export function validateMongoAggregationPipeline(pipeline: Document[]): MongoValidationResult {
  if (!Array.isArray(pipeline)) {
    return invalid("MongoDB aggregation pipeline must be an array.");
  }

  for (const [index, stage] of pipeline.entries()) {
    if (!isPlainObject(stage)) {
      return invalid(`MongoDB aggregation stage ${index} must be an object.`);
    }

    const stageKeys = Object.keys(stage);
    if (stageKeys.length !== 1) {
      return invalid(`MongoDB aggregation stage ${index} must contain exactly one stage operator.`);
    }

    const stageOperator = stageKeys[0];
    if (!stageOperator?.startsWith("$")) {
      return invalid(`MongoDB aggregation stage ${index} must use a stage operator.`);
    }

    if (MONGODB_FORBIDDEN_AGGREGATION_STAGES.has(stageOperator)) {
      return invalid(`MongoDB aggregation stage ${stageOperator} is not allowed.`);
    }

    const nestedValidation = validateDocument(
      stage,
      MONGODB_FORBIDDEN_AGGREGATION_OPERATORS,
      "MongoDB aggregation",
    );

    if (!nestedValidation.isValid) return nestedValidation;
  }

  return { isValid: true };
}

export function normalizeMongoLimit(value: number | undefined, defaultLimit: number, maxLimit: number) {
  if (!Number.isFinite(value) || value === undefined) return defaultLimit;
  return Math.min(Math.max(Math.trunc(value), 1), maxLimit);
}

function validateDocument(
  value: unknown,
  forbiddenOperators: ReadonlySet<string>,
  context: string,
): MongoValidationResult {
  if (Array.isArray(value)) {
    for (const item of value) {
      const validation = validateDocument(item, forbiddenOperators, context);
      if (!validation.isValid) return validation;
    }

    return { isValid: true };
  }

  if (!isPlainObject(value)) return { isValid: true };

  for (const [key, nestedValue] of Object.entries(value)) {
    if (forbiddenOperators.has(key)) {
      return invalid(`${context} operator ${key} is not allowed.`);
    }

    const validation = validateDocument(nestedValue, forbiddenOperators, context);
    if (!validation.isValid) return validation;
  }

  return { isValid: true };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function invalid(error: string): MongoValidationResult {
  return { isValid: false, error };
}
