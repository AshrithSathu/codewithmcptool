# Deploy To Railway

Railway is the recommended hosted deployment target for this project. It runs the server as a normal Node.js/Docker service, so all integrations work: Postgres, MySQL, Redis, Convex, and PostHog.

## What Was Added

| File | Purpose |
| --- | --- |
| `Dockerfile` | Builds and runs the Node MCP server on port `8080`. |
| `.dockerignore` | Keeps local/dev files out of the container image. |
| `railway.json` | Tells Railway to build from the Dockerfile and health check `/health`. |

## Prerequisites

- Railway project and service.
- One test MCP bearer token.
- Optional user-owned integration credentials for local or single-tenant testing.

## Configure Variables

Generate a token locally:

```sh
openssl rand -hex 32
```

Set it in the Railway service variables:

```txt
MCP_TOKEN=<generated-token>
PORT=8080
```

For hosted multi-user testing, keep integration credentials in MCP client headers. Do not store user database/API keys in Railway variables unless this is a trusted single-tenant deployment.

For single-tenant or local-style deployment, you can also set any of these Railway variables:

```env
POSTGRES_URL=postgres://readonly_user:password@host:5432/database?sslmode=require
MYSQL_URL=mysql://readonly_user:password@host:3306/database
REDIS_URL=redis://readonly_user:password@host:6379/0
CONVEX_URL=https://your-deployment.convex.cloud
CONVEX_DEPLOY_KEY=prod:your-deployment|...
POSTHOG_HOST=https://us.posthog.com
POSTHOG_PROJECT_ID=12345
POSTHOG_PERSONAL_API_KEY=phx_...
```

## Deploy

Deploy from the Railway dashboard by connecting this repository. Railway can automatically deploy the connected branch whenever you push to GitHub.

This repo also includes GitHub Actions CI in `.github/workflows/ci.yml`. It runs on every push and pull request:

- `pnpm install --frozen-lockfile`
- `pnpm build`
- `pnpm test`
- `docker build -t data-mcp-ci .`

If you want CI to block bad deployments, deploy from a protected branch such as `main` and require the `CI / Build And Test` check before merging. Direct pushes to the Railway-connected branch may still trigger Railway even if CI later fails.

You can also deploy manually from the CLI:

```sh
railway link
railway up
```

If the project is already linked, `railway up` is enough.

Generate a public Railway domain for the service. Your MCP endpoint will be:

```txt
https://<your-railway-domain>/mcp
```

Health endpoint:

```sh
curl https://<your-railway-domain>/health
```

`/health/all` may show integrations as unavailable unless server-owned env credentials are configured. That is expected for hosted tests where users pass integration credentials as MCP headers.

## Test User MCP Config

Give the test user the deployed `/mcp` URL and the `MCP_TOKEN`. They can choose only the integrations they need.

PostHog-only example:

```json
{
  "mcpServers": {
    "data-mcp-test": {
      "url": "https://<your-railway-domain>/mcp",
      "headers": {
        "Authorization": "Bearer <MCP_TOKEN>",
        "X-MCP-Integrations": "posthog",
        "X-PostHog-Host": "https://us.posthog.com",
        "X-PostHog-Project-Id": "12345",
        "X-PostHog-Personal-Api-Key": "phx_..."
      }
    }
  }
}
```

Postgres plus Redis example:

```json
{
  "mcpServers": {
    "data-mcp-test": {
      "url": "https://<your-railway-domain>/mcp",
      "headers": {
        "Authorization": "Bearer <MCP_TOKEN>",
        "X-MCP-Integrations": "postgres,redis",
        "X-Postgres-Url": "postgres://readonly_user:password@host:5432/database?sslmode=require",
        "X-Redis-Url": "redis://readonly_user:password@host:6379/0"
      }
    }
  }
}
```

## Test With MCP Inspector

Run Inspector locally:

```sh
npx @modelcontextprotocol/inspector@latest
```

Connect to:

```txt
https://<your-railway-domain>/mcp
```

Add the same headers from the MCP config above, then list tools. The visible tool list should only include the integrations in `X-MCP-Integrations` that also have enough credentials.

## Production Notes

- Use a long random `MCP_TOKEN` for testing.
- Move from a shared `MCP_TOKEN` to OAuth or per-workspace tokens before public launch.
- Add rate limits before public launch.
- Use read-only database users and read replicas.
- Use Redis ACL users restricted to read-only commands.
- Treat Convex deploy keys and PostHog personal API keys as high-privilege secrets.
