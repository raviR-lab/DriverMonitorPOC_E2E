import { useEffect, useMemo, useState } from 'react';
import { getAlerts, getVehicles } from '../services/api';
import { severityColors } from '../utils/severity';
import SeverityBadge from '../components/shared/SeverityBadge';

export default function RoutesPage() {
  const [vehicles, setVehicles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getVehicles(), getAlerts('all')]).then(([v, a]) => {
      if (!alive) return;
      setVehicles(v);
      setAlerts(a);
      setLoading(false);
    }).catch(() => setLoading(false));
    return () => { alive = false; };
  }, []);

  const byRoute = useMemo(() => {
    const map = new Map();
    const ensure = (name) => {
      if (!map.has(name)) map.set(name, { name, count: 0, vehicles: new Set(), alerts: [] });
      return map.get(name);
    };
    alerts.forEach(a => {
      const r = a.route || 'Unassigned';
      const e = ensure(r);
      e.alerts.push(a);
      e.count += 1;
      if (a.vehicle_registration) e.vehicles.add(a.vehicle_registration);
    });
    vehicles.forEach(v => {
      const r = v.route_default || 'Unassigned';
      if (!map.has(r) && r !== 'Unassigned') ensure(r);
    });
    return Array.from(map.values()).sort((x,y) => y.count - x.count);
  }, [vehicles, alerts]);

  if (loading) return <div className="page"><div className="alert-detail alert-detail--empty"><p>Loading routes…</p></div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Routes</h2>
          <p className="page-subtitle">Corridor view — violations, vehicles and activity per route segment</p>
        </div>
        <span className="page-badge">{byRoute.length} routes · {alerts.length} total events</span>
      </div>

      <div className="route-list">
        {byRoute.map(r => {
          const critical = r.alerts.filter(a => a.severity === 'CRITICAL').length;
          const high = r.alerts.filter(a => a.severity === 'HIGH').length;
          return (
            <div key={r.name} className={`route-card ${critical ? 'route-card--critical' : ''}`}>
              <div className="route-card__left">
                <span className="route-card__icon">⬢</span>
                <div>
                  <div className="route-card__name">{r.name}</div>
                  <div className="route-card__meta">{r.vehicles.size} vehicles · {r.alerts.length} alerts</div>
                </div>
              </div>
              <div className="route-card__center">
                <div className="route-card__pills">
                  <span className="route-pill route-pill--low">{r.alerts.filter(a=>a.severity==='LOW').length} LOW</span>
                  <span className="route-pill route-pill--med">{r.alerts.filter(a=>a.severity==='MEDIUM').length} MED</span>
                  <span className="route-pill route-pill--high">{high} HIGH</span>
                  <span className="route-pill route-pill--crit">{critical} CRIT</span>
                </div>
                <div className="route-card__bar">
                  <div className="route-card__bar-seg route-card__bar-seg--low" style={{ flex: r.alerts.filter(a=>a.severity==='LOW').length || 0.5 }} />
                  <div className="route-card__bar-seg route-card__bar-seg--med" style={{ flex: r.alerts.filter(a=>a.severity==='MEDIUM').length || 0.5 }} />
                  <div className="route-card__bar-seg route-card__bar-seg--high" style={{ flex: high || 0.5 }} />
                  <div className="route-card__bar-seg route-card__bar-seg--crit" style={{ flex: critical || 0.5 }} />
                </div>
              </div>
              <div className="route-card__right">
                <span className="route-card__vehicles">{Array.from(r.vehicles).slice(0,2).join(' · ') || '—'}</span>
                <button className="btn btn--primary btn--small" onClick={() => setSelected(r)}>View</button>
              </div>
            </div>
          );
        })}
        {byRoute.length === 0 && <div className="live-alerts__empty">No routes yet.</div>}
      </div>

      {selected && (
        <div className="vehicle-modal-overlay" onClick={() => setSelected(null)}>
          <div className="vehicle-modal" onClick={e => e.stopPropagation()}>
            <div className="vehicle-modal__head">
              <div>
                <div className="vehicle-modal__title">{selected.name}</div>
                <div className="vehicle-modal__sub">{selected.vehicles.size} vehicles · {selected.alerts.length} alerts · Corridor segment</div>
              </div>
              <button className="btn btn--ghost btn--small" onClick={() => setSelected(null)}>✕ Close</button>
            </div>

            <div className="vehicle-modal__stats">
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Vehicles</span><span className="vehicle-modal__stat-value">{selected.vehicles.size}</span></div>
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Critical</span><span className="vehicle-modal__stat-value" style={{color:'#f87171'}}>{selected.alerts.filter(a=>a.severity==='CRITICAL').length}</span></div>
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Alerts</span><span className="vehicle-modal__stat-value">{selected.alerts.length}</span></div>
            </div>

            <div className="vehicle-modal__alerts">
              <div className="vehicle-modal__section-title">Vehicles on this route</div>
              <div style={{display:'flex', flexWrap:'wrap', gap:6, marginBottom:8}}>
                {Array.from(selected.vehicles).map(reg => (
                  <span key={reg} className="chip chip--muted" style={{fontSize:11}}>{reg}</span>
                ))}
                {selected.vehicles.size===0 && <span className="chip chip--muted">No vehicles assigned</span>}
              </div>

              <div className="vehicle-modal__section-title" style={{marginTop:12}}>Recent alerts</div>
              {selected.alerts.length === 0 ? (
                <div className="live-alerts__empty" style={{marginTop:8}}>No alerts on this route — clear.</div>
              ) : (
                selected.alerts.slice(0,6).map(a => {
                  const c = severityColors(a.severity);
                  return (
                    <div key={a.id} className="vehicle-modal__alert">
                      <span className="vehicle-modal__alert-icon" style={{background:c.bg, borderColor:c.border, color:c.text}}>{a.icon || '⚠'}</span>
                      <div style={{flex:1, minWidth:0}}>
                        <div className="vehicle-modal__alert-title">{a.label} <span style={{fontWeight:400, color:'var(--text-muted)'}}>· {a.vehicle_registration}</span></div>
                        <div className="vehicle-modal__alert-meta">{a.severity} · {a.time_ago} · {a.status}</div>
                      </div>
                      <SeverityBadge severity={a.severity} />
                    </div>
                  );
                })
              )}
            </div>

            <div className="vehicle-modal__actions">
              <button className="btn btn--ghost" onClick={() => setSelected(null)}>Close</button>
              <button className="btn btn--primary" onClick={() => setSelected(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
