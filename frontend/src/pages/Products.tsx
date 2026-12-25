import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, money, type Page, type Product } from "../api";
import { addToCart } from "../cart";
import { Status, useLoad } from "../hooks";

export function ProductList() {
  const [cursor, setCursor] = useState<string>();
  const [category, setCategory] = useState("");
  const query = new URLSearchParams({ limit: "12", ...(category && { category }), ...(cursor && { cursor }) });
  const { data, error } = useLoad(() => api<Page<Product>>(`/v1/products?${query}`), [category, cursor]);

  return (
    <>
      <div className="heading">
        <h1>Products</h1>
        <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setCursor(undefined); }}>
          <option value="">All categories</option>
          {["kitchen", "office", "outdoor"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Status error={error} loading={!data} />
      <ul className="grid">
        {data?.items.map((p) => (
          <li key={p.id} className="card product">
            <div className="swatch" data-category={p.category} aria-hidden="true">{p.name.charAt(0)}</div>
            <Link to={`/products/${p.id}`}>{p.name}</Link>
            <strong>{money(p.priceMinor, p.currency)}</strong>
            <button disabled={p.available === 0} onClick={() => addToCart(p)}>
              {p.available === 0 ? "Sold out" : "Add to cart"}
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        {cursor && <button className="secondary" onClick={() => setCursor(undefined)}>First page</button>}
        {data?.nextCursor && <button className="secondary" onClick={() => setCursor(data.nextCursor!)}>Next page</button>}
      </div>
    </>
  );
}

export function ProductDetail() {
  const { id } = useParams();
  const { data: product, error } = useLoad(() => api<Product>(`/v1/products/${id}`), [id]);
  if (!product) return <Status error={error} loading />;
  return (
    <article className="card detail">
      <div className="swatch large" data-category={product.category} aria-hidden="true">{product.name.charAt(0)}</div>
      <div>
        <p className="muted">{product.category} · {product.sku}</p>
        <h1>{product.name}</h1>
        <p className="price">{money(product.priceMinor, product.currency)}</p>
        <p>{product.available > 0 ? `${product.available} in stock` : "Sold out"}</p>
        <button disabled={product.available === 0} onClick={() => addToCart(product)}>Add to cart</button>
      </div>
    </article>
  );
}
