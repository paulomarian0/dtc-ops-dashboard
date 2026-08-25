import React, { useEffect, useMemo, useState } from "react";
import { faker } from "@faker-js/faker";

/**
 * DTC Ops Dashboard — practical challenge
 *
 * Data source: jsonplaceholder (mock REST API) for the entities and
 * relationships (who ordered how much, which tickets tie to which order,
 * which fulfillment tasks belong to which customer). I'm reframing that
 * shape as DTC ecommerce ops data — the same shape you'd get from
 * Shopify + Checkout Champ + a support tool:
 *
 *   users     -> customers
 *   posts     -> orders          (each post belongs to one user, like an order to a customer)
 *   comments  -> support tickets (each comment is tied to a post/order)
 *   todos     -> fulfillment tasks, with `completed` as the fulfillment signal
 *
 * jsonplaceholder has no $ amounts and its names/companies are the same
 * ~10 canned records every consumer of the API sees. faker.js fills that
 * gap — order value, display name, company — but seeded off the record's
 * own id (`faker.seed(postId)` etc.), not `Math.random()`. That's the
 * deliberate choice: seeded-random still LOOKS generated, not hand-typed,
 * but stays stable across reloads. A dashboard where the numbers reshuffle
 * every refresh is worse than no dashboard — nobody trusts a metric that
 * moves without anything having happened.
 *
 * The goal isn't the pretty charts, it's showing the translation from raw
 * per-record API data into the metrics a Head of Ops actually asks for:
 * revenue and AOV (margin proxy), recurrence (orders/customer), CS load
 * (tickets/order), and execution (% fulfillment tasks completed) — per
 * customer, so risk is visible at a glance instead of buried in a
 * spreadsheet.
 */

type User = {
  id: number;
  name: string;
  username: string;
  email: string;
  company: { name: string };
};

type Post = { id: number; userId: number; title: string };
type Comment = { id: number; postId: number };
type Todo = { id: number; userId: number; completed: boolean };

type CustomerRow = {
  userId: number;
  name: string;
  company: string;
  orders: number;
  revenue: number;
  aov: number;
  tickets: number;
  ticketRate: number; // tickets per order
  fulfillmentTotal: number;
  fulfillmentDone: number;
  fulfillmentRate: number; // 0-1
};

const API = "https://jsonplaceholder.typicode.com";

// Deterministic "realistic" fields jsonplaceholder doesn't provide.
// Seeded by the record's own id, not Math.random() — same input, same
// output, every reload. That's what makes it safe to build a dashboard on.
function orderValue(postId: number): number {
  faker.seed(postId);
  return faker.number.float({ min: 18, max: 240, fractionDigits: 2 });
}

function customerIdentity(userId: number): { name: string; company: string } {
  faker.seed(1000 + userId);
  return { name: faker.person.fullName(), company: faker.company.name() };
}

function useDashboardData() {
  const [users, setUsers] = useState<User[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`${API}/users`).then((r) => r.json()),
      fetch(`${API}/posts`).then((r) => r.json()),
      fetch(`${API}/comments`).then((r) => r.json()),
      fetch(`${API}/todos`).then((r) => r.json()),
    ])
      .then(([u, p, c, t]) => {
        setUsers(u);
        setPosts(p);
        setComments(c);
        setTodos(t);
      })
      .catch((e) => setError(String(e)));
  }, []);

  return { users, posts, comments, todos, error };
}

