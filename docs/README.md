# Brain Cortex Docs

A [Nextra](https://nextra.site) documentation site for Brain Cortex. The Design System and domain pages import the app's **real tokens** from `../src/constants/*`, so the docs stay in sync automatically.

## Run locally

```bash
cd docs
npm install
npm run dev      # http://localhost:3000
```

> Pinned to **Next 13.5 / Nextra 2**, which runs on **Node 16.14+** (Node 18+ recommended to match Vercel). It's a separate Next.js project from the app — see its own `package.json`.

## Build & deploy

```bash
npm run build
```

Deploy the `docs/` folder to Vercel (set the project root to `docs`). The `externalDir` flag in `next.config.js` is what lets it import token files from `../src`.

## Structure

```
docs/
├── pages/                # MDX content (Nextra)
│   ├── index.mdx
│   ├── design-system.mdx # live tokens
│   ├── how-it-works.mdx  # game systems
│   └── components.mdx
├── components/           # React components that render real app tokens
│   ├── Tokens.tsx        # imports ../../src/constants/theme
│   └── DomainTable.tsx   # imports ../../src/constants/domains
├── theme.config.tsx
└── next.config.js
```
