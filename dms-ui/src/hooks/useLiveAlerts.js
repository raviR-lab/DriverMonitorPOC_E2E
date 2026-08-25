import { useCallback, useEffect, useRef, useState } from 'react';
import { acknowledgeAlert, getAlertDetail, getAlerts, getVehicles, sendAdvisory } from '../services/api';
import { createAlertsSocket } from '../services/websocket';

function upsertAlert(alerts, incoming) {
  const idx = alerts.findIndex((a) => a.id === incoming.id);
  if (idx === -1) return [incoming, ...alerts];
  const next = alerts.slice();
  next[idx] = incoming;
  return next;
}

function toSummaryShape(detail) {
  const { trip_details, evidence, location, vehicle_details, in_cabin_response, recommended_action, ...summary } = detail;
  return summary;
}

const DETAIL_REFETCH_MIN_MS = 2500;

export function useLiveAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [selectedAlertId, setSelectedAlertId] = useState(null);
  const [alertDetail, setAlertDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const selectedAlertIdRef = useRef(selectedAlertId);
  selectedAlertIdRef.current = selectedAlertId;
  const alertsRef = useRef([]);
  alertsRef.current = alerts;
  const detailAbortRef = useRef(null);
  const lastDetailFetchRef = useRef({ id: null, ts: 0 });

  const refreshDetail = useCallback(async (id, { force = false } = {}) => {
    if (!id) return;
    const now = Date.now();
    // Debounce: WS updates for the selected alert fire several times a second —
    // don't let them crowd out click-driven fetches.
    if (!force && lastDetailFetchRef.current.id === id && now - lastDetailFetchRef.current.ts < DETAIL_REFETCH_MIN_MS) {
      return;
    }
    lastDetailFetchRef.current = { id, ts: now };
    if (detailAbortRef.current) detailAbortRef.current.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    setDetailLoading(true);
    try {
      const detail = await getAlertDetail(id, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setAlertDetail(detail);
    } catch (err) {
      if (err?.name !== 'AbortError') console.error('Failed to load alert detail', err);
    } finally {
      if (!controller.signal.aborted) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [alertList, vehicleList] = await Promise.all([getAlerts('active'), getVehicles()]);
        if (cancelled) return;
        setAlerts(alertList);
        setVehicles(vehicleList);
        if (alertList.length > 0) setSelectedAlertId(alertList[0].id);
        setLastUpdatedAt(Date.now());
      } catch (err) {
        console.error('Failed to load initial fleet data', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const socket = createAlertsSocket((message) => {
      if (message.type !== 'alert_created' && message.type !== 'alert_updated') return;
      setAlerts((prev) => upsertAlert(prev, message.alert));
      setLastUpdatedAt(Date.now());
      if (selectedAlertIdRef.current === message.alert.id) {
        refreshDetail(message.alert.id);
      } else if (!selectedAlertIdRef.current) {
        setSelectedAlertId(message.alert.id);
      }
    }, setConnectionStatus);

    return () => socket.close();
  }, [refreshDetail]);

  useEffect(() => {
    // force: a click must always fetch — the WS debounce may have fetched this id
    // moments earlier, and skipping would leave the empty placeholder on screen.
    if (selectedAlertId) refreshDetail(selectedAlertId, { force: true });
    else setAlertDetail(null);
  }, [selectedAlertId, refreshDetail]);

  const selectAlert = useCallback((id) => {
    setSelectedAlertId(id);
    // Instant feedback: paint the row's summary into the detail panel right away;
    // the full detail (trip/evidence/location) fills in when the fetch lands.
    const summary = alertsRef.current.find((a) => a.id === id);
    if (summary) {
      setAlertDetail((cur) => (cur && cur.id === id && !cur._pending ? cur : {
        ...summary,
        _pending: true,
        trip_details: {},
        evidence: {},
        location: {},
        vehicle_details: {},
        in_cabin_response: {},
        recommended_action: {},
      }));
    }
  }, []);

  const acknowledge = useCallback(async (id) => {
    const updated = await acknowledgeAlert(id);
    setAlerts((prev) => upsertAlert(prev, toSummaryShape(updated)));
    setAlertDetail(updated);
    setLastUpdatedAt(Date.now());
  }, []);

  const advise = useCallback(async (id, message) => {
    const updated = await sendAdvisory(id, message);
    setAlerts((prev) => upsertAlert(prev, toSummaryShape(updated)));
    setAlertDetail(updated);
    setLastUpdatedAt(Date.now());
  }, []);

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const ackLatencies = alerts.map((a) => a.driver_ack_latency_seconds).filter((v) => v != null);
  const avgResponseTimeSeconds = ackLatencies.length
    ? ackLatencies.reduce((sum, v) => sum + v, 0) / ackLatencies.length
    : null;

  return {
    alerts,
    vehicles,
    summary: {
      // "Active" = vehicle data received within the last 2 minutes. Recomputed on every
      // WS tick (lastUpdatedAt) so the count drops when an edge goes dark.
      vehiclesActive: vehicles.filter(
        (v) => v.last_event_timestamp && Date.now() / 1000 - v.last_event_timestamp < 120
      ).length,
      criticalAlerts: activeAlerts.filter((a) => a.severity === 'CRITICAL').length,
      unacknowledged: activeAlerts.length,
      avgResponseTimeSeconds,
    },
    selectedAlertId,
    alertDetail,
    detailLoading,
    connectionStatus,
    lastUpdatedAt,
    selectAlert,
    acknowledge,
    sendAdvisory: advise,
  };
}
