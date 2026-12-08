# PulseWorks AI

## Run locally

Requires Node.js 22.13 or newer. Copy `.env.example` to `.env`, set a unique
`AUTH_SECRET` (at least 32 characters), then install dependencies and start the
API and Vite in separate terminals:

```sh
npm install
npm run dev:api
npm run dev
```

To enable AI task summaries, set `OPENAI_API_KEY` in the server `.env` file.
`OPENAI_MODEL` is optional and defaults to `gpt-4o-mini`. The authenticated
`POST /api/tasks/:id/summarize` route proxies task details to OpenAI without
exposing the key to the browser and allows up to five summaries per user every
15 minutes.

The API listens on port 3000 and stores users and workspace tasks in
`server/data/pulseworks.sqlite` by default. In development, the existing sample
tasks are loaded once into an empty database. Authenticated members can create,
edit, update status, delete, filter, and attach images to tasks. Attachments are
stored locally in `server/data/uploads`; uploads accept up to five JPEG, PNG,
WEBP, or GIF files at 5 MB each and require authentication to retrieve.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the server environment to create or
promote the initial administrator; the password must be at least 12 characters.
Public registration always assigns the `member` role.

Authentication uses a signed JWT in an HttpOnly, SameSite=Strict cookie. The
browser never reads or stores the token. Set `APP_ORIGIN` to the exact frontend
origin when deploying. Production deployments must configure `AUTH_SECRET` and
use HTTPS so the session cookie is Secure.

The Workspace Live page uses the authenticated Socket.IO connection at
`/api/socket.io` for workspace chat and task activity updates. Chat messages are
ephemeral and are delivered to currently connected members. The dashboard also
includes sample project cards and an activity preview; these previews are not
stored workspace records.

## Validation

```sh
npm run build
npm run test:api
npm run test:jest
npm audit
```
