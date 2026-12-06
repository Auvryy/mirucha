# Zeezty

A web-based point of sale and website for Zeezty, a shop selling Chiffon Cake Frost and Cream Frost drinks.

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

Open http://localhost:3000.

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
```

## License

Copyright (c) 2026 Auvryy. All rights reserved. See [LICENSE](LICENSE).
