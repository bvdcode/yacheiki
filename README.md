# Yacheiki

Self-hosted spreadsheets with real-time editing, XLSX import and export, and OpenID Connect. One container serves the .NET API and web app, including the ReCalc editor, WASM engine and fonts. PostgreSQL stores accounts, documents and edits.

## Docker

Create an empty PostgreSQL database and grant the application user permission to run migrations in it. Supply the password through the environment. Use the [Docker Hub image](https://hub.docker.com/r/bvdcode/yacheiki) or build it from the repository root with `docker build -f src/Yacheiki.Server/Dockerfile -t bvdcode/yacheiki:latest src`.

```sh
export YACHEIKI_PG_HOST='<postgres host>'
export YACHEIKI_PG_DATABASE=yacheiki
export YACHEIKI_PG_USERNAME=yacheiki
read -rs -p 'PostgreSQL password ' YACHEIKI_PG_PASSWORD
export YACHEIKI_PG_PASSWORD
docker run -d --name yacheiki --restart unless-stopped -p 127.0.0.1:8080:8080 \
  -e YACHEIKI_PG_HOST -e YACHEIKI_PG_DATABASE -e YACHEIKI_PG_USERNAME \
  -e YACHEIKI_PG_PASSWORD bvdcode/yacheiki:latest
```

Open [localhost:8080](http://localhost:8080) and create the first administrator before exposing the service. Check `/health` for readiness. For another database port, set `YACHEIKI_PG_PORT` and pass it to the container. Behind an HTTPS reverse proxy, enable WebSockets for `/api/documents/live` and configure the proxy IP or network in Administration.

## Run locally

Use the .NET 11 SDK, Node.js 26 with npm and PostgreSQL. Set `YACHEIKI_PG_HOST`, `YACHEIKI_PG_DATABASE`, and `YACHEIKI_PG_USERNAME` in the server environment. Supply `YACHEIKI_PG_PASSWORD` if the database requires it. `YACHEIKI_PG_PORT` defaults to 5432. The server applies EF migrations at startup.

From the repository root, build the combined application and run it on loopback.

```sh
dotnet publish src/Yacheiki.Server -c Release -o artifacts/app
cd artifacts/app
dotnet Yacheiki.Server.dll --urls http://localhost:5080
```

Open [Yacheiki](http://localhost:5080) and create the first administrator before allowing other people to connect. Use HTTPS outside localhost. The administration page supports local accounts, a trusted proxy network and OpenID Connect. Register the callback shown on that page with the identity provider.

For development, start `dotnet run --project src/Yacheiki.Server`. In another terminal, run `npm ci` and `npm run dev` in `src/yacheiki.client`. Vite proxies HTTP and SignalR to the server.

## MCP

Enable MCP in your profile, copy the server URL and add it to a Streamable HTTP client with OAuth and dynamic client registration. Review the client name and callback address before allowing access. The endpoint is `/api/mcp`. Use HTTPS except on loopback. Forward the public Host and X-Forwarded-Proto through the trusted reverse proxy and route `/.well-known/`, `/oauth/`, `/mcp/` and `/api/` to Yacheiki.

Access tokens last one hour. Each successful refresh rotates the refresh token and renews the session for 90 days. Clients must store the replacement refresh token. Disconnect one client under **Profile → Security → Active sessions**, or disable MCP to revoke all connections. Keep the same PostgreSQL database and public URL when replacing the container.

- Find spreadsheets with `list_documents`, inspect permissions with `get_document`, create private spreadsheets with `create_document` and rename your own with `rename_document`.
- Use `list_sheets`, then `read_range` with an A1 range or `find_cells` for a text search. Reads return displayed values and original inputs, including formulas on unprotected sheets. Blank cells are omitted.
- Use `write_cells` with address/input pairs or `clear_range` for up to 1,000 cells at a time. Sheet tools add, rename, duplicate and delete sheets. Row and column tools insert or delete up to 1,000 rows or columns starting at a one-based position.

Pass the last returned revision as `expectedRevision` for sheet and cell changes. Each successful edit commits one journal batch. If the revision changed, read the affected cells again before editing. The server enforces the signed-in user's document permissions. MCP does not manage sharing or delete workbooks.

## Collaboration

The browser loads the [ReCalc editor and WebAssembly engine](https://github.com/bvdcode/ReCalc/releases) from the application origin. The client installs one versioned release archive with the editor, engine, TypeScript declarations, icons, fonts and licenses. The npm lockfile pins the archive URL and integrity hash. MCP workbook operations and snapshots use the same engine on the server. The Docker image includes the Node.js runtime.

Each workbook has an ordered PostgreSQL journal. A client submits a batch with the revision it edited. The server checks access and commits the next revision and the batch in one transaction. Retries of the same batch return the original acknowledgement. SignalR announces committed revisions to participants. Clients read missing batches in order and use ReCalc to rebase pending edits after a conflict. Concurrent structural edits trigger a replay after pending changes are acknowledged. Replay resets the local undo history.

The owner can share a workbook by username for viewing or editing. Import and export of XLSX files run in the browser. Every 50 revisions in the owner's editor, the browser requests a snapshot. The server builds it from the saved workbook and journal, with a 16 MiB limit. A failed snapshot does not block journal writes. The journal is retained.

Small edits use JSON requests with a 4 MiB limit. For larger edits the browser splits the encoded batch into 1 MiB parts and gzip-compresses each part. The server assembles and validates the entire multipart request before committing one revision. The uncompressed limit is 32 MiB. Allow up to 33 MiB per request at the reverse proxy. Workbook responses support HTTP compression.

Navigation inside the app commits the active cell and waits for acknowledgement. Unsynced edits live only in the open tab. If the session expires, sign back into the same account in that tab to resume editing. Switching accounts requires discarding the unsynced edits first. OpenID sign-in during recovery opens a separate tab. Access is rechecked before resuming. If only viewing is allowed, download an XLSX copy to keep local changes. The disconnected cloud icon indicates that live updates are paused until the browser reconnects and reads the missing revisions.

The workbook header shows other participants. Select an avatar to jump to that person's sheet and highlighted range. Viewers can participate too. Each account has one color per open workbook. When multiple tabs are open, the most recent selection is shown. SignalR shares the sheet and range without sending draft text. Presence stays in memory and is restored on reconnect.

Run a single application instance for live updates. Notifications use the in-process SignalR hub. The server validates the batch envelope, while spreadsheet operations and formula evaluation are handled by the pinned client engine.

## Checks

Set `YACHEIKI_TEST_POSTGRES` to a PostgreSQL connection string for an isolated test server whose role can create and drop test databases. Each fixture creates its own temporary database.

```sh
dotnet build src/Yacheiki.slnx
dotnet test src/Yacheiki.Tests
cd src/yacheiki.client
npm ci
npm run lint
npm run test
npm run build
```
