import { z } from "zod/v3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Document } from "mongodb";
import { auditToolCall, jsonContent } from "../../server/response.js";
import { getToolRequestHeaders, type McpToolExtra } from "../../server/request-context.js";
import { redactSecrets } from "../../security/redaction.js";
import { getWorkspaceIdPlaceholder } from "../../tenants/tenant-config.js";
import { createMongodbAdapter, type MongodbAdapter } from "./adapter.js";
import { loadMongodbConfigFromHeaders } from "./config.js";

const documentSchema = z.record(z.unknown());
const pipelineSchema = z.array(documentSchema).max(100);

export function registerMongodbTools(server: McpServer) {
  registerMongodbFindTool(server);
  registerMongodbAggregateTool(server);
  registerMongodbCountTool(server);
  registerMongodbListDatabasesTool(server);
  registerMongodbListCollectionsTool(server);
  registerMongodbCollectionIndexesTool(server);
  registerMongodbCollectionSchemaTool(server);
  registerMongodbDbStatsTool(server);
  registerMongodbExplainTool(server);
}

function registerMongodbFindTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_find",
    "[MongoDB/Database] Find documents in a collection. Read-only and result-capped.",
    {
      collection: z.string().min(1).describe("Collection name."),
      filter: documentSchema.optional().describe("MongoDB find filter. $where is rejected."),
      projection: documentSchema.optional().describe("Optional MongoDB projection."),
      sort: documentSchema.optional().describe("Optional MongoDB sort object."),
      limit: z.number().int().positive().max(1_000).optional().describe("Maximum documents to return."),
      skip: z.number().int().nonnegative().optional().describe("Documents to skip."),
    },
    async (args: MongoFindArgs, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      documents: redactSecrets(await adapter.find(args)),
    }),
  );
}

function registerMongodbAggregateTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_aggregate",
    "[MongoDB/Database] Run a read-only aggregation pipeline. $out, $merge, $function, and $accumulator are rejected.",
    {
      collection: z.string().min(1).describe("Collection name."),
      pipeline: pipelineSchema.describe("MongoDB aggregation pipeline."),
      limit: z.number().int().positive().max(1_000).optional().describe("Fallback limit appended when the pipeline has no final $limit."),
    },
    async (args: MongoAggregateArgs, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      documents: redactSecrets(await adapter.aggregate(args)),
    }),
  );
}

function registerMongodbCountTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_count",
    "[MongoDB/Database] Count documents in a collection.",
    {
      collection: z.string().min(1).describe("Collection name."),
      filter: documentSchema.optional().describe("MongoDB count filter. $where is rejected."),
    },
    async (args: MongoCountArgs, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      count: await adapter.count(args),
    }),
  );
}

function registerMongodbListDatabasesTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_list_databases",
    "[MongoDB/Database] List database names visible to the configured user.",
    {},
    async (_args: Record<string, never>, adapter) => ({
      ok: true,
      engine: adapter.engine,
      databases: redactSecrets(await adapter.listDatabases()),
    }),
  );
}

function registerMongodbListCollectionsTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_list_collections",
    "[MongoDB/Database] List collections in the configured database.",
    {},
    async (_args: Record<string, never>, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collections: redactSecrets(await adapter.listCollections()),
    }),
  );
}

function registerMongodbCollectionIndexesTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_collection_indexes",
    "[MongoDB/Database] List indexes for a collection.",
    {
      collection: z.string().min(1).describe("Collection name."),
    },
    async (args: { collection: string }, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      indexes: redactSecrets(await adapter.indexes(args.collection)),
    }),
  );
}

function registerMongodbCollectionSchemaTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_collection_schema",
    "[MongoDB/Database] Infer field names and types from a small sample of collection documents.",
    {
      collection: z.string().min(1).describe("Collection name."),
      sampleSize: z.number().int().positive().max(100).optional().describe("Number of documents to sample."),
    },
    async (args: MongoCollectionSchemaArgs, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      schema: redactSecrets(await adapter.collectionSchema(args)),
    }),
  );
}

function registerMongodbDbStatsTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_db_stats",
    "[MongoDB/Database] Get stats for the configured database.",
    {},
    async (_args: Record<string, never>, adapter) => ({
      ok: true,
      engine: adapter.engine,
      stats: redactSecrets(await adapter.dbStats()),
    }),
  );
}

function registerMongodbExplainTool(server: McpServer) {
  registerAuditedMongodbTool(
    server,
    "mongodb_explain",
    "[MongoDB/Database] Explain a read-only find or aggregation query.",
    {
      collection: z.string().min(1).describe("Collection name."),
      operation: z.enum(["find", "aggregate"]).describe("Operation to explain."),
      filter: documentSchema.optional().describe("Find filter when operation is find."),
      pipeline: pipelineSchema.optional().describe("Aggregation pipeline when operation is aggregate."),
      limit: z.number().int().positive().max(1_000).optional().describe("Find limit."),
    },
    async (args: MongoExplainArgs, adapter) => ({
      ok: true,
      engine: adapter.engine,
      collection: args.collection,
      explain: redactSecrets(await adapter.explain(args)),
    }),
  );
}

type MongoFindArgs = {
  collection: string;
  filter?: Document;
  projection?: Document;
  sort?: Document;
  limit?: number;
  skip?: number;
};

type MongoAggregateArgs = {
  collection: string;
  pipeline: Document[];
  limit?: number;
};

type MongoCountArgs = {
  collection: string;
  filter?: Document;
};

type MongoCollectionSchemaArgs = {
  collection: string;
  sampleSize?: number;
};

type MongoExplainArgs = {
  collection: string;
  operation: "find" | "aggregate";
  filter?: Document;
  pipeline?: Document[];
  limit?: number;
};

function registerAuditedMongodbTool<TArgs extends Record<string, unknown>>(
  server: McpServer,
  toolName: string,
  description: string,
  inputSchema: z.ZodRawShape,
  handler: (args: TArgs, adapter: MongodbAdapter) => Promise<unknown>,
) {
  server.registerTool(
    toolName,
    {
      description,
      inputSchema,
    },
    async (args, extra) => {
      const startedAt = Date.now();
      let success = false;
      let adapter: MongodbAdapter | null = null;

      try {
        adapter = createMongodbAdapter(loadMongodbConfigFromHeaders(getToolRequestHeaders(extra as McpToolExtra)));
        const result = await handler(args as TArgs, adapter);
        success = Boolean(result && typeof result === "object" && "ok" in result && result.ok === true);

        return jsonContent(result);
      } catch (error) {
        return jsonContent({
          ok: false,
          engine: "mongodb",
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        await adapter?.close().catch(() => undefined);
        auditToolCall({
          toolName,
          engine: "mongodb",
          durationMs: Date.now() - startedAt,
          success,
          workspaceId: getWorkspaceIdPlaceholder(),
        });
      }
    },
  );
}
