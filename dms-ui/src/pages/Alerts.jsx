import { useEffect, useState, useMemo } from 'react';
import { getAlerts, getAlertDetail, acknowledgeAlert, sendAdvisory } from '../services/api';
import { severityColors } from '../utils/severity';
import SeverityBadge from '../components/shared/SeverityBadge';

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    getAlerts('all').then(a => {
      setAlerts(a);
      if (!selected && a.length) setSelected(a[0].id);
      setLoading(false);
    }).catch(()=> setLoading(false));
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!selected) { setDetail(null); return; }
    getAlertDetail(selected).then(setDetail).catch(()=>{});
  }, [selected]);

  const filtered = useMemo(() => {
    if (filter === 'all') return alerts;
    if (filter === 'active') return alerts.filter(a => a.status === 'ACTIVE');
    return alerts.filter(a => a.severity === filter);
  }, [alerts, filter]);

  const handleAck = async (id) => {
    const upd = await acknowledgeAlert(id);
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: upd.status } : a));
    setDetail(upd);
  };
  const handleAdv = async (id) => {
    const upd = await sendAdvisory(id);
    setAlerts(prev => prev.map(a => a.id === id ? a : a));
    setDetail(upd);
  };

  if (loading) return <div className="page"><div className="alert-detail alert-detail--empty"><p>Loading alerts…</p></div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Alerts</h2>
          <p className="page-subtitle">All violations — filter by severity, acknowledge or send advisory</p>
        </div>
        <div className="page-header__actions">
          <div className="filter-pills">
            {['all','active','CRITICAL','HIGH','MEDIUM','LOW'].map(f => (
              <button key={f} onClick={()=> setFilter(f)} className={`filter-pill ${filter===f ? 'filter-pill--active' : ''}`}>{f}</button>
            ))}
          </div>
          <span className="page-badge">{filtered.length} alerts</span>
        </div>
      </div>

      <div className="alerts-layout">
        <div className="alerts-list-panel">
          {filtered.map(a => {
            const c = severityColors(a.severity);
            const isCrit = a.severity === 'CRITICAL';
            return (
              <button key={a.id} onClick={()=> setSelected(a.id)} className={`alert-row ${selected===a.id ? 'alert-row--selected' : ''} ${a.status!=='ACTIVE' ? 'alert-row--resolved' : ''} ${isCrit ? 'alert-row--critical' : ''}`} style={!isCrit ? {borderLeftColor: c.border} : undefined}>
                <span className="alert-row__icon" style={{background: c.bg, borderColor: c.border, color: c.text}}>{a.icon || '⚠'}</span>
                <span className="alert-row__body"><span className="alert-row__title">{a.label} · {a.vehicle_registration}</span><span className="alert-row__meta">{a.route} · {a.severity}</span></span>
                <span className="alert-row__time">{a.time_ago}</span>
              </button>
            );
          })}
          {filtered.length===0 && <div className="live-alerts__empty">No alerts for this filter.</div>}
        </div>

        <div className="alerts-detail-panel">
          {!detail ? (
            <div className="alert-detail alert-detail--empty"><div className="alert-detail__empty-art">◇</div><p className="alert-detail__empty-title">Select an alert</p><p className="alert-detail__empty-sub">Choose a row on the left to inspect trip, evidence and actions.</p></div>
          ) : (
            <div className={`alert-detail ${detail.severity==='CRITICAL' ? 'alert-detail--critical' : ''}`}>
              <div className={`alert-detail__header ${detail.severity==='CRITICAL' ? 'alert-detail__header--critical' : ''}`} style={detail.severity!=='CRITICAL' ? {borderColor: severityColors(detail.severity).border} : undefined}>
                <div className="alert-detail__header-left">
                  <span className="alert-detail__header-icon" style={{background: severityColors(detail.severity).bg, borderColor: severityColors(detail.severity).border, color: severityColors(detail.severity).text}}>{detail.icon}</span>
                  <div className="alert-detail__header-text">
                    <span className="alert-detail__header-title">{detail.label} · {detail.vehicle_registration}</span>
                    <span className="alert-detail__header-sub">{detail.route} · {detail.time_ago}</span>
                  </div>
                  <SeverityBadge severity={detail.severity} />
                </div>
              </div>
              <div className="alerts-detail__grid">
                <div className="detail-card"><h4 className="detail-card__heading">Trip</h4><p className="detail-field__value" style={{textAlign:'left'}}>{detail.trip_details.driver_name} · {detail.trip_details.route}<br/>{detail.trip_details.shift_label} · {detail.trip_details.speed_at_event_kmh != null ? Math.round(detail.trip_details.speed_at_event_kmh) : '—'} km/h</p></div>
                <div className="detail-card"><h4 className="detail-card__heading">In-Cabin</h4><p className="detail-field__value" style={{textAlign:'left', fontSize:12}}>{detail.in_cabin_response.alarm_message || '—'}</p><p className="detail-card__captured">{detail.in_cabin_response.driver_ack_latency_seconds ?? '—'}s ack</p></div>
              </div>
              <div className="alerts-detail__actions" style={{padding:16, display:'flex', gap:10, justifyContent:'flex-end'}}>
                <button className="btn btn--primary" onClick={()=> handleAdv(detail.id)}>➤ Send advisory</button>
                <button className="btn btn--primary" disabled={detail.status!=='ACTIVE'} onClick={()=> handleAck(detail.id)}>{detail.status==='ACTIVE'?'✓ Acknowledge':'Acknowledged'}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
