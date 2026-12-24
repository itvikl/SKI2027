# Val Thorens 2027 – React app

Vite + React + TypeScript. Migration of the original static site (repo root) screen by screen.

```
npm install
npm run dev      # syncs img/ and data/ from the repo root, then starts Vite
npm test         # vitest: assistant engine, expense splitting
npm run build    # outputs app/dist
```

- `src/lib/` – framework-free logic (assistant engine, router, weather, split). Unit-tested.
- `src/data/TripContext.tsx` – Firestore subscriptions (public data, plus private data after sign-in).
- `src/components/Assistant.tsx` – chat UI over `lib/engine.ts`.

Migrated: home (plan, forecast, countdown) and the assistant. Still on the old site: map, personal area (`me.html`), admin.
Firebase Hosting still serves the old site. Switching it to `app/dist` is a separate step.
