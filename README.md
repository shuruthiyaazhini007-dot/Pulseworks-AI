# PulseWorks AI

The application is split into two standalone projects:

- `frontend/` contains the React/Vite user interface.
- `backend/` contains the Express API, Socket.IO server, database code, and API tests.

## Run locally

Requires Node.js 22.13 or newer. Copy `backend/.env.example` to
`backend/.env`, set a unique `AUTH_SECRET` (at least 32 characters), and copy
`frontend/.env.example` to `frontend/.env`. Then start the frontend and backend
in separate terminals.

Backend terminal:

```sh
cd backend
npm install
npm run dev:api
```

Frontend terminal:

```sh
cd frontend
npm install
npm run dev
```

The frontend is available at `http://localhost:5173`; the API listens on
`http://localhost:3000`. Vite proxies local `/api` requests and Socket.IO
connections to the backend. To point the frontend directly to another API,
set `VITE_API_BASE_URL` in `frontend/.env`.

To enable AI task summaries, set `OPENAI_API_KEY` in `backend/.env`.
`OPENAI_MODEL` is optional and defaults to `gpt-4o-mini`. The authenticated
`POST /api/tasks/:id/summarize` route proxies task details to OpenAI without
exposing the key to the browser and allows up to five summaries per user every
15 minutes.

The API stores users and workspace tasks in
`backend/server/data/pulseworks.sqlite` by default. In development, the sample
tasks are loaded once into an empty database. Authenticated members can create,
edit, update status, delete, filter, and attach images to tasks. Attachments are
stored in `backend/server/data/uploads`; uploads accept up to five JPEG, PNG,
WEBP, or GIF files at 5 MB each and require authentication to retrieve.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the backend environment to create or
promote the initial administrator; the password must be at least 12 characters.
Public registration always assigns the `member` role.

Authentication uses a signed JWT in an HttpOnly cookie. The browser never
reads or stores the token. Local development uses SameSite=Strict; production
uses Secure SameSite=None cookies for the cross-origin frontend/API and requires
an exact `APP_ORIGIN` allowlist.

The Workspace Live page uses the authenticated Socket.IO connection at
`/api/socket.io` for workspace chat and task activity updates. Chat messages are
ephemeral and are delivered to currently connected members. The dashboard also
includes sample project cards and an activity preview; these previews are not
stored workspace records.

## Deploy (Vercel + Render + MongoDB Atlas)

The root `vercel.json` builds the frontend from `frontend/` and configures the
SPA fallback and browser security headers. `render.yaml` sets the API service
root to `backend/`. In production the API requires `MONGODB_URI`, an HTTPS
`APP_ORIGIN`, and `AUTH_SECRET`; it refuses plain HTTP requests, enables secure
cross-site cookies, and only allows the configured frontend origin. Unsafe API
requests without an `Origin` header are rejected to protect those cookies from
CSRF.

1. Create a MongoDB Atlas database and a dedicated database user. Add the
   Render service's outbound IPs to Atlas Network Access (or, on plans without
   fixed outbound IPs, allow `0.0.0.0/0` and rely on a strong, least-privilege
   database user). Copy the Atlas connection string; do not commit it.
2. Deploy the project to Render from its Blueprint using `render.yaml`. Set
   `MONGODB_URI` to the Atlas connection string and `APP_ORIGIN` to the final
   HTTPS Vercel site origin (for example `https://your-app.vercel.app`, with no
   trailing slash or path). Render generates `AUTH_SECRET`.
3. Deploy the project to Vercel from the repository root. Add the production
   environment variable
   `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`, then
   deploy.
4. Confirm Render's `APP_ORIGIN` exactly matches the deployed Vercel origin.
   If Vercel assigned a different production domain, update the Render variable
   and redeploy. Vercel preview URLs are intentionally not allowed by the
   production CORS policy; use a fixed custom app domain if previews need API
   access. Using custom frontend and API subdomains under one domain is
   recommended for browsers that block third-party cookies.
5. Verify `https://<your-render-service>.onrender.com/api/health`, then sign
   in and test task CRUD plus Workspace Live on the Vercel HTTPS URL.

Users and tasks are stored in Atlas when `MONGODB_URI` is set. Existing local
SQLite data is not automatically migrated. Task attachment files still use the
API instance's local filesystem and can be lost when Render restarts or
redeploys; use persistent object storage before relying on uploads in
production.

## Validation

Run frontend checks from `frontend/`:

```sh
npm run build
npm run lint
```

Run backend tests from `backend/`:

```sh
npm test
```
