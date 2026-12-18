# Yacheiki

Self-hosted spreadsheets with real-time editing, XLSX import and export, and OpenID Connect. One container serves the .NET API and web app, including the OpenCalc editor, WASM engine and fonts. PostgreSQL stores accounts, documents and edits.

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

Use the .NET 11 SDK, Node.js 26 with npm, Git, and PostgreSQL. Set `YACHEIKI_PG_HOST`, `YACHEIKI_PG_DATABASE`, and `YACHEIKI_PG_USERNAME` in the server environment. Supply `YACHEIKI_PG_PASSWORD` if the database requires it. `YACHEIKI_PG_PORT` defaults to 5432. The server applies EF migrations at startup.

From the repository root, build the combined application and run it on loopback.

```sh
dotnet publish src/Yacheiki.Server -c Release -o artifacts/app
cd artifacts/app
dotnet Yacheiki.Server.dll --urls http://localhost:5080
```

Open [Yacheiki](http://localhost:5080) and create the first administrator before allowing other people to connect. Use HTTPS outside localhost. The administration page supports local accounts, a trusted proxy network and OpenID Connect. Register the callback shown on that page with the identity provider.

For development, start `dotnet run --project src/Yacheiki.Server`. In another terminal, run `npm ci` and `npm run dev` in `src/yacheiki.client`. Vite proxies HTTP and SignalR to the server.

## Collaboration

The browser runs the [OpenCalc editor and WASM engine](https://github.com/CasualOffice/opencalc/tree/c6e2c05205ee50fe6abf2e3886ece1aa13157452) from the application origin. The build downloads the pinned editor source, checks its commit and bundles the editor, icons, fonts, license and matching engine. The server requires no separate calculation process.

The engine package in `src/yacheiki.client/vendor` is built from that revision with Rust 1.96.0, the `wasm32-unknown-unknown` target and wasm-bindgen CLI 0.2.126. To regenerate it from a clean checkout, run `./scripts/pack-engine.sh <opencalc-directory>` in `src/yacheiki.client` with the absolute path to OpenCalc. Install the resulting package with npm and keep the editor revision in `opencalc.json` in sync.

Each workbook has an ordered PostgreSQL journal. A client submits a batch with the revision it edited. The server checks access and commits the next revision and the batch in one transaction. Retries of the same batch return the original acknowledgement. SignalR announces committed revisions to participants. Clients read missing batches in order and use OpenCalc to rebase pending edits after a conflict. Concurrent structural edits trigger a replay after pending changes are acknowledged. Replay resets the local undo history.

The owner can share a workbook by username for viewing or editing. Import and export of XLSX files run in the browser. The owner's browser writes a snapshot every 50 revisions, up to 16 MiB. A failed snapshot does not block journal writes. The journal is retained.

Small edits use JSON requests with a 4 MiB limit. For larger edits the browser splits the encoded batch into 1 MiB parts and gzip-compresses each part. The server assembles and validates the entire multipart request before committing one revision. The uncompressed limit is 32 MiB. Allow up to 33 MiB per request at the reverse proxy. Workbook responses support HTTP compression.

Navigation inside the app commits the active cell and waits for acknowledgement. Unsynced edits live only in the open tab. If the session expires, sign back into the same account in that tab to resume editing. OpenID sign-in during recovery opens a separate tab. Access is rechecked before resuming. If only viewing is allowed, download an XLSX copy to keep local changes. The disconnected cloud icon indicates that live updates are paused until the browser reconnects and reads the missing revisions.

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
