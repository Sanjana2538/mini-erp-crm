import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, apiErrorMessage } from "../api/client";
import type { Challan } from "../api/types";
import { useAuth } from "../context/AuthContext";

export function Challans() {
  const { user } = useAuth();
  const canCreate = user?.role === "ADMIN" || user?.role === "SALES";
  const canChangeStatus = user?.role === "ADMIN" || user?.role === "SALES" || user?.role === "WAREHOUSE";

  const [challans, setChallans] = useState<Challan[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const res = await api.get("/challans", { params: { status: status || undefined } });
    setChallans(res.data.data);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function changeStatus(id: string, newStatus: string) {
    setError("");
    try {
      await api.patch(`/challans/${id}/status`, { status: newStatus });
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Sales Challans</h1>
        {canCreate && <Link className="btn-primary" to="/challans/new">+ New challan</Link>}
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="filter-bar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <table className="data-table">
        <thead>
          <tr><th>Challan #</th><th>Customer</th><th>Qty</th><th>Status</th><th>Date</th>{canChangeStatus && <th>Actions</th>}</tr>
        </thead>
        <tbody>
          {challans.map((c) => (
            <tr key={c.id}>
              <td>{c.challanNumber}</td>
              <td>{c.customer?.name}</td>
              <td>{c.totalQuantity}</td>
              <td><span className={`badge badge-${c.status.toLowerCase()}`}>{c.status}</span></td>
              <td>{new Date(c.createdAt).toLocaleDateString()}</td>
              {canChangeStatus && (
                <td>
                  {c.status === "DRAFT" && (
                    <>
                      <button className="btn-ghost" onClick={() => changeStatus(c.id, "CONFIRMED")}>Confirm</button>
                      <button className="btn-ghost" onClick={() => changeStatus(c.id, "CANCELLED")}>Cancel</button>
                    </>
                  )}
                  {c.status === "CONFIRMED" && (
                    <button className="btn-ghost" onClick={() => changeStatus(c.id, "CANCELLED")}>Cancel</button>
                  )}
                </td>
              )}
            </tr>
          ))}
          {challans.length === 0 && <tr><td colSpan={6} className="muted">No challans found.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
