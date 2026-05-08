import { MongoClient, type Document, type FindOptions, type MongoClientOptions } from "mongodb";
import {
  normalizeMongoLimit,
  validateMongoAggregationPipeline,
  validateMongoFilter,
  validateMongoNamespace,
} from "../../security/mongodb-policy.js";
import { isMongodbConfigured, type MongodbConfig } from "./config.js";

export interface MongodbAdapter {
  engine: "mongodb";
  listDatabases(): Promise<unknown>;
  listCollections(): Promise<unknown>;
  find(input: MongoFindInput): Promise<unknown>;
  count(input: MongoCountInput): Promise<unknown>;
  aggregate(input: MongoAggregateInput): Promise<unknown>;
  indexes(collection: string): Promise<unknown>;
  dbStats(): Promise<unknown>;
  explain(input: MongoExplainInput): Promise<unknown>;
  collectionSchema(input: MongoCollectionSchemaInput): Promise<unknown>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

export interface MongoFindInput {
  collection: string;
  filter?: Document;
  projection?: Document;
  sort?: Document;
  limit?: number;
  skip?: number;
}

export interface MongoCountInput {
  collection: string;
  filter?: Document;
}

export interface MongoAggregateInput {
  collection: string;
  pipeline: Document[];
  limit?: number;
}

export interface MongoExplainInput {
  collection: string;
  operation: "find" | "aggregate";
  filter?: Document;
  pipeline?: Document[];
  limit?: number;
}

export interface MongoCollectionSchemaInput {
  collection: string;
  sampleSize?: number;
}

export function createMongodbAdapter(config: MongodbConfig): MongodbAdapter {
  let client: MongoClient | null = null;

  function assertConfigured() {
    if (!isMongodbConfigured(config)) {
      throw new Error("MongoDB is not configured. Set MONGODB_URI and MONGODB_DATABASE.");
    }
  }

  async function getClient() {
    assertConfigured();

    if (!client) {
      const options: MongoClientOptions = {
        appName: "data-mcp-server",
        connectTimeoutMS: config.connectTimeoutMs,
        serverSelectionTimeoutMS: config.connectTimeoutMs,
        maxPoolSize: config.maxPoolSize,
        readPreference: "secondaryPreferred",
        retryWrites: false,
      };

      client = new MongoClient(config.uri ?? "", options);
    }

    await client.connect();
    return client;
  }

  async function getDb() {
    const namespaceValidation = validateMongoNamespace(config.database);
    if (!namespaceValidation.isValid) throw new Error(namespaceValidation.error);

    const mongo = await getClient();
    return mongo.db(config.database);
  }

  function assertCollection(collection: string) {
    const namespaceValidation = validateMongoNamespace(config.database, collection);
    if (!namespaceValidation.isValid) throw new Error(namespaceValidation.error);
  }

  return {
    engine: "mongodb",

    async listDatabases() {
      const mongo = await getClient();
      return mongo.db().admin().listDatabases({ nameOnly: true, maxTimeMS: config.queryTimeoutMs });
    },

    async listCollections() {
      const db = await getDb();
      return db.listCollections({}, { nameOnly: true }).toArray();
    },

    async find(input) {
      assertCollection(input.collection);
      const filter = input.filter ?? {};
      const validation = validateMongoFilter(filter);
      if (!validation.isValid) throw new Error(validation.error);

      const limit = normalizeMongoLimit(input.limit, config.maxDocuments, config.maxDocuments);
      const options: FindOptions = {
        projection: input.projection,
        sort: input.sort,
        skip: input.skip,
        limit,
        maxTimeMS: config.queryTimeoutMs,
      };

      const db = await getDb();
      return db.collection(input.collection).find(filter, options).toArray();
    },

    async count(input) {
      assertCollection(input.collection);
      const filter = input.filter ?? {};
      const validation = validateMongoFilter(filter);
      if (!validation.isValid) throw new Error(validation.error);

      const db = await getDb();
      return db.collection(input.collection).countDocuments(filter, { maxTimeMS: config.queryTimeoutMs });
    },

    async aggregate(input) {
      assertCollection(input.collection);
      const validation = validateMongoAggregationPipeline(input.pipeline);
      if (!validation.isValid) throw new Error(validation.error);

      const limit = normalizeMongoLimit(input.limit, config.maxDocuments, config.maxDocuments);
      const pipeline = withResultLimit(input.pipeline, limit);

      const db = await getDb();
      return db.collection(input.collection).aggregate(pipeline, { maxTimeMS: config.queryTimeoutMs }).toArray();
    },

    async indexes(collection) {
      assertCollection(collection);
      const db = await getDb();
      return db.collection(collection).indexes({ maxTimeMS: config.queryTimeoutMs });
    },

    async dbStats() {
      const db = await getDb();
      return db.stats({ maxTimeMS: config.queryTimeoutMs });
    },

    async explain(input) {
      assertCollection(input.collection);
      const db = await getDb();

      if (input.operation === "aggregate") {
        const pipeline = input.pipeline ?? [];
        const validation = validateMongoAggregationPipeline(pipeline);
        if (!validation.isValid) throw new Error(validation.error);

        const limit = normalizeMongoLimit(input.limit, config.maxDocuments, config.maxDocuments);
        return db.collection(input.collection).aggregate(withResultLimit(pipeline, limit), { maxTimeMS: config.queryTimeoutMs }).explain("executionStats");
      }

      const filter = input.filter ?? {};
      const validation = validateMongoFilter(filter);
      if (!validation.isValid) throw new Error(validation.error);

      const limit = normalizeMongoLimit(input.limit, config.maxDocuments, config.maxDocuments);
      return db.collection(input.collection).find(filter, { limit, maxTimeMS: config.queryTimeoutMs }).explain("executionStats");
    },

    async collectionSchema(input) {
      assertCollection(input.collection);
      const sampleSize = normalizeMongoLimit(input.sampleSize, 25, Math.min(config.maxDocuments, 100));
      const db = await getDb();
      const docs = await db.collection(input.collection).find({}, { limit: sampleSize, maxTimeMS: config.queryTimeoutMs }).toArray();

      return inferSchema(docs);
    },

    async healthCheck() {
      if (!isMongodbConfigured(config)) return false;

      const db = await getDb();
      const result = await db.command({ ping: 1 }, { timeoutMS: config.queryTimeoutMs });
      return result.ok === 1;
    },

    async close() {
      await client?.close();
      client = null;
    },
  };
}

function inferSchema(docs: Document[]) {
  const fields: Record<string, Set<string>> = {};

  for (const doc of docs) {
    collectFieldTypes(doc, fields);
  }

  return {
    sampleSize: docs.length,
    fields: Object.fromEntries(
      Object.entries(fields).map(([field, types]) => [field, [...types].sort()]),
    ),
  };
}

function withResultLimit(pipeline: Document[], limit: number) {
  const finalLimit = pipeline.at(-1)?.$limit;

  if (typeof finalLimit === "number" && Number.isFinite(finalLimit) && finalLimit > 0 && finalLimit <= limit) {
    return pipeline;
  }

  return [...pipeline, { $limit: limit }];
}

function collectFieldTypes(value: unknown, fields: Record<string, Set<string>>, prefix = "") {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;

  for (const [key, nestedValue] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    fields[path] ??= new Set();
    fields[path].add(getMongoValueType(nestedValue));

    if (nestedValue && typeof nestedValue === "object" && !Array.isArray(nestedValue)) {
      collectFieldTypes(nestedValue, fields, path);
    }
  }
}

function getMongoValueType(value: unknown) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (value instanceof Date) return "date";
  if (value && typeof value === "object" && "_bsontype" in value) {
    return String((value as { _bsontype: unknown })._bsontype);
  }

  return typeof value;
}
