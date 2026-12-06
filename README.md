# Zeezty

A web-based point of sale and website for Zeezty, a shop selling Chiffon Cake Frost and Cream Frost drinks.

- `/` is the website: a line-drawn cup that turns into a 3D cup and drops into ice.
- `/pos` is the point of sale.

> **Status:** Early development. Content and structure will change.

## Tech stack

- [Next.js](https://nextjs.org/) (App Router)
- [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [three.js](https://threejs.org/) for the 3D cup, the ice and the halftone background
- [Lenis](https://lenis.darkroom.engineering/) for smooth scrolling

## Getting started

Requirements: Node.js 20 or later and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000 for the website and http://localhost:3000/pos for the point of sale.

## Point of sale

- **Sign-in:** on the first visit, create the admin account with your own 4-digit PIN. The admin adds cashiers on the Staff page. There are no built-in accounts.
- **Register:** pick a drink, choose size, sugar, ice and add-ons, then take cash, GCash or both. Each cup gets a printable 58 mm sticker.
- **Queue:** paid orders wait under "Being made" until they are marked ready, then picked up.
- **Admin only:** sales, menu prices, stock, staff, shop settings, and voiding paid orders.
- **Stock:** each sale takes its cup, lid, straw and ingredients off the stock. A void puts them back.

The menu, prices and stock in `src/components/pos/data.ts` are starting values; the admin can change them in the app. For now all data is saved in the browser (localStorage), so each device has its own copy.

## Scripts

| Command         | Description                      |
| --------------- | -------------------------------- |
| `npm run dev`   | Start the development server     |
| `npm run build` | Build for production             |
| `npm start`     | Run the production build         |
| `npm run lint`  | Check the code with ESLint       |

## Project structure

```
src/
  app/                    Pages and layouts (Next.js App Router)
  components/frost/       The loader, the 3D scene and the landing page
  components/pos/         The point of sale
public/products/          Drink pictures (transparent PNG)
```

## License

Copyright (c) 2026 Auvryy. All rights reserved. See [LICENSE](LICENSE).
