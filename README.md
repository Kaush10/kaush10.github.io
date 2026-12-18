This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Homepage previews

Published projects appear automatically in the order set in `src/content/projects/index.ts`. Each preview uses the hero image and switches to the last gallery frame on hover. Drafts stay off the homepage.

For a standalone article or external link, import a local image in `src/content/previews.ts` and add an entry to `links`. Use a site path such as `/writing/field-notes/` for an existing page or a full HTTPS URL for an external link.

```ts
import cover from "./field-notes.webp";

const links: Preview[] = [
  { title: "Field notes", href: "/writing/field-notes/", image: cover },
];
```

An optional `hoverImage` takes a second image import. Links appear before projects. Empty slots disappear as the row fills, and the row scrolls horizontally as it grows.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
