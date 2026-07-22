import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, apiErrorMessage } from "../api/client";
import type { Customer, Product } from "../api/types";

interface Line {
  productId: string;
  quantity: number;
}

export function NewChallan() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ productId: "", quantity: 1 }]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const [cRes, pRes] = await Promise.all([
        api.get("/customers", { params: { limit: 100 } }),
        api.get("/products", { params: { limit: 100 } }),
      ]);
      setCustomers(cRes.data.data);
      setProducts(pRes.data.data);
    }
    load();
  }, []);

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((ls) => [...ls, { productId: "", quantity: 1 }]);
  }

  function removeLine(i: number) {
    setLines((ls) => ls.filter((_, idx) => idx !== i));
  }

  async function submit(status: "DRAFT" | "CONFIRMED") {
    setError("");
    if (!customerId) return setError("Select a customer");
    const validLines = lines.filter((l) => l.productId && l.quantity > 0);
    if (validLines.length === 0) return setError("Add at least one product line");

    setLoading(true);
    try {
      const res = await api.post("/challans", { customerId, items: validLines, status });
      navigate(`/challans`);
      void res;
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function productStock(id: string) {
    return products.find((p) => p.id === id)?.stock ?? null;
  }

  return (
    <div>
      <h1>New Sales Challan</h1>
      {error && <div className="alert-error">{error}</div>}

      <div className="card form-grid">
        <div className="span-2">
          <label>Customer *</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Select a customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.businessName ? `(${c.businessName})` : ""}</option>
            ))}
          </select>
        </div>

        <div className="span-2">
          <label>Products</label>
          {lines.map((line, i) => (
            <div className="challan-line" key={i}>
              <select value={line.productId} onChange={(e) => updateLine(i, { productId: e.target.value })}>
                <option value="">Select product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {p.sku} (stock: {p.stock})</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={line.quantity}
                onChange={(e) => updateLine(i, { quantity: Number(e.target.value) })}
              />
              {line.productId && productStock(line.productId) !== null && line.quantity > (productStock(line.productId) as number) && (
                <span className="danger-text small">exceeds stock ({productStock(line.productId)})</span>
              )}
              <button type="button" className="btn-ghost" onClick={() => removeLine(i)}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={addLine}>+ Add product line</button>
        </div>

        <div className="span-2">
          <button className="btn-ghost" disabled={loading} onClick={() => submit("DRAFT")}>Save as Draft</button>
          <button className="btn-primary" disabled={loading} onClick={() => submit("CONFIRMED")}>
            {loading ? "Saving…" : "Confirm & reduce stock"}
          </button>
        </div>
      </div>
    </div>
  );
}
