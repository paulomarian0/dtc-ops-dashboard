# DTC Ops Dashboard

Practical challenge submission — a small dashboard pulling from a public mock API
(jsonplaceholder), reframed as a DTC ecommerce ops view: revenue, recurrence,
support load and fulfillment health, per customer.

## Run it

```bash
npm install
npm run dev
```

## What it does

Fetches `users`, `posts`, `comments` and `todos` from
[jsonplaceholder](https://jsonplaceholder.typicode.com) and relabels them as the
shape you'd actually get from Shopify + Checkout Champ + a support tool:

| jsonplaceholder | reframed as              |
|------------------|---------------------------|
| `users`          | customers                 |
| `posts`          | orders                    |
| `comments`       | support tickets (per order) |
| `todos`          | fulfillment tasks (`completed` = done) |

jsonplaceholder has no `$` amounts and reuses the same ~10 canned names for
every consumer of the API, so order value, customer name and company are
generated with [faker.js](https://fakerjs.dev/) — **seeded off each record's
own id** (`faker.seed(postId)`), not `Math.random()`. Same input, same output,
every reload — a dashboard where the numbers reshuffle on refresh is worse
than no dashboard.

From that, it computes per customer:

- **Revenue** and **AOV** (margin proxy)
- **Orders / recurrence**
- **Support ticket rate** (tickets per order — CS load)
- **Fulfillment completion rate** (ops execution)

...and flags the rows above/below threshold — the ones a Head of Ops would
want surfaced first, instead of pulled by hand from a spreadsheet.

## Why this shape

This was built for a role centered on turning scattered operational data into
dashboards and reliable tracking for a DTC ecommerce business. The point isn't
the chart polish — it's the translation layer from raw per-record API data
into the handful of numbers someone actually acts on. In production, the same
rollups would run off Shopify Admin API + Checkout Champ webhooks + a support
tool's API, landed in Postgres/Supabase, with UTM/attribution fields tying
revenue back to acquisition spend.

## Stack

React + TypeScript + Vite. No backend, no chart library — the bar chart and
meters are hand-rolled CSS/SVG-free HTML, kept intentionally small.
