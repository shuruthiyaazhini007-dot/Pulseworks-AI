# PulseWorks AI

The project keeps its code separated into two workspaces:

- `frontend/`: React/Vite user interface.
- `backend/`: Express API, database adapter, Socket.IO server, and API tests.
- `api/`: Vercel Function entry point that serves the backend.

## Run locally

Requires Node.js 22.13 or newer. Install dependencies from the repository root:

```sh
npm install
```

Copy `backend/.env.example` to `backend/.env` and set a unique `AUTH_SECRET`
(at least 32 characters). Copy `frontend/.env.example` to `frontend/.env` for
local development.

Start the backend in one terminal:

```sh
npm run dev:backend
```

Start the frontend in another terminal:

```sh
npm run dev:frontend
```

The frontend is available at `http://localhost:5173` and the API at
`http://localhost:3000`. Vite proxies local API and WebSocket requests to the
backend. For local development, set `VITE_API_BASE_URL=http://localhost:3000/api`
in `frontend/.env`.

The API uses SQLite locally at `backend/server/data/pulseworks.sqlite` unless
`MONGODB_URI` is configured. MongoDB deployments store uploaded task
attachments in GridFS. AI task summaries are optional; set `OPENAI_API_KEY` in
`backend/.env`. `OPENAI_MODEL` defaults to `gpt-4o-mini`. The key stays on the
server and is never included in the frontend bundle.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the backend environment to bootstrap
an administrator. The password must be at least 12 characters; public
registration always assigns the `member` role.

Authentication uses a signed JWT in an HttpOnly cookie. Local development uses
SameSite=Strict; production uses Secure SameSite=None cookies and an exact
`APP_ORIGIN` allowlist.

## Deploy frontend and backend together on Vercel

Create one Vercel project using the **repository root** as its Root Directory.
The root `vercel.json` selects Vercel's **Other** framework preset, builds
`frontend/` as static output, and routes `/api/*` to the Node.js function in
`api/[...path].js`.

Create a MongoDB Atlas database, then configure these Vercel environment
variables:

- `MONGODB_URI`: Atlas connection string.
- `MONGODB_DATABASE`: database name, for example `pulseworks`.
- `AUTH_SECRET`: unique secret of at least 32 characters.
- `APP_ORIGIN`: exact deployed HTTPS site origin, with no trailing slash or path
  (for example `https://your-app.vercel.app`).
- `VITE_API_BASE_URL`: `/api` (or leave unset; `/api` is the default).
- `OPENAI_API_KEY`: optional; required only for task summaries.
- `OPENAI_MODEL`: optional; defaults to `gpt-4o-mini`.

Vercel WebSocket support requires Fluid Compute. Enable it in the project's
Function settings if it is not already enabled. The Socket.IO client uses
WebSocket transport for Vercel. Workspace chat remains in-memory and
ephemeral; without a shared adapter, broadcasts between clients routed to
different function instances are not guaranteed. Add a shared Redis adapter
before relying on chat across multiple instances.

Vercel preview URLs have different origins. Configure the matching
`APP_ORIGIN` for a preview environment if you need authenticated API access
from previews; production should use the exact production domain.

## Validation

From the repository root:

```sh
npm run build
npm run lint
npm test
```
