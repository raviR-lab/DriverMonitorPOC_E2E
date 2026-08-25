import { useEffect, useRef } from 'react';
import { severityColors, violationMeta } from '../../utils/severity';

function AlertRow({ alert, selected, onSelect }) {
  const ref = useRef(null);

  useEffect(() => {
    if (selected && ref.current) {
      ref.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selected]);

  const meta = violationMeta(alert.violation_type);
  const isResolved = alert.status !== 'ACTIVE';
  const colors = severityColors(alert.severity);
  const isCritical = alert.severity === 'CRITICAL';
  const isDrowsiness = alert.violation_type === 'DROWSINESS_PATTERN';

  const style = isResolved
    ? { borderLeftColor: '#334155' }
    : {
        borderLeftColor: colors.border,
      };

  const attention = isCritical || isDrowsiness;

  return (
    <button
      type="button"
      ref={ref}
      className={`alert-row${selected ? ' alert-row--selected' : ''}${isResolved ? ' alert-row--resolved' : ''}${attention && !isResolved ? ' alert-row--critical' : ''}`}
      style={style}
      onClick={() => onSelect(alert.id)}
    >
      <span
        className="alert-row__icon"
        style={!isResolved ? { background: isCritical ? 'rgba(239,68,68,0.18)' : colors.bg, borderColor: isCritical ? '#ef4444' : colors.border, color: isCritical ? '#fecaca' : colors.text } : undefined}
      >
        {isResolved ? '✓' : meta.icon}
      </span>
      <span className="alert-row__body">
        <span className={`alert-row__title ${attention && !isResolved ? 'alert-row__title--critical' : ''}`}>{meta.label}</span>
        <span className="alert-row__meta">
          {alert.vehicle_registration}
          {alert.route ? ` · ${alert.route}` : ''}
        </span>
      </span>
      <span className="alert-row__time">{isResolved ? 'resolved' : alert.time_ago}</span>
    </button>
  );
}

export default function LiveAlertsList({ alerts, selectedId, onSelect }) {
  return (
    <div className="live-alerts">
      <div className="panel-header">
        <span>Live Alerts</span>
        <span className="panel-header__count">{alerts.length}</span>
      </div>
      <div className="live-alerts__list">
        {alerts.length === 0 && <div className="live-alerts__empty">No alerts — all clear.</div>}
        {alerts.map((alert) => (
          <AlertRow key={alert.id} alert={alert} selected={alert.id === selectedId} onSelect={onSelect} />
        ))}
      </div>
      <div className="live-alerts__footnote">{alerts.length} total · scroll to view</div>
    </div>
  );
}
