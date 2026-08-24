function formatResponseTime(seconds) {
  if (seconds == null) return '—';
  return `${Math.round(seconds)}s`;
}

const Icons = {
  'Vehicles Active': ({ color }) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 18V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="7" cy="18" r="1.7" fill={color} stroke="none" />
      <circle cx="17" cy="18" r="1.7" fill={color} stroke="none" />
    </svg>
  ),
  'Critical Alerts': ({ color }) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4" />
      <circle cx="12" cy="17" r="0.9" fill={color} stroke="none" />
    </svg>
  ),
  'Unacknowledged': ({ color }) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7-6 9-6 9s-6-2-6-9" />
      <path d="M10.3 21a1.85 1.85 0 0 0 3.4 0" />
      <circle cx="17.5" cy="6.5" r="2.2" fill={color} stroke="none" />
    </svg>
  ),
  'Avg Response Time': ({ color }) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="13.2" r="7" />
      <path d="M12 10.2v3.2l2.2 1.4" />
      <path d="M9 2h6" />
      <path d="M12 2v2.2" />
      <circle cx="12" cy="13.2" r="0.9" fill={color} stroke="none" />
    </svg>
  ),
};

const CARD_META = {
  'Vehicles Active': { Icon: Icons['Vehicles Active'], accent: '#60a5fa' },
  'Critical Alerts': { Icon: Icons['Critical Alerts'], accent: '#f87171' },
  'Unacknowledged': { Icon: Icons['Unacknowledged'], accent: '#fbbf24' },
  'Avg Response Time': { Icon: Icons['Avg Response Time'], accent: '#34d399' },
};

export default function SummaryCards({ vehiclesActive, criticalAlerts, unacknowledged, avgResponseTimeSeconds }) {
  const cards = [
    { label: 'Vehicles Active', value: vehiclesActive },
    { label: 'Critical Alerts', value: criticalAlerts },
    { label: 'Unacknowledged', value: unacknowledged },
    { label: 'Avg Response Time', value: formatResponseTime(avgResponseTimeSeconds) },
  ];

  return (
    <div className="summary-cards">
      {cards.map((card) => {
        const meta = CARD_META[card.label];
        const Icon = meta.Icon;
        return (
          <div className="summary-card" key={card.label}>
            <div className="summary-card__top">
              <span className="summary-card__icon" style={{ color: meta.accent, borderColor: `${meta.accent}22`, background: `${meta.accent}14` }}>
                <Icon color={meta.accent} />
              </span>
              <span className="summary-card__label">{card.label.toUpperCase()}</span>
            </div>
            <div className="summary-card__value">{card.value}</div>
          </div>
        );
      })}
    </div>
  );
}
