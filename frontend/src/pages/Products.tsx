import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "../api/client";
import type { Product } from "../api/types";
import { useAuth } from "../context/AuthContext";

const emptyForm = { name: "", sku: "", category: "", unitPrice: "", stock: "0", minStock: "0", location: "" };

export function Products() {
  const { user } = useAuth();
  const canEdit = user?.role === "ADMIN" || user?.role === "WAREHOUSE";

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [movementFor, setMovementFor] = useState<Product | null>(null);
  const [movementQty, setMovementQty] = useState("");
  const [movementType, setMovementType] = useState<"IN" | "OUT">("IN");
  const [movementReason, setMovementReason] = useState("");

  async function load() {
    const res = await api.get("/products", {
      params: { search: search || undefined, lowStock: lowStockOnly ? "true" : undefined },
    });
    setProducts(res.data.data);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, lowStockOnly]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/products", {
        ...form,
        unitPrice: Number(form.unitPrice),
        stock: Number(form.stock),
        minStock: Number(form.minStock),
      });
      setForm(emptyForm);
      setShowForm(false);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function submitMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!movementFor) return;
    setError("");
    try {
      await api.post(`/products/${movementFor.id}/stock-movements`, {
        quantity: Number(movementQty),
        movementType,
        reason: movementReason,
      });
      setMovementFor(null);
      setMovementQty("");
      setMovementReason("");
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Products & Inventory</h1>
        {canEdit && (
          <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? "Cancel" : "+ Add product"}
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}

      {showForm && (
        <form className="card form-grid" onSubmit={handleAdd}>
          <div><label>Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label>SKU *</label><input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></div>
          <div><label>Category</label><input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
          <div><label>Unit price *</label><input required type="number" step="0.01" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} /></div>
          <div><label>Opening stock</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></div>
          <div><label>Min stock alert</label><input type="number" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} /></div>
          <div><label>Warehouse/location</label><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          <div className="span-2"><button className="btn-primary" type="submit">Save product</button></div>
        </form>
      )}

      {movementFor && (
        <form className="card form-grid" onSubmit={submitMovement}>
          <h3 className="span-2">Stock movement — {movementFor.name}</h3>
          <div>
            <label>Type</label>
            <select value={movementType} onChange={(e) => setMovementType(e.target.value as "IN" | "OUT")}>
              <option value="IN">IN (add stock)</option>
              <option value="OUT">OUT (remove stock)</option>
            </select>
          </div>
          <div><label>Quantity</label><input required type="number" min={1} value={movementQty} onChange={(e) => setMovementQty(e.target.value)} /></div>
          <div className="span-2"><label>Reason</label><input required value={movementReason} onChange={(e) => setMovementReason(e.target.value)} /></div>
          <div className="span-2">
            <button className="btn-primary" type="submit">Save movement</button>
            <button className="btn-ghost" type="button" onClick={() => setMovementFor(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="filter-bar">
        <input placeholder="Search by name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="checkbox-label">
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          Low stock only
        </label>
      </div>

      <table className="data-table">
        <thead>
          <tr><th>Name</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Min</th><th>Location</th>{canEdit && <th></th>}</tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.sku}</td>
              <td>{p.category || "—"}</td>
              <td>₹{p.unitPrice}</td>
              <td className={p.stock <= p.minStock ? "danger-text" : ""}>{p.stock}</td>
              <td>{p.minStock}</td>
              <td>{p.location || "—"}</td>
              {canEdit && (
                <td><button className="btn-ghost" onClick={() => setMovementFor(p)}>Adjust stock</button></td>
              )}
            </tr>
          ))}
          {products.length === 0 && <tr><td colSpan={8} className="muted">No products found.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
