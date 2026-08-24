import { useEffect, useMemo, useState } from 'react';
import { getAlerts, getVehicles } from '../services/api';

export default function Regions() {
  const [vehicles, setVehicles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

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

  const byRegion = useMemo(() => {
    const map = new Map();
    vehicles.forEach(v => {
      const r = v.region || 'Unassigned';
      if (!map.has(r)) map.set(r, { name: r, vehicles: [], alerts: [] });
      map.get(r).vehicles.push(v);
    });
    alerts.forEach(a => {
      const v = vehicles.find(x => x.registration === a.vehicle_registration);
      const r = v?.region || 'Unassigned';
      if (!map.has(r)) map.set(r, { name: r, vehicles: [], alerts: [] });
      map.get(r).alerts.push(a);
    });
    return Array.from(map.values());
  }, [vehicles, alerts]);

  if (loading) return <div className="page"><div className="alert-detail alert-detail--empty"><p>Loading regions…</p></div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Regions</h2>
          <p className="page-subtitle">Geographic fleet distribution — vehicles, edge health & active violations per region</p>
        </div>
        <span className="page-badge">{byRegion.length} regions · {vehicles.length} vehicles</span>
      </div>

      <div className={`region-grid ${byRegion.length === 1 ? 'region-grid--single' : ''}`}>
        {byRegion.map(r => {
          const critical = r.alerts.filter(a => a.severity === 'CRITICAL').length;
          const active = r.alerts.filter(a => a.status === 'ACTIVE').length;
          const online = r.vehicles.filter(v => v.edge_device_status === 'Online').length;
          const isSingle = byRegion.length === 1;
          return (
            <div key={r.name} className={`region-card ${critical ? 'region-card--critical' : ''} ${isSingle ? 'region-card--hero' : ''}`}>
              <div className="region-card__head">
                <span className="region-card__icon">⬡</span>
                <div>
                  <div className="region-card__name">{r.name}</div>
                  <div className="region-card__meta">{r.vehicles.length} vehicles · {active} active alerts · {online}/{r.vehicles.length} edge online</div>
                </div>
                {critical > 0 && <span className="region-card__critical">{critical} CRITICAL</span>}
              </div>
              {isSingle ? (
                <div className="region-card__hero-body">
                  <div className="region-card__stats">
                    <div className="region-stat"><span className="region-stat__label">Vehicles</span><span className="region-stat__value">{r.vehicles.length}</span><span className="region-stat__sub">Total fleet</span></div>
                    <div className="region-stat"><span className="region-stat__label">Online</span><span className="region-stat__value" style={{color:'#6ee7b7'}}>{online}/{r.vehicles.length}</span><span className="region-stat__sub">Edge health</span></div>
                    <div className="region-stat"><span className="region-stat__label">Alerts</span><span className="region-stat__value" style={{color: active ? '#f87171' : '#64748b'}}>{active}</span><span className="region-stat__sub">{critical} critical</span></div>
                  </div>
                  <div className="region-card__hero-right">
                    <div className="region-card__bar"><div className="region-card__bar-fill" style={{ width: `${r.vehicles.length ? (online/r.vehicles.length)*100 : 0}%` }} /></div>
                    <div className="region-card__vehicles">
                      {r.vehicles.map(v => (
                        <span key={v.registration} className="region-card__chip">{v.registration}</span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="region-card__stats">
                    <div className="region-stat"><span className="region-stat__label">Vehicles</span><span className="region-stat__value">{r.vehicles.length}</span></div>
                    <div className="region-stat"><span className="region-stat__label">Online</span><span className="region-stat__value" style={{color:'#6ee7b7'}}>{online}/{r.vehicles.length}</span></div>
                    <div className="region-stat"><span className="region-stat__label">Alerts</span><span className="region-stat__value" style={{color: active ? '#f87171' : '#64748b'}}>{active}</span></div>
                  </div>
                  <div className="region-card__bar"><div className="region-card__bar-fill" style={{ width: `${r.vehicles.length ? (online/r.vehicles.length)*100 : 0}%` }} /></div>
                  <div className="region-card__vehicles">
                    {r.vehicles.slice(0, 4).map(v => (
                      <span key={v.registration} className="region-card__chip">{v.registration}</span>
                    ))}
                    {r.vehicles.length > 4 && <span className="region-card__chip region-card__chip--more">+{r.vehicles.length - 4}</span>}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {byRegion.length === 0 && <div className="live-alerts__empty">No regions yet — seed demo data to populate.</div>}
    </div>
  );
}
