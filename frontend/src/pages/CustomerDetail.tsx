import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, apiErrorMessage } from "../api/client";
import type { Customer } from "../api/types";
import { useAuth } from "../context/AuthContext";

export function CustomerDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const canEdit = user?.role === "ADMIN" || user?.role === "SALES";

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [note, setNote] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [error, setError] = useState("");
  const [editingStatus, setEditingStatus] = useState(false);

  async function load() {
    const res = await api.get(`/customers/${id}`);
    setCustomer(res.data);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function addFollowUp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.post(`/customers/${id}/follow-ups`, {
        note,
        followUpAt: followUpDate ? new Date(followUpDate).toISOString() : undefined,
      });
      setNote("");
      setFollowUpDate("");
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function changeStatus(status: string) {
    try {
      await api.put(`/customers/${id}`, { status });
      setEditingStatus(false);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  if (!customer) return <p className="muted">Loading…</p>;

  return (
    <div>
      <div className="page-header">
        <h1>{customer.name}</h1>
        {canEdit &&
          (editingStatus ? (
            <select defaultValue={customer.status} onChange={(e) => changeStatus(e.target.value)}>
              <option value="LEAD">Lead</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          ) : (
            <button className="btn-ghost" onClick={() => setEditingStatus(true)}>
              Status: {customer.status}
            </button>
          ))}
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="detail-grid">
        <div className="card">
          <h3>Details</h3>
          <dl>
            <dt>Business</dt><dd>{customer.businessName || "—"}</dd>
            <dt>Mobile</dt><dd>{customer.mobile}</dd>
            <dt>Email</dt><dd>{customer.email || "—"}</dd>
            <dt>GST</dt><dd>{customer.gstNumber || "—"}</dd>
            <dt>Type</dt><dd>{customer.customerType}</dd>
            <dt>Address</dt><dd>{customer.address || "—"}</dd>
            <dt>Notes</dt><dd>{customer.notes || "—"}</dd>
          </dl>
        </div>

        <div className="card">
          <h3>Follow-ups</h3>
          {canEdit && (
            <form onSubmit={addFollowUp} className="inline-form">
              <input placeholder="Note" required value={note} onChange={(e) => setNote(e.target.value)} />
              <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
              <button className="btn-primary" type="submit">Add</button>
            </form>
          )}
          <ul className="timeline">
            {(customer.followUps ?? []).map((f) => (
              <li key={f.id}>
                <div className="timeline-date">{new Date(f.followUpAt).toLocaleDateString()}</div>
                <div>{f.note}</div>
              </li>
            ))}
            {(customer.followUps ?? []).length === 0 && <li className="muted">No follow-ups yet.</li>}
          </ul>
        </div>
      </div>

      <div className="card">
        <h3>Recent challans</h3>
        <table className="data-table">
          <thead><tr><th>Challan #</th><th>Status</th><th>Total Qty</th><th>Date</th></tr></thead>
          <tbody>
            {(customer.challans ?? []).map((c) => (
              <tr key={c.id}>
                <td>{c.challanNumber}</td>
                <td><span className={`badge badge-${c.status.toLowerCase()}`}>{c.status}</span></td>
                <td>{c.totalQuantity}</td>
                <td>{new Date(c.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {(customer.challans ?? []).length === 0 && (
              <tr><td colSpan={4} className="muted">No challans yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