export default function App() {
  const { users, posts, comments, todos, error } = useDashboardData();

  const rows: CustomerRow[] | null = useMemo(() => {
    if (!users || !posts || !comments || !todos) return null;

    const commentsByPost = new Map<number, number>();
    for (const c of comments) {
      commentsByPost.set(c.postId, (commentsByPost.get(c.postId) ?? 0) + 1);
    }

    return users
      .map((u) => {
        const userPosts = posts.filter((p) => p.userId === u.id);
        const tickets = userPosts.reduce(
          (sum, p) => sum + (commentsByPost.get(p.id) ?? 0),
          0
        );
        const userTodos = todos.filter((t) => t.userId === u.id);
        const fulfillmentDone = userTodos.filter((t) => t.completed).length;
        const revenue = userPosts.reduce(
          (sum, p) => sum + orderValue(p.id),
          0
        );
        const identity = customerIdentity(u.id);

        return {
          userId: u.id,
          name: identity.name,
          company: identity.company,
          orders: userPosts.length,
          revenue,
          aov: userPosts.length ? revenue / userPosts.length : 0,
          tickets,
          ticketRate: userPosts.length ? tickets / userPosts.length : 0,
          fulfillmentTotal: userTodos.length,
          fulfillmentDone,
          fulfillmentRate: userTodos.length
            ? fulfillmentDone / userTodos.length
            : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [users, posts, comments, todos]);

  const summary = useMemo(() => {
    if (!rows) return null;
    const totalCustomers = rows.length;
    const totalOrders = rows.reduce((s, r) => s + r.orders, 0);
    const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
    const totalTickets = rows.reduce((s, r) => s + r.tickets, 0);
    const totalFulfillTotal = rows.reduce((s, r) => s + r.fulfillmentTotal, 0);
    const totalFulfillDone = rows.reduce((s, r) => s + r.fulfillmentDone, 0);
    return {
      totalCustomers,
      totalOrders,
      totalRevenue,
      avgOrderValue: totalOrders ? totalRevenue / totalOrders : 0,
      avgOrdersPerCustomer: totalOrders / totalCustomers,
      overallTicketRate: totalOrders ? totalTickets / totalOrders : 0,
      overallFulfillmentRate: totalFulfillTotal
        ? totalFulfillDone / totalFulfillTotal
        : 0,
    };
  }, [rows]);

  const currency = (n: number) =>
    n.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });

  if (error) {
    return <div className="app-shell error">Failed to load data: {error}</div>;
  }

  if (!rows || !summary) {
    return <div className="app-shell loading">Loading operational data…</div>;
  }

  const avgTicketRate = summary.overallTicketRate;
  const maxRevenue = Math.max(...rows.map((r) => r.revenue));

  return (
    <div className="app-shell">
      <header>
        <h1>DTC Ops Dashboard</h1>
        <p className="subtitle">
          Acquisition, recurrence &amp; fulfillment health, per customer — live from a
          mock API.
        </p>
      </header>

      <section className="cards">
        <Card label="Customers" value={summary.totalCustomers.toString()} />
        <Card label="Revenue" value={currency(summary.totalRevenue)} />
        <Card
          label="Avg Order Value"
          value={currency(summary.avgOrderValue)}
          hint="margin proxy"
        />
        <Card
          label="Avg Orders / Customer"
          value={summary.avgOrdersPerCustomer.toFixed(1)}
          hint="recurrence proxy"
        />
        <Card
          label="Support Ticket Rate"
          value={`${(summary.overallTicketRate * 100).toFixed(0)}%`}
          hint="tickets per order"
        />
        <Card
          label="Fulfillment Completion"
          value={`${(summary.overallFulfillmentRate * 100).toFixed(0)}%`}
          hint="tasks completed"
        />
      </section>

      <section>
        <h2>Revenue by customer</h2>
        <p className="section-hint">ranked — where the money actually comes from</p>
        <div className="barchart">
          {rows.map((r) => (
            <div className="bar-row" key={r.userId}>
              <div className="bar-label" title={r.name}>
                {r.name}
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${(r.revenue / maxRevenue) * 100}%` }}
                />
              </div>
              <div className="bar-value">{currency(r.revenue)}</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Customers</h2>
        <p className="section-hint">same rollup, with the risk signals CS/ops would act on</p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Company</th>
                <th className="num">Orders</th>
                <th className="num">Revenue</th>
                <th>Ticket rate</th>
                <th>Fulfillment</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const highTickets = r.ticketRate > avgTicketRate;
                const lowFulfillment = r.fulfillmentRate < 0.5;
                return (
                  <tr key={r.userId}>
                    <td>{r.name}</td>
                    <td className="muted">{r.company}</td>
                    <td className="num">{r.orders}</td>
                    <td className="num">{currency(r.revenue)}</td>
                    <td>
                      <Meter
                        pct={Math.min(r.ticketRate, 1)}
                        tone={highTickets ? "critical" : "good"}
                        label={`${(r.ticketRate * 100).toFixed(0)}% (${r.tickets} tickets)`}
                      />
                    </td>
                    <td>
                      <Meter
                        pct={r.fulfillmentRate}
                        tone={lowFulfillment ? "critical" : "good"}
                        label={`${(r.fulfillmentRate * 100).toFixed(0)}% (${r.fulfillmentDone}/${r.fulfillmentTotal})`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="legend">
          <span className="dot risk" /> above-average ticket load or below 50%
          fulfillment — the rows a Head of Ops would want flagged first.
        </p>
      </section>

      <footer>
        <h3>How this maps to the real thing</h3>
        <p>
          Data here is jsonplaceholder's users/posts/comments/todos, relabeled as
          customers/orders/tickets/fulfillment tasks — same shape as Shopify +
          Checkout Champ + a support tool, just mocked. jsonplaceholder has no $
          amounts and the same ~10 canned names every consumer of the API sees, so
          order value, customer name and company are generated with faker.js —
          seeded off each record's own id, not <code>Math.random()</code>, so the
          numbers stay stable across reloads instead of reshuffling. In production
          I'd swap the fetch calls for real sources (Shopify Admin API, Checkout
          Champ webhooks, Gorgias/Zendesk, server-side GA4 events), land raw
          events in Postgres/Supabase, and compute these same per-customer
          rollups with SQL instead of client-side JS — plus attribution fields
          (UTMs, pixel/CAPI match) to connect revenue back to acquisition spend.
          The point of this exercise is the translation layer: turning scattered
          raw records into the handful of numbers someone actually acts on.
        </p>
      </footer>
    </div>
  );
}

function Card({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="card">
      <div className="card-label">{label}</div>
      <div className="card-value">{value}</div>
      {hint && <div className="card-hint">{hint}</div>}
    </div>
  );
}

function Meter({
  pct,
  tone,
  label,
}: {
  pct: number;
  tone: "good" | "critical";
  label: string;
}) {
  return (
    <div className="meter-row">
      <div className="meter-track">
        <div
          className={`meter-fill meter-${tone}`}
          style={{ width: `${Math.max(pct, 0.03) * 100}%` }}
        />
      </div>
      <span className={`meter-label ${tone === "critical" ? "risk" : ""}`}>
        {label}
      </span>
    </div>
  );
}
