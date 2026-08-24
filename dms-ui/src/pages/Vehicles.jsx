import { useEffect, useState } from 'react';
import { getVehicles, getAlerts } from '../services/api';
import { severityColors } from '../utils/severity';
import SeverityBadge from '../components/shared/SeverityBadge';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    Promise.all([getVehicles(), getAlerts('all')]).then(([v,a]) => {
      setVehicles(v);
      setAlerts(a);
      setLoading(false);
    }).catch(()=> setLoading(false));
  }, []);

  const filtered = vehicles.filter(v => {
    if (!q) return true;
    const s = q.toLowerCase();
    return v.registration.toLowerCase().includes(s) || (v.region||'').toLowerCase().includes(s) || (v.vehicle_type||'').toLowerCase().includes(s);
  });

  const alertsByReg = new Map();
  alerts.forEach(a => {
    const c = alertsByReg.get(a.vehicle_registration) || 0;
    alertsByReg.set(a.vehicle_registration, c+1);
  });

  const selectedAlerts = selected ? alerts.filter(a => a.vehicle_registration === selected.registration) : [];

  if (loading) return <div className="page"><div className="alert-detail alert-detail--empty"><p>Loading vehicles…</p></div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Vehicles</h2>
          <p className="page-subtitle">Fleet registry — edge status, type and live alert load per vehicle</p>
        </div>
        <div className="page-header__actions">
          <input className="page-search" placeholder="Search registration or region…" value={q} onChange={e=> setQ(e.target.value)} />
          <span className="page-badge">{filtered.length} / {vehicles.length} vehicles</span>
        </div>
      </div>

      <div className="vehicle-table-wrap">
        <div className="vehicle-table__head">
          <span>Registration</span><span>Type</span><span>Region</span><span>Edge</span><span>Alerts</span><span></span>
        </div>
        <div className="vehicle-table__body">
          {filtered.map(v => {
            const n = alertsByReg.get(v.registration) || 0;
            const isOnline = v.edge_device_status === 'Online';
            return (
              <div key={v.registration} className="vehicle-row">
                <span className="vehicle-row__reg">{v.registration}</span>
                <span className="vehicle-row__type">{v.vehicle_type}</span>
                <span className="vehicle-row__region"><span className="chip chip--muted">{v.region || '—'}</span></span>
                <span className="vehicle-row__edge">
                  <span className={`status-dot status-dot--${isOnline ? 'live' : 'offline'}`}><span className="status-dot__dot" />{v.edge_device_status}</span>
                </span>
                <span className="vehicle-row__alerts">
                  <span className={`chip ${n ? 'chip--warn' : 'chip--ok'}`}>{n} {n===1?'alert':'alerts'}</span>
                </span>
                <span className="vehicle-row__cta">
                  <button className="btn btn--primary btn--small" onClick={() => setSelected(v)}>View</button>
                </span>
              </div>
            );
          })}
          {filtered.length===0 && <div className="live-alerts__empty" style={{margin:16}}>No vehicles match “{q}”.</div>}
        </div>
      </div>

      {selected && (
        <div className="vehicle-modal-overlay" onClick={() => setSelected(null)}>
          <div className="vehicle-modal" onClick={e => e.stopPropagation()}>
            <div className="vehicle-modal__head">
              <div>
                <div className="vehicle-modal__title">{selected.registration}</div>
                <div className="vehicle-modal__sub">{selected.vehicle_type} · {selected.region || 'Unassigned'} · <span className={`status-dot status-dot--${selected.edge_device_status==='Online'?'live':'offline'}`} style={{display:'inline-flex'}}><span className="status-dot__dot" />{selected.edge_device_status}</span></div>
              </div>
              <button className="btn btn--ghost btn--small" onClick={() => setSelected(null)}>✕ Close</button>
            </div>

            <div className="vehicle-modal__stats">
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Alerts</span><span className="vehicle-modal__stat-value">{selectedAlerts.length}</span></div>
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Critical</span><span className="vehicle-modal__stat-value" style={{color:'#f87171'}}>{selectedAlerts.filter(a=>a.severity==='CRITICAL').length}</span></div>
              <div className="vehicle-modal__stat"><span className="vehicle-modal__stat-label">Active</span><span className="vehicle-modal__stat-value" style={{color:'#fbbf24'}}>{selectedAlerts.filter(a=>a.status==='ACTIVE').length}</span></div>
            </div>

            <div className="vehicle-modal__alerts">
              <div className="vehicle-modal__section-title">Recent alerts</div>
              {selectedAlerts.length === 0 ? (
                <div className="live-alerts__empty" style={{marginTop:8}}>No alerts for this vehicle — all clear.</div>
              ) : (
                selectedAlerts.slice(0,6).map(a => {
                  const c = severityColors(a.severity);
                  return (
                    <div key={a.id} className="vehicle-modal__alert">
                      <span className="vehicle-modal__alert-icon" style={{background:c.bg, borderColor:c.border, color:c.text}}>{a.icon || '⚠'}</span>
                      <div style={{flex:1, minWidth:0}}>
                        <div className="vehicle-modal__alert-title">{a.label} <span style={{fontWeight:400, color:'var(--text-muted)'}}>· {a.severity}</span></div>
                        <div className="vehicle-modal__alert-meta">{a.route || '—'} · {a.time_ago} · {a.status}</div>
                      </div>
                      <SeverityBadge severity={a.severity} />
                    </div>
                  );
                })
              )}
            </div>

            <div className="vehicle-modal__actions">
              <button className="btn btn--ghost" onClick={() => setSelected(null)}>Close</button>
              <button className="btn btn--primary" onClick={() => { setSelected(null); window.location.hash = `#/alerts`; }}>View in Alerts</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
