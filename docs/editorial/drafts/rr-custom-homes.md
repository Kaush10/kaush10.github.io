# R&R Custom Homes

**Summary:** Custom Next.js website, Sanity gallery system, live-hydrated Shortlist, and one-page Project Brief Builder for a custom home builder in Oklahoma City and Norman.

- **Role:** Designer and Full-Stack Developer (Client Work)
- **Year:** 2026
- **Scope:** Next.js App Router, Sanity Studio CMS and GROQ schema, Shortlist drawer, printable Project Brief Builder, Resend inquiry flow, and zero-CLS performance pass
- **Links:** [rnrcustomhomes.com](https://www.rnrcustomhomes.com)

---

R&R Custom Homes builds custom houses in Norman and the Oklahoma City metro. People looking at custom home builders switch between two habits: touring one finished house room by room, or comparing kitchens and living spaces across several builds. I designed and built their site in Next.js and Sanity so both views work cleanly without asking the builder to upload or maintain duplicate photo sets.

In Sanity Studio, R&R tags each photo once with a room and a house, and the house record supplies the neighborhood. One relationship drives both the room filter and the neighborhood tour, while a single checkbox promotes a photo to the homepage slideshow. Pages revalidate every 60 seconds with ISR, GROQ queries automatically hide any entry titled "placeholder" or "(in dev)" so work-in-progress edits never leak to the live site, and sold homes keep their street addresses stripped out of page data.

As buyers browse completed builds, under-construction houses, and available lots, they can save up to three items in a Shortlist drawer to compare side by side or print as spec sheets. Rather than caching stale home details in `localStorage`, the browser stores only page addresses and the root layout hydrates current facts directly from Sanity on load, so a price change updates everywhere and an unlisted home drops out on its own.

Not every prospective buyer shows up with architectural plans and land in hand. I built a Project Brief Builder at `/brief` backed by a single question table that drives four outputs at once: the interactive form, a live one-page printable sheet, a plain-text copy button, and prefilled fields on `/contact`. Drafts stay in the browser, the brief never guesses at pricing or estimates, and carrying a brief plus Shortlist into `/contact` never auto-submits anything until the buyer reviews and sends it through a Server Action backed by Resend.

Shipping a real client site also meant handling the unglamorous production plumbing. Right before launch, inquiry test emails were succeeding in Resend without bouncing and still missing the builder's Outlook inbox and junk folder, which took live debugging across GoDaddy DNS records, sender-domain verification, and Proofpoint mail logs before a client call to get delivery reliable. On the frontend, I also rebuilt `/process` around custom elevation drawings tracking one house across all five build phases, made headlines render without waiting on JavaScript, and reserved exact layout room for lead photos and the inquiry form so pages do not shift while loading.

---

<!-- Evidence & Verification Notes
- Sources:
  - Local `r&rcustomhomes` repo and `Kaush10/rrcustomhomes` `main` README + commit log (through PR #13, Dec 23, 2026): Next.js App Router + Tailwind + Framer Motion + Sanity Studio + 60-second ISR + Resend Server Action; `src/lib/shortlist.ts` URL-only browser store hydrated by `src/app/layout.tsx` from Sanity; `src/lib/brief.ts` single question table driving builder, printed sheet, copied text, and contact prefill without pricing/estimates; GROQ filter hiding "placeholder" and "(in dev)" entries; commit `fix(gallery): keep sold homes' street addresses out of the page data`; commit `feat(process): draw one house through the five phases`; commit `perf(pages): show headlines without waiting for JavaScript`; commit `fix(contact): hold the message's room before the first paint`; `www.rnrcustomhomes.com` canonical URL and verified Resend domain.
  - Local Mac Claude prompt history (Aug 24 to Sep 27, 2026): neighborhood dropdown filter synced with Sanity available homes, logo favicon replacement, and real Sep 27 pre-call debugging of GoDaddy parked A record, Resend verified sender, Outlook junk check, and Proofpoint email logs.
- Privacy check:
  - Zero client emails, zero DNS/API keys, zero private phone numbers or local paths.
- Open items for Kaush before live publish:
  1. Confirm keeping the anonymized GoDaddy/Resend/Proofpoint launch debugging sentence (gives authentic real-client engineering weight with zero private leaks).
-->
