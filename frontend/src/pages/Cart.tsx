import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError, money, type Order } from "../api";
import { clearCart, setQuantity, useCart, type CartLine } from "../cart";
import { RequireSignIn, Status } from "../hooks";

const total = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.priceMinor * l.quantity, 0);

export function Cart() {
  const lines = useCart();
  if (lines.length === 0) return <p className="card center">Your cart is empty. <Link to="/">Browse products</Link></p>;
  return (
    <section className="card">
      <h1>Cart</h1>
      <table>
        <tbody>
          {lines.map((l) => (
            <tr key={l.productId}>
              <td>{l.name}</td>
              <td>
                <input type="number" min={0} max={10} value={l.quantity} aria-label={`Quantity of ${l.name}`}
                  onChange={(e) => setQuantity(l.productId, Number(e.target.value))} />
              </td>
              <td className="right">{money(l.priceMinor * l.quantity, l.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row end">
        <strong>Total {money(total(lines), lines[0]!.currency)}</strong>
        <Link className="button" to="/checkout">Checkout</Link>
      </div>
    </section>
  );
}

/** The same order keeps the same key, so a retry can never create a second one. */
function idempotencyKey(body: unknown): string {
  const fingerprint = JSON.stringify(body);
  const saved = JSON.parse(sessionStorage.getItem("atlas.checkout") ?? "null");
  if (saved?.fingerprint === fingerprint) return saved.key as string;
  const key = crypto.randomUUID();
  sessionStorage.setItem("atlas.checkout", JSON.stringify({ fingerprint, key }));
  return key;
}

const fields = [
  ["name", "Full name", true],
  ["line1", "Address line 1", true],
  ["line2", "Address line 2", false],
  ["city", "City", true],
  ["region", "State or region", false],
  ["postalCode", "Postal code", true],
  ["country", "Country code (two letters)", true],
] as const;

function CheckoutForm() {
  const lines = useCart();
  const navigate = useNavigate();
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const shippingAddress = Object.fromEntries(
      fields.map(([name]) => [name, String(form.get(name)).trim()]).filter(([, value]) => value),
    );
    if (shippingAddress.country) shippingAddress.country = shippingAddress.country.toUpperCase();
    const body = { items: lines.map(({ productId, quantity }) => ({ productId, quantity })), shippingAddress };

    setBusy(true);
    setError(undefined);
    try {
      const order = await api<Order>("/v1/orders", {
        method: "POST",
        body,
        headers: { "idempotency-key": idempotencyKey(body) },
      });
      sessionStorage.removeItem("atlas.checkout");
      clearCart();
      navigate(`/orders/${order.id}`);
    } catch (e) {
      // A rejected order is final, so the next attempt needs a new key.
      if (e instanceof ApiError && [409, 422].includes(e.status)) sessionStorage.removeItem("atlas.checkout");
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  if (lines.length === 0) return <p className="card center">Nothing to check out. <Link to="/">Browse products</Link></p>;
  return (
    <form className="card form" onSubmit={submit}>
      <h1>Checkout</h1>
      <p className="muted">No payment is taken. The order is confirmed once stock is reserved.</p>
      {fields.map(([name, label, required]) => (
        <label key={name}>
          {label}
          <input name={name} required={required} maxLength={name === "country" ? 2 : 200} />
        </label>
      ))}
      <Status error={error} />
      <button disabled={busy}>{busy ? "Placing order…" : `Place order · ${money(total(lines), lines[0]!.currency)}`}</button>
    </form>
  );
}

export const Checkout = () => <RequireSignIn><CheckoutForm /></RequireSignIn>;
