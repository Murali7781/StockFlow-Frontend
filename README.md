# StockFlow frontend

Responsive React interface with signup/login, an organization-scoped dashboard,
product and category CRUD, inventory overview, transactional stock movement
and adjustment workflows with optional warehouse selection and per-warehouse
stock visibility, supplier/customer contact CRUD, warehouse
management, purchase and sales order workflows, reports, notifications,
activity history, the optional StockFlow Guide chat, and the
default low-stock threshold setting. The dashboard contains links to all
available modules.

The StockFlow Guide is a floating chat launcher available across the signed-in
workspace, not a sidebar module. It can explain application modules and
workflows in a multi-turn chat. It is enabled by backend configuration,
requires consent before sending each chat request to OpenAI, and excludes live
inventory data unless the user explicitly opts to include a limited snapshot.
Conversation history stays in browser memory and is not saved by StockFlow.

## Run locally

1. Start the API from `../backend` and configure its MySQL connection.
2. Run `npm install`.
3. Run `npm run dev` and open the Vite URL.
4. Register a workspace or sign in.

Vite proxies `/api` requests to `http://localhost:3000`. In production, the
frontend defaults to `https://stockflow-backend-kspj.onrender.com/api`.
`VITE_API_URL` can override that value; `/api` is appended automatically when
it is omitted. The backend mounts authentication at `/api/auth/login` and
`/api/auth/register`.
The browser routes include `/login`, `/register`, `/dashboard`, `/products`,
`/categories`, `/suppliers`, `/customers`, `/warehouses`, `/inventory`,
`/movements`, `/purchase-orders`, `/sales-orders`, `/reports`,
`/notifications`, `/activity`, and `/settings`; navigation
supports browser Back/Forward and direct route refresh.
`vercel.json` rewrites frontend routes to the SPA entry point for Vercel
deployments.
The frontend stores the short-lived bearer token and signed-in user in local
storage, and restores the session after refresh while the token is valid.
Login and registration fields use standard username/current-password and
username/new-password autocomplete values so Chrome or another browser
password manager can offer saving and autofill with the user's consent.

Run `npm run lint` and `npm run build` to validate the frontend.
