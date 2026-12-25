import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, money, type Order, type Page } from "../api";
import { RequireSignIn, Status, useLoad } from "../hooks";

const Badge = ({ status }: { status: Order["status"] }) => (
  <span className={`badge ${status.toLowerCase()}`}>{status.toLowerCase()}</span>
);
const amount = (o: Order) => (o.totalMinor !== null && o.currency ? money(o.totalMinor, o.currency) : "—");

function List() {
  const [cursor, setCursor] = useState<string>();
  const { data, error } = useLoad(
    () => api<Page<Order>>(`/v1/orders?limit=20${cursor ? `&cursor=${cursor}` : ""}`),
    [cursor],
  );
  return (
    <section className="card">
      <h1>Your orders</h1>
      <Status error={error} loading={!data} />
      {data?.items.length === 0 && <p>No orders yet.</p>}
      <table>
        <tbody>
          {data?.items.map((o) => (
            <tr key={o.id}>
              <td><Link to={`/orders/${o.id}`}>Order {o.id.slice(-8).toUpperCase()}</Link></td>
              <td>{new Date(o.createdAt).toLocaleDateString()}</td>
              <td><Badge status={o.status} /></td>
              <td className="right">{amount(o)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data?.nextCursor && <button className="secondary" onClick={() => setCursor(data.nextCursor!)}>Older orders</button>}
    </section>
  );
}

function Detail() {
  const { id } = useParams();
  const { data: order, error, reload, setData } = useLoad(() => api<Order>(`/v1/orders/${id}`), [id]);
  const [failure, setFailure] = useState<Error>();

  // A pending order is decided by the server, so keep asking.
  useEffect(() => {
    if (order?.status !== "PENDING") return;
    const timer = setTimeout(reload, 3000);
    return () => clearTimeout(timer);
  }, [order, reload]);

  if (!order) return <Status error={error} loading />;
  const cancel = () =>
    api<Order>(`/v1/orders/${order.id}/cancel`, { method: "POST" }).then(setData, setFailure);

  return (
    <section className="card">
      <div className="heading">
        <h1>Order {order.id.slice(-8).toUpperCase()}</h1>
        <Badge status={order.status} />
      </div>
      {order.status === "PENDING" && <p className="notice">We are still confirming stock. This page updates itself.</p>}
      <table>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.productId}>
              <td>{i.productName ?? "Item"}</td>
              <td>× {i.quantity}</td>
              <td className="right">
                {i.priceMinor !== null && order.currency ? money(i.priceMinor * i.quantity, order.currency) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="right"><strong>Total {amount(order)}</strong></p>
      <p className="muted">
        Ships to {["name", "line1", "line2", "city", "region", "postalCode", "country"]
          .map((k) => order.shippingAddress[k]).filter(Boolean).join(", ")}
      </p>
      <Status error={failure} />
      {order.status === "CONFIRMED" && <button className="secondary" onClick={() => void cancel()}>Cancel order</button>}
    </section>
  );
}

export const OrderList = () => <RequireSignIn><List /></RequireSignIn>;
export const OrderDetail = () => <RequireSignIn><Detail /></RequireSignIn>;
