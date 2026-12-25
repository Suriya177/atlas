import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import { signIn, signOut } from "./auth";
import { useCart } from "./cart";
import { useSignedIn } from "./hooks";
import { AuthCallback } from "./pages/AuthCallback";
import { Cart, Checkout } from "./pages/Cart";
import { OrderDetail, OrderList } from "./pages/Orders";
import { ProductDetail, ProductList } from "./pages/Products";
import { Profile } from "./pages/Profile";

export function App() {
  const count = useCart().reduce((n, l) => n + l.quantity, 0);
  const signedIn = useSignedIn();
  return (
    <BrowserRouter>
      <header>
        <Link to="/" className="brand">atlas</Link>
        <nav>
          <NavLink to="/" end>Shop</NavLink>
          <NavLink to="/cart">Cart{count > 0 && <span className="count">{count}</span>}</NavLink>
          <NavLink to="/orders">Orders</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          <button className="secondary" onClick={() => void (signedIn ? signOut() : signIn())}>
            {signedIn ? "Sign out" : "Sign in"}
          </button>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ProductList />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<OrderList />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="*" element={<p className="card center">Page not found. <Link to="/">Back to the shop</Link></p>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
