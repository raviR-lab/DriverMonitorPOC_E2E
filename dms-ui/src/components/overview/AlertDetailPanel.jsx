import { useState } from 'react';
import SeverityBadge from '../shared/SeverityBadge';
import { evidenceUrl } from '../../services/api';
import { severityColors, violationMeta } from '../../utils/severity';

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleTimeString();
}

function formatDuration(seconds) {
  if (seconds == null) return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function EvidenceMedia({ evidence }) {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const hasVideo = Boolean(evidence.video_url) && !videoError;
  const hasImage = Boolean(evidence.image_url) && !imgError;
  const captureTime = evidence.captured_at ? formatTime(evidence.captured_at) : null;

  // Prefer video if available — this is the actual clip captured for the driver
  if (hasVideo) {
    const videoSrc = evidenceUrl(evidence.video_url);
    const posterSrc = hasImage ? evidenceUrl(evidence.image_url) : undefined;
    return (
      <div className="evidence-media">
        <div className="evidence-media__frame evidence-media__frame--video">
          <video
            className="evidence-media__video"
            src={videoSrc}
            poster={posterSrc}
            controls
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
          />
          <span className="evidence-media__badge">● REC · Clip</span>
        </div>
        {/* If image also exists, show thumbnail strip */}
        {hasImage && (
          <div className="evidence-media__strip">
            <img
              className="evidence-media__thumb"
              src={evidenceUrl(evidence.image_url)}
              alt="Evidence frame"
              onError={() => setImgError(true)}
            />
            <span className="evidence-media__strip-label">Frame capture · {captureTime}</span>
          </div>
        )}
      </div>
    );
  }

  if (hasImage) {
    return (
      <div className="evidence-media">
        <div className="evidence-media__frame">
          <img
            className="evidence-media__img"
            src={evidenceUrl(evidence.image_url)}
            alt="Violation evidence"
            onError={() => setImgError(true)}
          />
          <span className="evidence-media__badge">Frame</span>
        </div>
      </div>
    );
  }

  // Nothing available or failed to load
  return (
    <div className="evidence-media evidence-media--empty">
      <div className="evidence-media__placeholder">
        <div className="evidence-media__placeholder-icon">◯</div>
        <div className="evidence-media__placeholder-text">
          <strong>No clip available</strong>
          <span>{evidence.sync_status === 'PENDING' ? 'Awaiting upload from edge device…' : 'Evidence not uploaded for this event'}</span>
        </div>
      </div>
    </div>
  );
}

export default function AlertDetailPanel({ alert, loading, onAcknowledge, onSendAdvisory, onCallDriver }) {
  const [expanded, setExpanded] = useState(false);

  if (loading && !alert) {
    return (
      <div className="alert-detail alert-detail--empty">
        <div className="alert-detail__skeleton">
          <div className="skeleton skeleton--header" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line" />
        </div>
        <p className="alert-detail__loading">Loading alert…</p>
      </div>
    );
  }

  if (!alert) {
    return (
      <div className="alert-detail alert-detail--empty">
        <div className="alert-detail__empty-art">◇</div>
        <p className="alert-detail__empty-title">No alert selected</p>
        <p className="alert-detail__empty-sub">Select an alert from the live list to see full details, evidence clip, and recommended action.</p>
      </div>
    );
  }

  const meta = violationMeta(alert.violation_type);
  const colors = severityColors(alert.severity);
  const { trip_details: trip, evidence, location, vehicle_details: vehicle, in_cabin_response: cabin, recommended_action: recommended } = alert;

  const isCritical = alert.severity === 'CRITICAL';
  const isDrowsiness = alert.violation_type === 'DROWSINESS_PATTERN';
  const attentionClass = isCritical || isDrowsiness ? 'alert-detail--critical' : '';
  const googleMapsUrl =
    location.lat != null && location.lon != null
      ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lon}`
      : null;
  const hasCoords = Boolean(googleMapsUrl);

  return (
    <div className={`alert-detail ${attentionClass} ${isDrowsiness ? 'alert-detail--drowsiness' : ''}${expanded ? ' alert-detail--expanded' : ''}`}>
      <div className={`alert-detail__header ${isCritical ? 'alert-detail__header--critical' : ''}`} style={!isCritical ? { borderColor: colors.border } : undefined}>
        <div className="alert-detail__header-left">
          <span className="alert-detail__header-icon" style={isCritical ? undefined : { background: colors.bg, borderColor: colors.border, color: colors.text }}>
            {meta.icon}
          </span>
          <div className="alert-detail__header-text">
            <span className={`alert-detail__header-title ${isCritical ? 'alert-detail__header-title--critical' : ''}`}>
              {meta.label} · {alert.vehicle_registration}
            </span>
            <span className="alert-detail__header-sub">{alert.route || '—'} · {alert.time_ago}</span>
          </div>
          <SeverityBadge severity={alert.severity} />
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => setExpanded((e) => !e)}>
          {expanded ? 'Collapse' : 'Expand'}
        </button>
      </div>

      <div className="alert-detail__grid">
        <section className={`detail-card ${isCritical ? 'detail-card--critical' : ''}`}>
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◈</span> Trip Details</h4>
          <div className="detail-card__fields">
            <div className="detail-field"><span className="detail-field__label">Driver</span><span className="detail-field__value">{trip.driver_name} {trip.driver_id ? `· ID ${trip.driver_id}` : ''}</span></div>
            <div className="detail-field"><span className="detail-field__label">Route</span><span className="detail-field__value">{trip.route || '—'}</span></div>
            <div className="detail-field"><span className="detail-field__label">Shift</span><span className="detail-field__value">{trip.shift_label || '—'}</span></div>
            <div className="detail-field"><span className="detail-field__label">Speed at event</span><span className="detail-field__value">{trip.speed_at_event_kmh != null ? `${Math.round(trip.speed_at_event_kmh)} km/h` : '—'}</span></div>
            <div className="detail-field"><span className="detail-field__label">Trip started</span><span className="detail-field__value">{formatTime(trip.trip_started_at)} · {formatDuration(trip.elapsed_trip_seconds)}</span></div>
          </div>
          {/* Current Location — now inside Trip Details as requested */}
          <div className="trip-location">
            <div className="trip-location__divider" />
            <div className="trip-location__header"><span>📍</span> Current Location</div>
            {hasCoords ? (
              <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="trip-location__link" title="Open in Google Maps">
                <span className="trip-location__coords">{`${Number(location.lat).toFixed(4)}°N, ${Number(location.lon).toFixed(4)}°E`}</span>
                {location.waypoint_name && <span className="trip-location__waypoint">· {location.distance_to_waypoint_km} km from {location.waypoint_name}</span>}
                <span className="trip-location__cta">↗ Map</span>
              </a>
            ) : (
              <span className="trip-location__coords trip-location__coords--empty">—</span>
            )}
          </div>
        </section>

        <section className={`detail-card detail-card--evidence ${isCritical ? 'detail-card--critical' : ''}`}>
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◎</span> Evidence</h4>
          <EvidenceMedia evidence={evidence} />
          <div className="detail-card__meta-row">
            <span className={`detail-card__meta ${isCritical ? 'detail-card__meta--critical' : ''}`}><em>Severity</em> {evidence.severity}</span>
            <span className="detail-card__meta"><em>Window</em> {evidence.frame_window}</span>
            <span className={`detail-card__meta detail-card__meta--sync ${evidence.sync_status === 'SYNCED' ? 'is-synced' : ''}`}>{evidence.sync_status === 'SYNCED' ? '✓ Synced' : evidence.sync_status}</span>
          </div>
          <div className="detail-card__captured">Captured at {formatTime(evidence.captured_at)}</div>
        </section>
      </div>

      {/* Bottom 3 — horizontally stacked (Current Location moved into Trip Details) */}
      <div className="alert-detail__row alert-detail__row--horizontal">
        <section className="detail-card">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">⬢</span> Vehicle Details</h4>
          <div className="detail-card__fields">
            <div className="detail-field"><span className="detail-field__label">Registration</span><span className="detail-field__value">{vehicle.registration}</span></div>
            <div className="detail-field"><span className="detail-field__label">Type</span><span className="detail-field__value">{vehicle.vehicle_type}</span></div>
            <div className="detail-field"><span className="detail-field__label">Edge device</span><span className="detail-field__value">{vehicle.edge_device_status} · fw {vehicle.firmware_version}</span></div>
          </div>
        </section>

        <section className="detail-card detail-card--in-cabin">
          <h4 className="detail-card__heading"><span className="detail-card__heading-icon">◐</span> In-Cabin Response</h4>
          <div className="detail-card__fields">
            <div className="detail-field"><span className="detail-field__label">Buzzer</span><span className="detail-field__value">Fired at {formatTime(cabin.buzzer_fired_at)}</span></div>
            <div className="detail-field"><span className="detail-field__label">Driver ack</span><span className="detail-field__value">{cabin.driver_ack_latency_seconds != null ? `${cabin.driver_ack_latency_seconds}s` : '—'}</span></div>
            <div className="detail-field"><span className="detail-field__label">Speed</span><span className="detail-field__value">{cabin.speed_before_kmh != null ? `${Math.round(cabin.speed_before_kmh)} → ${Math.round(cabin.speed_after_kmh)} km/h` : '—'}</span></div>
            {cabin.alarm_message && <p className="detail-card__alarm-msg">“{cabin.alarm_message}”</p>}
          </div>
        </section>

        <section className="detail-card detail-card--recommended">
          <div className="ai-sweep" aria-hidden="true" />
          <h4 className="detail-card__heading">
            <span className="ai-icon-orbit" aria-hidden="true">
              <span className="detail-card__heading-icon">✦</span>
              <span className="orbit-rail orbit-rail--icon">
                <span className="orbit-dot" />
                <span className="orbit-dot orbit-dot--trail" />
                <span className="orbit-dot orbit-dot--trail2" />
              </span>
            </span>
            Recommended Action <span className="ai-badge">AI</span>
          </h4>
          <p className="detail-card__recommended-text">{recommended.text}</p>
          {recommended.advisory_sent_at && <p className="detail-card__advisory-sent">Advisory sent ✓ · {new Date(recommended.advisory_sent_at).toLocaleTimeString()}</p>}
          <button type="button" className="btn btn--primary btn--small" onClick={() => onSendAdvisory(alert.id)}>
            Send advisory
          </button>
        </section>
      </div>

      <div className="alert-detail__actions">
        <button type="button" className="btn btn--primary" onClick={() => onCallDriver(alert.id)}>
          📞 Call driver
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={alert.status !== 'ACTIVE'}
          onClick={() => onAcknowledge(alert.id)}
        >
          {alert.status === 'ACTIVE' ? '✓ Acknowledge' : 'Acknowledged ✓'}
        </button>
        <button type="button" className="btn btn--primary" onClick={() => onSendAdvisory(alert.id)}>
          ➤ Send advisory
        </button>
      </div>
    </div>
  );
}
