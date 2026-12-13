import { useEffect, useState } from "react";
import { apiFetch } from "./api.js";
import "./Dashboard.css";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const ADMIN_URL = `${API_BASE_URL || "http://127.0.0.1:8000"}/admin/`;

function formatNumber(value, currency = false) {
  return new Intl.NumberFormat("en-IN", {
    ...(currency ? { style: "currency", currency: "INR", maximumFractionDigits: 2 } : {}),
  }).format(value);
}

function formatLabel(value) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function DashboardMetrics({ summary }) {
  const groups = Object.entries(summary).filter(
    ([, values]) => values && typeof values === "object" && !Array.isArray(values),
  );

  return groups.map(([group, values]) => {
    const metrics = Object.entries(values).filter(([, value]) => {
      if (value === null || value === "") return false;
      return Number.isFinite(Number(value));
    });

    if (!metrics.length) return null;

    return (
      <section className="dashboard-metric-section" key={group} aria-label={formatLabel(group)}>
        <h2 className="dashboard-section-title">{formatLabel(group)}</h2>
        <div className="dashboard-metric-grid">
          {metrics.map(([key, value]) => {
            const isCurrency = /amount|collected|revenue/i.test(key);
            return (
              <article className="dashboard-metric-card" key={key}>
                <span>{formatLabel(key)}</span>
                <strong>{formatNumber(Number(value), isCurrency)}</strong>
              </article>
            );
          })}
        </div>
      </section>
    );
  });
}

function DashboardBreakdown({ title, rows, labelKey }) {
  return (
    <section className="dashboard-panel">
      <h2 className="dashboard-panel-title">{title}</h2>
      {rows.length ? (
        <ul className="dashboard-breakdown-list">
          {rows.map((row) => (
            <li key={row[labelKey]}>
              <span>{row[labelKey]}</span>
              <strong>{formatNumber(Number(row.count))}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dashboard-empty">No data available yet.</p>
      )}
    </section>
  );
}

function RecentBookings({ bookings }) {
  return (
    <section className="dashboard-panel">
      <h2 className="dashboard-panel-title">Recent bookings</h2>
      {bookings.length ? (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th scope="col">Reference</th>
                <th scope="col">Appliance</th>
                <th scope="col">Service</th>
                <th scope="col">Date</th>
                <th scope="col">Technician</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.reference}</td>
                  <td>{booking.appliance}</td>
                  <td>{booking.service}</td>
                  <td>{booking.preferred_date}</td>
                  <td>{booking.assigned_technician || "Unassigned"}</td>
                  <td>
                    <span className="dashboard-status">{booking.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="dashboard-empty">No bookings yet.</p>
      )}
    </section>
  );
}

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function loadSummary() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiFetch("/api/dashboard/summary/", {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const requestError = new Error(data.error || "Unable to load the dashboard.");
          requestError.status = response.status;
          throw requestError;
        }
        if (isMounted) {
          setSummary(data);
          setLastUpdated(new Date());
        }
      } catch (requestError) {
        if (isMounted) setError(requestError);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadSummary();
    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  const retry = () => setRefreshKey((key) => key + 1);
  const needsAdminLogin =
    error &&
    (error.status === 401 ||
      error.status === 403 ||
      error.message?.includes("Administrator login is required."));

  if (loading && !summary) {
    return (
      <main className="dashboard-page dashboard-state">
        <h1>Loading dashboard</h1>
        <p>Retrieving the latest Fixora service summary…</p>
      </main>
    );
  }

  if (needsAdminLogin) {
    return (
      <main className="dashboard-page dashboard-state">
        <h1>Please log in as an administrator</h1>
        <p>Sign in through Django Admin, then return here to load the dashboard.</p>
        <div className="dashboard-state-actions">
          <a className="dashboard-button dashboard-button-primary" href={ADMIN_URL}>
            Open Django Admin
          </a>
          <button className="dashboard-button" type="button" onClick={retry}>
            I've logged in, reload
          </button>
        </div>
      </main>
    );
  }

  if (error && !summary) {
    return (
      <main className="dashboard-page dashboard-state">
        <h1>Dashboard unavailable</h1>
        <p role="alert">{error.message || "Unable to load the dashboard."}</p>
        <button className="dashboard-button dashboard-button-primary" type="button" onClick={retry}>
          Retry
        </button>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <span className="dashboard-eyebrow">FIXORA OPERATIONS</span>
          <h1>Dashboard</h1>
          <p>
            Last updated:{" "}
            {lastUpdated
              ? lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
              : "—"}
          </p>
        </div>
        <button
          className="dashboard-button dashboard-button-primary"
          type="button"
          onClick={retry}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      {error && (
        <div className="dashboard-error" role="alert">
          {error.message || "Unable to refresh the dashboard."}
          <button type="button" onClick={retry}>Retry</button>
        </div>
      )}

      {summary && (
        <>
          <DashboardMetrics summary={summary} />
          <div className="dashboard-panels">
            {Array.isArray(summary.bookings_by_status) && (
              <DashboardBreakdown
                title="Bookings by status"
                rows={summary.bookings_by_status}
                labelKey="status"
              />
            )}
            {Array.isArray(summary.bookings_by_appliance) && (
              <DashboardBreakdown
                title="Bookings by appliance"
                rows={summary.bookings_by_appliance}
                labelKey="appliance"
              />
            )}
          </div>
          {Array.isArray(summary.recent_bookings) && (
            <RecentBookings bookings={summary.recent_bookings} />
          )}
        </>
      )}
    </main>
  );
}

export default Dashboard;
