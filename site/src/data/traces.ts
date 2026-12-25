import type { Stop } from "./stations";

export type Kind = "request" | "response" | "event" | "work";

export interface Hop {
  from: Stop;
  to: Stop;
  kind: Kind;
  title: string;
  /** What travels along this hop. */
  wire: string;
  text: string;
  /** Example time. The docs set goals for whole requests, not for single hops. */
  ms?: number;
}

export interface Trace { id: string; name: string; goal: string; hops: Hop[] }

const hop = (from: Stop, to: Stop, kind: Kind, title: string, wire: string, text: string, ms?: number): Hop => ({ from, to, kind, title, wire, text, ms });

export const traces: Trace[] = [
  {
    id: "open", name: "Open the shop", goal: "Files usually come from CloudFront's own copy.",
    hops: [
      hop("customer", "dns", "request", "Ask for the address", "app.example.com ?", "The browser needs to know where the shop is.", 10),
      hop("dns", "customer", "response", "Address found", "CloudFront address", "Route 53 points the browser to CloudFront.", 10),
      hop("customer", "cdn", "request", "Ask for the page", "GET /index.html", "The firewall checks the request, then CloudFront looks for its own copy.", 15),
      hop("cdn", "s3", "request", "No copy yet", "GET index.html (signed)", "CloudFront signs the request, because the bucket is never public.", 25),
      hop("s3", "cdn", "response", "File returned", "200, index.html", "CloudFront keeps a copy, so the next visitor skips this trip.", 25),
      hop("cdn", "customer", "response", "The shop opens", "200, page and scripts", "The browser starts the shop, which then asks the API for live data.", 15),
    ],
  },
  {
    id: "signin", name: "Sign in", goal: "Access tokens last 60 minutes.",
    hops: [
      hop("customer", "auth", "request", "Enter the password", "Sign-in page with PKCE", "The customer signs in on Cognito's page. The shop never sees the password.", 120),
      hop("auth", "customer", "response", "Get tokens", "Access and refresh tokens", "Cognito returns a one-time code, which the app swaps for tokens.", 80),
      hop("customer", "alb", "request", "Ask for the profile", "GET /v1/me + access token", "The token travels with every request from now on.", 20),
      hop("alb", "user", "request", "Pick a pod", "GET /v1/me", "The load balancer chooses a healthy user-service pod.", 2),
      hop("user", "user", "work", "Check the token", "Signature, issuer, app, expiry", "The pod checks the token itself with Cognito's saved public keys.", 2),
      hop("user", "proxy", "request", "Read the profile", "SELECT user", "The customer ID comes from the token, never from the request.", 2),
      hop("proxy", "writer", "request", "Borrow a connection", "SELECT user", "RDS Proxy lends one of its open connections.", 3),
      hop("writer", "user", "response", "Profile found", "1 row", "The row goes back to the pod through the proxy.", 3),
      hop("user", "customer", "response", "Welcome back", "200, profile", "The shop shows the customer's name.", 22),
    ],
  },
  {
    id: "hit", name: "View a product (cached)", goal: "Goal: 95% of product reads within 200 ms.",
    hops: [
      hop("customer", "alb", "request", "Open a product", "GET /v1/products/{id}", "The firewall lets normal requests through. No sign-in is needed.", 20),
      hop("alb", "catalog", "request", "Pick a pod", "GET /v1/products/{id}", "The load balancer chooses a healthy pod in any zone.", 2),
      hop("catalog", "cache", "request", "Look in the cache", "GET product key", "The pod waits 50 ms at most, so a slow cache can't hold it up.", 1),
      hop("cache", "catalog", "response", "Found it", "Product", "This is the usual case. The database isn't touched.", 1),
      hop("catalog", "alb", "response", "Send the answer", "200, product", "The pod is free for the next request straight away.", 2),
      hop("alb", "customer", "response", "Product shown", "200, product", "Shown stock can be up to 5 minutes old. Ordering always checks the real number.", 20),
    ],
  },
  {
    id: "miss", name: "View a product (not cached)", goal: "Goal: 95% of product reads within 200 ms.",
    hops: [
      hop("customer", "alb", "request", "Open a product", "GET /v1/products/{id}", "The request starts the same way.", 20),
      hop("alb", "catalog", "request", "Pick a pod", "GET /v1/products/{id}", "Any healthy catalog-service pod can answer.", 2),
      hop("catalog", "cache", "request", "Look in the cache", "GET product key", "The pod asks Valkey first.", 1),
      hop("cache", "catalog", "response", "Not there", "Empty", "The design assumes this happens for about 1 read in 10.", 1),
      hop("catalog", "proxy", "request", "Ask the database", "SELECT product", "If many customers want the same product, the pod shares one query between them.", 2),
      hop("proxy", "reader", "request", "Use the reader", "SELECT product", "Product reads go to the reader, which keeps the writer free for orders.", 3),
      hop("reader", "catalog", "response", "Row returned", "1 row", "The answer comes back through the proxy.", 5),
      hop("catalog", "cache", "request", "Save a copy", "SET, about 5 minutes", "The next customer gets the fast path. Expiry times vary, so copies don't all expire together.", 1),
      hop("catalog", "customer", "response", "Product shown", "200, product", "The customer sees the same page, only slightly later.", 22),
    ],
  },
  {
    id: "order", name: "Place an order", goal: "Goal: 95% of new orders within 800 ms.",
    hops: [
      hop("customer", "alb", "request", "Send the order", "POST /v1/orders + Idempotency-Key", "The key means tapping twice returns the same order.", 20),
      hop("alb", "order", "request", "Pick a pod", "POST /v1/orders", "An order-service pod checks the token and the request.", 4),
      hop("order", "writer", "request", "Write it down first", "INSERT order PENDING", "The order is saved before anything else, so it can't be lost.", 8),
      hop("order", "catalog", "request", "Ask for stock", "POST /internal/reservations", "order-service asks catalog-service to reserve the items.", 3),
      hop("catalog", "writer", "request", "Take the stock", "UPDATE stock + INSERT reservation", "Checking and lowering stock happen together, so two customers can't both get the last item.", 10),
      hop("catalog", "order", "response", "Reserved", "200, names and prices", "If stock had run out, the customer would get 409 here.", 3),
      hop("order", "writer", "request", "Confirm", "UPDATE CONFIRMED + INSERT event", "The confirmed order and its event are saved together.", 8),
      hop("order", "customer", "response", "Order confirmed", "201 CONFIRMED", "The customer sees the confirmation. The email is sent separately.", 24),
    ],
  },
  {
    id: "email", name: "Send the order email", goal: "Goal: 99% of emails sent within 5 minutes.",
    hops: [
      hop("writer", "relay", "event", "Collect the event", "order.confirmed", "The relay reads events that haven't been published."),
      hop("relay", "topic", "event", "Announce it", "Publish", "The event holds a customer ID, never an email address."),
      hop("topic", "queue", "event", "Wait in line", "Deliver", "The queue keeps the message safe until a worker is free."),
      hop("queue", "worker", "event", "A worker takes it", "Event, hidden for 60 s", "Other workers can't see the message while this one handles it."),
      hop("worker", "user", "request", "Who is this for?", "GET /internal/users/{id}/contact", "The worker asks for the email address and notification choices."),
      hop("user", "worker", "response", "Contact details", "200, contact", "The worker also checks that this email hasn't been sent already."),
      hop("worker", "email", "event", "Send it", "SendEmail", "SES accepts the message for delivery."),
      hop("email", "customer", "event", "Email arrives", "Your order is confirmed", "After five failures, the message would move to the dead-letter queue."),
    ],
  },
];
