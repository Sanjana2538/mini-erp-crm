# Mini ERP + CRM Operations Portal

A small ERP/CRM system for a wholesale/distribution company — customers, products/inventory, and sales challans, with role-based access for Admin, Sales, Warehouse, and Accounts.

## Tech Stack

- **Backend:** Node.js, TypeScript, Express, PostgreSQL, Prisma ORM, JWT auth, Zod validation
- **Frontend:** React, TypeScript, Vite, React Router, Axios
- **Deployment target:** Render/Railway (backend), Vercel/Netlify (frontend), Neon/Supabase (Postgres) — all free tiers

## Project Structure

```
erp-crm/
├── backend/           # Express + TypeScript API
│   ├── prisma/
│   │   ├── schema.prisma   # DB models
│   │   └── seed.ts         # Creates demo users + sample data
│   └── src/
│       ├── controllers/    # Business logic
│       ├── routes/         # Route definitions + role guards
│       ├── middleware/     # auth, validation, error handling
│       └── utils/          # zod schemas, pagination, helpers
└── frontend/          # React + Vite admin UI
    └── src/
        ├── api/         # axios client + shared types
        ├── context/     # auth context
        ├── components/  # layout, protected route
        └── pages/       # Login, Dashboard, Customers, Products, Challans
```

## 1. Local Setup

### Prerequisites
- Node.js 18+
- A PostgreSQL database (local install, or a free hosted one — see below)

### Backend

```bash
cd backend
npm install
cp .env.example .env
# edit .env and set DATABASE_URL to your Postgres connection string, and JWT_SECRET to any long random string

npx prisma generate
npx prisma migrate dev --name init   # creates tables
npm run prisma:seed                  # creates demo users + sample customer/products

npm run dev                          # starts API on http://localhost:4000
```

**Demo login credentials** (created by the seed script, password is the same for all):

| Role      | Email                | Password       |
|-----------|-----------------------|----------------|
| Admin     | admin@erp.test         | Password@123 |
| Sales     | sales@erp.test         | Password@123 |
| Warehouse | warehouse@erp.test     | Password@123 |
| Accounts  | accounts@erp.test      | Password@123 |

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# edit .env if your backend isn't on http://localhost:4000

npm run dev                          # starts UI on http://localhost:5173
```

Open http://localhost:5173 and log in with any of the demo accounts above.

### Quick option: no local Postgres install

If you don't want to install Postgres locally, create a free instance on [Neon](https://neon.tech) or [Supabase](https://supabase.com) in under a minute, copy the connection string into `backend/.env` as `DATABASE_URL`, and continue with the steps above. This is also the path used for the "deployed" DATABASE_URL below.

## 2. Environment Variables

**Backend (`backend/.env`):**

| Variable | Description |
|---|---|
| `PORT` | Port the API listens on (default 4000) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign JWTs — use a long random string in production |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `8h` |
| `CORS_ORIGIN` | Comma-separated list of allowed frontend origins |

**Frontend (`frontend/.env`):**

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | URL of the backend API |

Never commit real `.env` files — only `.env.example` is checked into git.

## 3. Deployment (free-tier)

This wasn't deployed as part of producing this codebase, since the environment it was built in has no outbound internet access to hosting providers. The steps below are what deploying it would look like:

1. **Database — Neon or Supabase**
   - Create a free Postgres project, copy the connection string.

2. **Backend — Render**
   - New Web Service → connect this repo → root directory `backend`
   - Build command: `npm install && npx prisma generate && npm run build`
   - Start command: `npm run prisma:migrate:deploy && npm start`
   - Add the env vars from the table above (`DATABASE_URL` pointing at Neon/Supabase, `JWT_SECRET`, `CORS_ORIGIN` set to the frontend's deployed URL)
   - Run `npm run prisma:seed` once via Render's shell to create demo users

3. **Frontend — Vercel or Netlify**
   - Import this repo → root directory `frontend`
   - Build command: `npm run build`, output directory: `dist`
   - Env var: `VITE_API_BASE_URL` = the deployed backend URL

4. Update the backend's `CORS_ORIGIN` to the final frontend URL and redeploy.

## 4. API Overview

Base URL: `http://localhost:4000`

