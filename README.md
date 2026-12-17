# Winter House

A responsive Christmas gift storefront with a decorative Three.js hero, Node.js server, MongoDB Atlas product catalog, product search and filtering, and a persistent demo cart.

## Run locally

Requires Node.js 20.19 or newer (required by the MongoDB Node.js driver). Copy `.env.example` to `.env`, then set `MONGODB_URI` to your Atlas connection string and allow your machine's IP address in the Atlas network access list. From this folder:

```sh
npm run dev
```

Then open http://localhost:3000. Install dependencies once with `npm install`. The server creates the `winter_house` database and `products` collection, then seeds the original starter gifts from `data/products.json` on first startup. To add the 100 Amazon India gift ideas from the supplied workbook, run `npm run import:amazon-products`. The repeatable import reads `data/amazon-products.json` and upserts stable IDs. Product records are served by `/api/products`; `/api/categories` lists categories and `/api/health` reports database connectivity. The shopping bag is saved in browser local storage. Checkout is a demo action and does not take payment.

The hero art is local. Existing starter gifts use remote product photos; imported workbook products use local, category-specific SVG illustrations and link to their Amazon India search pages. The workbook did not contain embedded photos or product-image URLs, so these illustrations are not official Amazon product photos. Fonts are loaded from Google Fonts and Three.js from unpkg; the storefront remains usable if those services are unavailable.

Keep `.env` private. It is excluded from Git; use `.env.example` as the shareable template.
