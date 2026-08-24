import { useEffect, useMemo, useState } from 'react';
import { getAlerts, getVehicles } from '../services/api';

function Bar({ label, value, max, color }) {
  const pct = max ? Math.round((value/max)*100) : 0;
  return (
    <div className="report-bar">
      <div className="report-bar__label">{label}</div>
      <div className="report-bar__track"><div className="report-bar__fill" style={{ width: `${pct}%`, background: color }} /></div>
      <div className="report-bar__value">{value}</div>
    </div>
  );
}

export default function Reports() {
  const [alerts, setAlerts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getAlerts('all'), getVehicles()]).then(([a,v])=> { setAlerts(a); setVehicles(v); setLoading(false); }).catch(()=> setLoading(false));
  }, []);

  const stats = useMemo(() => {
    const bySev = { CRITICAL:0, HIGH:0, MEDIUM:0, LOW:0 };
    alerts.forEach(a=> { if (bySev[a.severity] !== undefined) bySev[a.severity]++; });
    const ack = alerts.filter(a=> a.status!=='ACTIVE').length;
    const avg = (() => {
      const vals = alerts.map(a=> a.driver_ack_latency_seconds).filter(v=> v!=null);
      return vals.length ? (vals.reduce((s,v)=> s+v,0)/vals.length).toFixed(1) : '—';
    })();
    const maxSev = Math.max(1, ...Object.values(bySev));
    return { bySev, ack, avg, maxSev, total: alerts.length };
  }, [alerts]);

  if (loading) return <div className="page"><div className="alert-detail alert-detail--empty"><p>Loading reports…</p></div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Reports</h2>
          <p className="page-subtitle">Fleet analytics — severity breakdown, acknowledgement rate and response latency</p>
        </div>
        <span className="page-badge">{vehicles.length} vehicles · {stats.total} total violations</span>
      </div>

      <div className="reports-grid">
        <div className="report-card">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◈</span> Severity Mix</h4>
          <div className="report-bars">
            <Bar label="CRITICAL" value={stats.bySev.CRITICAL} max={stats.maxSev} color="#ef4444" />
            <Bar label="HIGH" value={stats.bySev.HIGH} max={stats.maxSev} color="#f59e0b" />
            <Bar label="MEDIUM" value={stats.bySev.MEDIUM} max={stats.maxSev} color="#eab308" />
            <Bar label="LOW" value={stats.bySev.LOW} max={stats.maxSev} color="#3b82f6" />
          </div>
          <div className="report-hint">Last 24h · edge-evaluated (primary) + backend fallback</div>
        </div>

        <div className="report-card">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◎</span> Acknowledgement</h4>
          <div className="report-big">{stats.total ? Math.round((stats.ack/stats.total)*100) : 0}%</div>
          <div className="report-sub">{stats.ack} / {stats.total} acknowledged</div>
          <div className="report-bar__track" style={{marginTop:12}}><div className="report-bar__fill" style={{ width: `${stats.total ? (stats.ack/stats.total)*100 : 0}%`, background: 'linear-gradient(90deg,#10b981,#3b82f6)' }} /></div>
        </div>

        <div className="report-card">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◐</span> Avg Response</h4>
          <div className="report-big" style={{color:'#34d399'}}>{stats.avg}<span style={{fontSize:16, color:'#64748b'}}>s</span></div>
          <div className="report-sub">Driver ack after buzzer · lower is better</div>
          <div className="report-hint" style={{marginTop:8}}>Target &lt; 6s · measured on-vehicle alarm agent</div>
        </div>

        <div className="report-card report-card--wide">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">⬢</span> Fleet Pulse (live)</h4>
          <div className="reports-mini-grid">
            <div className="report-mini"><span className="report-mini__label">Vehicles Active</span><span className="report-mini__value">{vehicles.length}</span></div>
            <div className="report-mini"><span className="report-mini__label">Unacknowledged</span><span className="report-mini__value" style={{color:'#fbbf24'}}>{stats.total - stats.ack}</span></div>
            <div className="report-mini"><span className="report-mini__label">Critical</span><span className="report-mini__value" style={{color:'#f87171'}}>{stats.bySev.CRITICAL}</span></div>
            <div className="report-mini"><span className="report-mini__label">Online Edge</span><span className="report-mini__value" style={{color:'#6ee7b7'}}>{vehicles.filter(v=> v.edge_device_status==='Online').length}/{vehicles.length}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
