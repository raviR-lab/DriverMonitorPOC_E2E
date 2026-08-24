import { useEffect, useState } from 'react';
import { EDGE_FEED_URL, EDGE_BASE_URL } from '../../services/api';

export default function LiveFeedCard() {
  const [status, setStatus] = useState('connecting'); // connecting | live | offline
  const [stamp, setStamp] = useState(0);

  // MJPEG <img> tags don't fire reliable load events; poll the edge's /stats
  // endpoint to derive feed health, and re-mount the stream if it drops.
  useEffect(() => {
    let alive = true;
    const check = () => {
      fetch(`${EDGE_BASE_URL}/stats`, { mode: 'cors' })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then(() => { if (alive) { setStatus('live'); setStamp(Date.now()); } })
        .catch(() => { if (alive) setStatus('offline'); });
    };
    check();
    const t = setInterval(check, 5000);
    return () => { alive = false; clearInterval(t); };
  }, [stamp]);

  return (
    <div className={`live-feed-card ${status === 'offline' ? 'live-feed-card--offline' : ''}`}>
      <div className="live-feed-card__header">
        <span className="live-feed-card__title">
          <span className={`live-dot ${status === 'live' ? 'live-dot--on' : ''}`} />
          LIVE IN-CABIN FEED
        </span>
        <span className={`live-feed-card__chip live-feed-card__chip--${status}`}>
          {status === 'live' ? 'EDGE ONLINE' : status === 'connecting' ? 'CONNECTING…' : 'EDGE OFFLINE'}
        </span>
      </div>
      <div className="live-feed-card__viewport">
        {status !== 'offline' ? (
          <img
            key={stamp}
            src={EDGE_FEED_URL}
            alt="Live in-cabin camera stream from the edge device"
            className="live-feed-card__stream"
          />
        ) : (
          <div className="live-feed-card__empty">
            <div className="live-feed-card__empty-art">⌖</div>
            <p className="live-feed-card__empty-title">Edge device not reachable</p>
            <p className="live-feed-card__empty-sub">
              Start <code>dms-edge</code> — its camera stream, YOLO + Face-Mesh overlay and
              EAR/MAR/Yaw HUD will appear here without a page refresh.
            </p>
          </div>
        )}
      </div>
      <div className="live-feed-card__footer">
        <span>dms-edge · MediaPipe Face Mesh + YOLOv8n · on-device inference</span>
        <span className="live-feed-card__latency">{status === 'live' ? '~20 fps · MJPEG' : '—'}</span>
      </div>
    </div>
  );
}
