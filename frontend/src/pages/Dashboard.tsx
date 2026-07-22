import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Product } from "../api/types";

export function Dashboard() {
  const { user } = useAuth();
  const [lowStock, setLowStock] = useState<Product[]>([]);
  const [counts, setCounts] = useState({ customers: 0, products: 0, challans: 0 });

  useEffect(() => {
    async function load() {
      const [customersRes, productsRes, challansRes, lowStockRes] = await Promise.all([
        api.get("/customers", { params: { limit: 1 } }),
        api.get("/products", { params: { limit: 1 } }),
        api.get("/challans", { params: { limit: 1 } }),
        api.get("/products", { params: { lowStock: "true", limit: 5 } }),
      ]);
      setCounts({
        customers: customersRes.data.pagination.total,
        products: productsRes.data.pagination.total,
        challans: challansRes.data.pagination.total,
      });
      setLowStock(lowStockRes.data.data);
    }
    load();
  }, []);

  return (
    <div>
      <h1>Welcome, {user?.name}</h1>
      <p className="muted">Role: {user?.role}</p>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-value">{counts.customers}</div>
          <div className="stat-label">Customers</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{counts.products}</div>
          <div className="stat-label">Products</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{counts.challans}</div>
          <div className="stat-label">Sales Challans</div>
        </div>
      </div>

      <h2>Low stock alerts</h2>
      {lowStock.length === 0 ? (
        <p className="muted">Nothing below minimum stock right now.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr><th>Product</th><th>SKU</th><th>Stock</th><th>Minimum</th></tr>
          </thead>
          <tbody>
            {lowStock.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.sku}</td>
                <td className="danger-text">{p.stock}</td>
                <td>{p.minStock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
