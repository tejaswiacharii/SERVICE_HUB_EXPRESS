# Service Requests App

A simple full-stack app where authenticated users can create and manage service requests (cleaning, plumbing, electrical, etc.), update their status, attach a reference image, and filter/search their requests.

**Repository:** [tejaswiacharii/SERVICE_HUB_EXPRESS](https://github.com/tejaswiacharii/SERVICE_HUB_EXPRESS)

## Tech Stack

- **Frontend**: React 19, TanStack Start v1 (file-based routing + SSR), TanStack Query, Tailwind CSS v4, shadcn/ui
- **Backend**: Supabase (Postgres + Auth + Storage) with Row Level Security
- **Validation**: Zod
- **Build**: Vite 7, deployed to Cloudflare Workers (Edge)

## Features

- Email/password sign-up & sign-in (Supabase Auth)
- Create service request: title, description, category, address, preferred time, optional image
- List own requests with search + status filter
- Update status: `pending` → `in_progress` → `completed` / `cancelled`
- Delete request (also removes uploaded image from storage)
- RLS enforced: every user can only read/write their own rows and storage objects

## Project Structure

```
src/
  routes/
    __root.tsx              # app shell + global auth listener
    index.tsx               # landing page
    auth.tsx                # sign in / sign up
    _authenticated/
      route.tsx             # auth guard
      dashboard.tsx         # main CRUD UI
  integrations/supabase/    # auto-generated client + types
supabase/migrations/        # SQL schema (see Database below)
```

## Setup

### 1. Prerequisites
- [Bun](https://bun.sh) (or Node 20+)
- A Supabase project (free tier works)

### 2. Install
```bash
bun install
```

### 3. Environment variables
Create `.env` at the project root:
```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-anon-key>
VITE_SUPABASE_PROJECT_ID=<your-project-ref>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>   # server-side only
```

### 4. Apply the database schema
Run the SQL in `supabase/migrations/` against your Supabase project (SQL Editor or `supabase db push`). Then create a **private** storage bucket named `service-request-images`.

### 5. Run
```bash
bun run dev      # local dev at http://localhost:8080
bun run build    # production build
```

## Database Schema

See `supabase/migrations/` for the canonical SQL. Summary:

**`public.service_requests`**

| column          | type                      | notes                                  |
|-----------------|---------------------------|----------------------------------------|
| id              | uuid PK                   | default `gen_random_uuid()`            |
| user_id         | uuid → auth.users(id)     | cascade delete                         |
| title           | text                      |                                        |
| description     | text                      |                                        |
| category        | `service_category` enum   | cleaning, plumbing, electrical, …      |
| address         | text                      |                                        |
| preferred_time  | timestamptz               |                                        |
| status          | `request_status` enum     | pending, in_progress, completed, cancelled |
| image_path      | text (nullable)           | storage object path                    |
| created_at      | timestamptz               | default `now()`                        |
| updated_at      | timestamptz               | auto-bumped via trigger                |

RLS policies: SELECT / INSERT / UPDATE / DELETE all gated by `auth.uid() = user_id`.

**Storage bucket `service-request-images`** (private): users can read/upload/delete only objects under their own `auth.uid()/` folder.

## API (Supabase Data API via PostgREST)

The frontend talks to Supabase directly through `@supabase/supabase-js`. All requests carry the user's JWT and are filtered by RLS.

Base URL: `https://<project-ref>.supabase.co/rest/v1`
Required headers: `apikey: <anon key>`, `Authorization: Bearer <user jwt>`

| Action               | Method | Path                              | Body / Query                              |
|----------------------|--------|-----------------------------------|-------------------------------------------|
| List my requests     | GET    | `/service_requests?select=*&order=created_at.desc` | —                       |
| Get one              | GET    | `/service_requests?id=eq.<uuid>`  | —                                         |
| Create               | POST   | `/service_requests`               | `{title, description, category, address, preferred_time, image_path?}` |
| Update status        | PATCH  | `/service_requests?id=eq.<uuid>`  | `{status: "in_progress"}`                 |
| Delete               | DELETE | `/service_requests?id=eq.<uuid>`  | —                                         |
| Upload image         | POST   | `/storage/v1/object/service-request-images/<uid>/<file>` | multipart file       |
| Sign up              | POST   | `/auth/v1/signup`                 | `{email, password}`                       |
| Sign in              | POST   | `/auth/v1/token?grant_type=password` | `{email, password}`                    |

A ready-to-import Postman collection is included at [`docs/postman_collection.json`](docs/postman_collection.json). Set the `baseUrl`, `anonKey`, and `accessToken` collection variables after signing in.

## Status Lifecycle

```
pending ──▶ in_progress ──▶ completed
   │              │
   └──────────────┴────────▶ cancelled
```

Transitions are performed from the dashboard via the row's dropdown menu.

## Scripts

| Command          | Purpose                          |
|------------------|----------------------------------|
| `bun run dev`    | Start dev server                 |
| `bun run build`  | Production build                 |
| `bun run start`  | Run the production server        |
| `bun run lint`   | ESLint                           |

## License

MIT