| Method | Endpoint | Roles | Description |
|---|---|---|---|
| POST | `/auth/login` | public | Login, returns JWT |
| POST | `/auth/register` | ADMIN | Create a new user |
| GET | `/auth/me` | any | Current user profile |
| GET | `/customers` | any | List/search/filter customers (paginated) |
| GET | `/customers/:id` | any | Customer detail incl. follow-ups & challans |
| POST | `/customers` | ADMIN, SALES | Create customer |
| PUT | `/customers/:id` | ADMIN, SALES | Update customer |
| POST | `/customers/:id/follow-ups` | ADMIN, SALES | Add a follow-up note |
| GET | `/products` | any | List/search products, `?lowStock=true` filter |
| GET | `/products/:id` | any | Product detail incl. stock movement log |
| POST | `/products` | ADMIN, WAREHOUSE | Create product |
| PUT | `/products/:id` | ADMIN, WAREHOUSE | Update product (not stock — see below) |
| POST | `/products/:id/stock-movements` | ADMIN, WAREHOUSE | Adjust stock (IN/OUT), logged and validated against going negative |
| GET | `/challans` | any | List challans, filter by status/customer |
| GET | `/challans/:id` | any | Challan detail |
| POST | `/challans` | ADMIN, SALES | Create challan (Draft or Confirmed) |
| PUT | `/challans/:id` | ADMIN, SALES | Edit a DRAFT challan's items |
| PATCH | `/challans/:id/status` | ADMIN, SALES, WAREHOUSE | Confirm / cancel a challan |

All list endpoints accept `?page=&limit=` and return `{ data, pagination }`. See `postman_collection.json` for full request/response examples.

## 5. Architecture & Key Business Logic

- **Auth:** stateless JWT, role embedded in the token, role checks enforced per-route via `authorize(...)` middleware. Passwords hashed with bcrypt.
- **Validation:** every write endpoint validates its body with a Zod schema before hitting the database; a central error handler turns Zod, Prisma, and custom `ApiError`s into consistent JSON error responses with correct HTTP status codes.
- **Stock integrity:** all stock changes go through `StockMovement` records (IN/OUT with a reason and the user who made the change) inside a Prisma `$transaction`, so the product's `stock` field and its audit log can never drift apart.
- **Challan stock logic:**
  - Creating/confirming a challan checks every line item's requested quantity against current stock *before* writing anything; if any line is short, the whole request fails with a 400 and nothing is changed (atomic).
  - Confirming reduces stock and writes a matching `OUT` stock movement per line.
  - Cancelling a previously-confirmed challan restores stock with an `IN` movement.
  - Challan line items store a **snapshot** of the product's name, SKU, and unit price at the time they were added, so editing a product later never rewrites historical challans.
  - Only `DRAFT` challans can have their items edited; `CONFIRMED`/`CANCELLED` challans are immutable to keep the stock history trustworthy.
  - Challan numbers auto-generate as `CH-<year>-<sequence>`.

## 6. Known Limitations / Not Implemented

- No automated test suite (not enough time in the assignment window) — manual verification only.
- No PDF invoice export or S3 image upload (listed as bonus items in the brief).
- No Docker setup or CI/CD pipeline (also bonus items).
- Not actually deployed to a live URL — see Section 3 for exact deploy steps; the build was completed in a sandboxed environment without outbound access to hosting providers.
- `/auth/register` requires an existing ADMIN token; the four demo accounts are created via the seed script instead, so there's a working login path out of the box.
- Basic optimistic-free pagination/search — no full-text search indexing, fine at this scale but wouldn't scale to millions of rows as-is.

## 7. Assumptions

- One JWT-based session per login, no refresh-token rotation (acceptable per assignment spec: "Simple JWT-based authentication is acceptable").
- Stock movement types are limited to IN/OUT as specified; challan confirmation itself creates the OUT movement rather than requiring a separate manual entry.
- "Warehouse" role can confirm/cancel challans (dispatch-adjacent action) in addition to Sales/Admin, since warehouse is typically the one physically fulfilling the order — noted here since the brief didn't pin this down explicitly.
