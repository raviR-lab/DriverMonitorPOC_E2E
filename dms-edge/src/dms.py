"""
Edge AI Driver Monitoring System - Renesas R-Car optimized (Zero-Copy Pipeline).
"""
from __future__ import annotations
import cv2
import numpy as np
import os
import time
import threading
from collections import deque
from typing import Optional, Callable, List
from dataclasses import asdict

import mediapipe as mp
from ultralytics import YOLO

from src.config import *
from src.events import DMSEvent, EventType, Severity, Audience
from src.alert_templates import make_event, make_admin_event, speak


class EventSink:
    def emit(self, event: DMSEvent) -> None: ...
    def close(self) -> None: ...


class TripStats:
    def __init__(self) -> None:
        self.session_start = time.time()
        self.last_break = self.session_start
        self.counts = {et.value: 0 for et in EventType}
        self.history: List[dict] = []
        self.lock = threading.Lock()

    def bump(self, event_type: EventType) -> None:
        with self.lock:
            self.counts[event_type.value] += 1
            if len(self.history) > 500:
                self.history.pop(0)

    def record(self, event: DMSEvent) -> None:
        with self.lock:
            entry = event.to_json()
            entry.pop("trip_stats", None)
            self.history.append(entry)

    def snapshot(self) -> dict:
        with self.lock:
            elapsed = time.time() - self.session_start
            driving_secs = time.time() - self.last_break
            return {
                "session_minutes": round(elapsed / 60, 1),
                "driving_minutes_since_break": round(driving_secs / 60, 1),
                "counts": dict(self.counts),
                "recent_events": list(self.history[-20:]),
            }


class _Window:
    __slots__ = ("start", "active")

    def __init__(self) -> None:
        self.start: Optional[float] = None
        self.active: bool = False

    def begin(self) -> None:
        if not self.active:
            self.start = time.time()
            self.active = True

    def end(self) -> None:
        self.active = False
        self.start = None

    def duration(self) -> float:
        if not self.active or self.start is None:
            return 0.0
        return time.time() - self.start

    def reached(self, secs: float) -> bool:
        return self.active and self.duration() >= secs


class LLMWorker:
    def __init__(self) -> None:
        self.llm = None


class DriverMonitoringSystem:
    def __init__(self, sink: Optional[EventSink] = None) -> None:
        self.sink = sink
        self.trip = TripStats()
        self.llm_worker = LLMWorker()

        self.mp_face_mesh = mp.solutions.face_mesh
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            max_num_faces=1,
            refine_landmarks=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )

        self.yolo = None
        try:
            if os.path.exists(YOLO_MODEL_PATH):
                self.yolo = YOLO(YOLO_MODEL_PATH)
        except Exception:
            self.yolo = None  # phone detection disabled if weights unavailable
        self.yolo_frame_counter = 0
        self.last_yolo_detections: List[dict] = []
        self.last_phone_seen: float = 0.0
        self.last_face_seen: float = 0.0
        # Episode-edge triggering: one event per sustained episode (eyes-closed, yawn,
        # gaze-away, no-face), reset when the condition clears — otherwise a single
        # 30s micro-sleep emits an event every cooldown tick and counts read absurdly.
        self.episode_fired = {
            EventType.DROWSINESS: False,
            EventType.YAWN: False,
            EventType.DISTRACTION: False,
            EventType.NO_FACE: False,
        }
        
        self.ear_window = _Window()
        self.mar_window = _Window()
        self.gaze_window = _Window()
        self.no_face_window = _Window()

        self.last_alert_time: dict = {}
        self.last_continuous_alert = 0.0
        self.last_admin_alert: dict = {}
        self.pose_buffer = deque(maxlen=5)

        self.cached_face_data = None

    @staticmethod
    def _ear(landmarks: np.ndarray) -> float:
        def ratio(eye):
            v1 = np.linalg.norm(eye[1] - eye[5])
            v2 = np.linalg.norm(eye[2] - eye[4])
            h = np.linalg.norm(eye[0] - eye[3]) + 1e-6
            return (v1 + v2) / (2.0 * h)

        left = np.array([landmarks[i] for i in [362, 385, 387, 263, 373, 380]])
        right = np.array([landmarks[i] for i in [33, 160, 158, 133, 153, 144]])
        return (ratio(left) + ratio(right)) / 2.0

    @staticmethod
    def _mar(landmarks: np.ndarray) -> float:
        v1 = np.linalg.norm(landmarks[81] - landmarks[178])
        v2 = np.linalg.norm(landmarks[13] - landmarks[14])
        v3 = np.linalg.norm(landmarks[311] - landmarks[402])
        h = np.linalg.norm(landmarks[61] - landmarks[291]) * 2.0 + 1e-6
        return (v1 + v2 + v3) / h

    @staticmethod
    def _head_pose(landmarks: np.ndarray, w: int, h: int):
        model_points = np.array([
            (0.0, 0.0, 0.0), (0.0, -330.0, -65.0),
            (-225.0, 170.0, -135.0), (225.0, 170.0, -135.0),
            (-150.0, -150.0, -125.0), (150.0, -150.0, -125.0),
        ], dtype="double")

        image_points = np.array([
            landmarks[1], landmarks[152], landmarks[33],
            landmarks[263], landmarks[61], landmarks[291],
        ], dtype="double")

        camera_matrix = np.array([[w, 0, w / 2], [0, w, h / 2], [0, 0, 1]], dtype="double")
        dist = np.zeros((4, 1))

        ok, rvec, _ = cv2.solvePnP(model_points, image_points, camera_matrix, dist, flags=cv2.SOLVEPNP_ITERATIVE)
        if not ok: return None, None

        rmat, _ = cv2.Rodrigues(rvec)
        _, _, _, _, _, _, euler = cv2.decomposeProjectionMatrix(np.hstack((rmat, np.zeros((3, 1)))), camera_matrix)
        pitch = float(euler[0][0]) if hasattr(euler[0], "__len__") else float(euler[0])
        yaw = float(euler[1][0]) if hasattr(euler[1], "__len__") else float(euler[1])

        # solvePnP euler angles wrap around ±180° — a forward-facing head reads
        # ~±170° pitch. Wrap into [-90, 90] so thresholds compare real pose.
        pitch = pitch - 180.0 if pitch > 90.0 else (pitch + 180.0 if pitch < -90.0 else pitch)
        yaw = yaw - 180.0 if yaw > 90.0 else (yaw + 180.0 if yaw < -90.0 else yaw)
        return yaw, pitch

    @staticmethod
    def _draw_landmarks(out: np.ndarray, landmarks: np.ndarray, ear_alert: bool, mar_alert: bool) -> None:
        left_eye = np.array([landmarks[i] for i in [362, 385, 387, 263, 373, 380]], dtype=np.int32)
        right_eye = np.array([landmarks[i] for i in [33, 160, 158, 133, 153, 144]], dtype=np.int32)
        outer_lip = np.array([landmarks[i] for i in
                              [61, 146, 91, 181, 84, 17, 314, 405, 321, 375,
                               291, 409, 270, 269, 267, 0, 37, 39, 40, 185]], dtype=np.int32)
        eye_color = (0, 0, 255) if ear_alert else (0, 200, 0)
        lip_color = (0, 0, 255) if mar_alert else (0, 200, 0)
        for pt in np.vstack([left_eye, right_eye]):
            cv2.circle(out, (int(pt[0]), int(pt[1])), 2, eye_color, -1, cv2.LINE_AA)
        for pt in outer_lip:
            cv2.circle(out, (int(pt[0]), int(pt[1])), 2, lip_color, -1, cv2.LINE_AA)

    def _cooldown_ok(self, key: str, secs: float) -> bool:
        now = time.time()
        last = self.last_alert_time.get(key, 0.0)
        if now - last < secs: return False
        self.last_alert_time[key] = now
        return True

    def _emit(self, event: DMSEvent, admin_mirror: bool = False) -> None:
        self.trip.bump(event.event_type)
        self.trip.record(event)
        if self.sink: self.sink.emit(event)
        if admin_mirror:
            adm = make_admin_event(event.event_type, metrics=event.metrics, trip_stats=event.trip_stats)
            adm.timestamp = event.timestamp
            if self.sink: self.sink.emit(adm)
            self.last_admin_alert[event.event_type.value] = time.time()

    def process_frame(self, frame: np.ndarray, frame_index: int = 0, frame_dt: Optional[float] = None) -> np.ndarray:
        # Single resize to 640x480; INTER_LINEAR keeps landmark quality up vs NEAREST (negligible cost).
        out = cv2.resize(frame, (640, 480), interpolation=cv2.INTER_LINEAR)
        h, w = out.shape[:2]

        # 2) MediaPipe Face Analysis (every 2nd frame — better tracking through motion)
        run_mp = (frame_index % 2 == 0)

        if run_mp:
            rgb = cv2.cvtColor(out, cv2.COLOR_BGR2RGB)
            res = self.face_mesh.process(rgb)

            if not res.multi_face_landmarks:
                # Grace period: reuse the last known face briefly before declaring NO_FACE,
                # so a single blurry/motion frame doesn't flicker the HUD or start the window.
                if self.cached_face_data is None or (time.time() - self.last_face_seen) > FACE_GRACE_SECS:
                    self.cached_face_data = None
            else:
                self.last_face_seen = time.time()
                face = res.multi_face_landmarks[0]
                landmarks = np.array([(int(lm.x * w), int(lm.y * h)) for lm in face.landmark])

                ear = self._ear(landmarks)
                mar = self._mar(landmarks)

                y_calc, p_calc = self._head_pose(landmarks, w, h)
                if y_calc is not None:
                    self.pose_buffer.append((y_calc, p_calc))

                sy_avg = np.mean([p[0] for p in self.pose_buffer]) if self.pose_buffer else 0.0
                sp_avg = np.mean([p[1] for p in self.pose_buffer]) if self.pose_buffer else 0.0

                self.cached_face_data = {"ear": ear, "mar": mar, "yaw": sy_avg, "pitch": sp_avg, "landmarks": landmarks}

        # 3) YOLO phone detection (every YOLO_FRAME_SKIP frames at YOLO_INPUT_SIZE)
        if self.yolo is not None:
            self.yolo_frame_counter += 1
            if self.yolo_frame_counter % YOLO_FRAME_SKIP == 0:
                small = cv2.resize(out, (YOLO_INPUT_SIZE, YOLO_INPUT_SIZE), interpolation=cv2.INTER_LINEAR)
                results = self.yolo.predict(
                    small, conf=YOLO_CONFIDENCE, classes=list(YOLO_TARGET_CLASSES.keys()),
                    imgsz=YOLO_INPUT_SIZE, verbose=False,
                )
                sx, sy = w / YOLO_INPUT_SIZE, h / YOLO_INPUT_SIZE
                self.last_yolo_detections = []
                for r in results:
                    for box in getattr(r, "boxes", []):
                        cls, conf = int(box.cls[0]), float(box.conf[0])
                        if cls in YOLO_TARGET_CLASSES and conf >= YOLO_CONFIDENCE:
                            bx1, by1, bx2, by2 = box.xyxy[0].tolist()
                            self.last_yolo_detections.append({
                                "box": (int(bx1 * sx), int(by1 * sy), int(bx2 * sx), int(by2 * sy)),
                                "conf": conf,
                            })
                if self.last_yolo_detections:
                    self.last_phone_seen = time.time()
                    if self._cooldown_ok(EventType.PHONE_USAGE.value, CRITICAL_ALERT_COOLDOWN_SECS):
                        conf = max(d["conf"] for d in self.last_yolo_detections)
                        ev = make_event(EventType.PHONE_USAGE, metrics={"confidence": round(conf, 3)},
                                        trip_stats=self.trip.snapshot(), frame_index=frame_index)
                        self._emit(ev, admin_mirror=True)

        # Apply logic using cached data
        if self.cached_face_data is None:
            ear = mar = yaw = pitch = 0.0
            self.no_face_window.begin()
            self.ear_window.end()
            self.mar_window.end()
            self.gaze_window.end()

            if self.no_face_window.reached(NO_FACE_CONSEC_SECS) and not self.episode_fired[EventType.NO_FACE]:
                self.episode_fired[EventType.NO_FACE] = True
                ev = make_event(EventType.NO_FACE, metrics={"seconds": round(self.no_face_window.duration(), 2)}, trip_stats=self.trip.snapshot(), frame_index=frame_index)
                self._emit(ev, admin_mirror=True)
        else:
            self.no_face_window.end()
            self.episode_fired[EventType.NO_FACE] = False
            ear, mar = self.cached_face_data["ear"], self.cached_face_data["mar"]
            yaw, pitch = self.cached_face_data["yaw"], self.cached_face_data["pitch"]

            if ear < EAR_THRESHOLD:
                self.ear_window.begin()
            else:
                self.ear_window.end()
                self.episode_fired[EventType.DROWSINESS] = False

            if self.ear_window.reached(EAR_CONSEC_SECS) and not self.episode_fired[EventType.DROWSINESS]:
                self.episode_fired[EventType.DROWSINESS] = True
                ev = make_event(EventType.DROWSINESS, metrics={"ear": round(ear, 3), "seconds": round(self.ear_window.duration(), 2)}, trip_stats=self.trip.snapshot(), frame_index=frame_index)
                self._emit(ev, admin_mirror=True)

            if mar > MAR_THRESHOLD:
                self.mar_window.begin()
            else:
                self.mar_window.end()
                self.episode_fired[EventType.YAWN] = False

            if self.mar_window.reached(MAR_CONSEC_SECS) and not self.episode_fired[EventType.YAWN]:
                self.episode_fired[EventType.YAWN] = True
                ev = make_event(EventType.YAWN, metrics={"mar": round(mar, 3), "seconds": round(self.mar_window.duration(), 2)}, trip_stats=self.trip.snapshot(), frame_index=frame_index)
                self._emit(ev)

            if abs(yaw) > HEAD_YAW_THRESHOLD or abs(pitch) > HEAD_PITCH_THRESHOLD:
                self.gaze_window.begin()
            else:
                self.gaze_window.end()
                self.episode_fired[EventType.DISTRACTION] = False

            if self.gaze_window.reached(GAZE_AWAY_CONSEC_SECS) and not self.episode_fired[EventType.DISTRACTION]:
                self.episode_fired[EventType.DISTRACTION] = True
                ev = make_event(EventType.DISTRACTION, metrics={"yaw": round(yaw, 1), "pitch": round(pitch, 1), "seconds": round(self.gaze_window.duration(), 2)}, trip_stats=self.trip.snapshot(), frame_index=frame_index)
                self._emit(ev, admin_mirror=True)

        # Continuous driving — time-based, fires every ALERT_COOLDOWN_SECS past threshold
        driving_secs = time.time() - self.trip.last_break
        if (driving_secs / 60.0) >= CONTINUOUS_DRIVE_ALERT_MINS and self._cooldown_ok(
            EventType.CONTINUOUS_DRIVE.value, ALERT_COOLDOWN_SECS
        ):
            ev = make_event(
                EventType.CONTINUOUS_DRIVE,
                metrics={"minutes_since_break": round(driving_secs / 60.0, 2), "seconds_since_break": round(driving_secs, 1)},
                trip_stats=self.trip.snapshot(),
                frame_index=frame_index,
            )
            self._emit(ev, admin_mirror=True)

        # Specific warning banners — exact condition, severity-colored
        # (CRITICAL → red, MEDIUM/LOW → yellow), only while the condition holds
        active_warnings = []
        if self.no_face_window.active:
            active_warnings.append(("NO FACE DETECTED", Severity.CRITICAL))
        if self.ear_window.active:
            active_warnings.append(("DROWSINESS - EYES CLOSED", Severity.CRITICAL))
        if self.mar_window.active:
            active_warnings.append(("YAWNING", Severity.LOW))
        if self.gaze_window.active:
            active_warnings.append(("DISTRACTION - LOOKING AWAY", Severity.MEDIUM))
        if (time.time() - self.last_phone_seen) < 2.0:
            active_warnings.append(("PHONE USAGE - HANDHELD DEVICE", Severity.HIGH))

        if active_warnings:
            has_critical = any(sev == Severity.CRITICAL for _, sev in active_warnings)
            cv2.rectangle(out, (0, 0), (w - 1, h - 1),
                          (0, 0, 255) if has_critical else (0, 255, 255), 10)
            for i, (label, sev) in enumerate(active_warnings):
                color = (0, 0, 255) if sev == Severity.CRITICAL else (0, 255, 255)
                cv2.putText(out, f"WARNING: {label}", (20, 40 + i * 32),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)

        # Draw landmark markings (eyes + lips) using cached landmarks
        if self.cached_face_data is not None:
            self._draw_landmarks(out, self.cached_face_data["landmarks"],
                                 self.ear_window.active, self.mar_window.active)

        # Draw phone detections (orange)
        for d in self.last_yolo_detections:
            bx1, by1, bx2, by2 = d["box"]
            cv2.rectangle(out, (bx1, by1), (bx2, by2), (0, 128, 255), 2)
            cv2.putText(out, f"PHONE {d['conf']:.2f}", (bx1, max(12, by1 - 6)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 128, 255), 2)

        # Draw fast HUD — all values in yellow on a dark plate for readability
        face_ok = self.cached_face_data is not None
        YELLOW = (0, 255, 255)

        cv2.rectangle(out, (6, 118), (300, 180), (0, 0, 0), -1)
        cv2.putText(out, f"EAR: {ear:.2f}", (12, 140), cv2.FONT_HERSHEY_SIMPLEX, 0.7, YELLOW, 2)
        cv2.putText(out, f"MAR: {mar:.2f}", (160, 140), cv2.FONT_HERSHEY_SIMPLEX, 0.7, YELLOW, 2)
        cv2.putText(out, f"Yaw: {yaw:+.1f}", (12, 170), cv2.FONT_HERSHEY_SIMPLEX, 0.7, YELLOW, 2)
        cv2.putText(out, f"Pitch: {pitch:+.1f}", (160, 170), cv2.FONT_HERSHEY_SIMPLEX, 0.7, YELLOW, 2)
        cv2.putText(out, f"Frame: {frame_index}", (10, h - 14), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (180, 180, 180), 1)

        # Thresholds panel — boxed, bottom-right corner
        panel_w, panel_h = 90, 114
        px, py = w - panel_w - 10, h - panel_h - 10
        cv2.rectangle(out, (px, py), (px + panel_w, py + panel_h), (0, 0, 0), -1)
        cv2.rectangle(out, (px, py), (px + panel_w, py + panel_h), (0, 255, 255), 1)
        cv2.putText(out, "WARN IF:", (px + 12, py + 22), cv2.FONT_HERSHEY_SIMPLEX, 0.5, YELLOW, 1)
        for i, row in enumerate([
            f"EAR < {EAR_THRESHOLD:.2f}",
            f"MAR > {MAR_THRESHOLD:.2f}",
            f"|YAW| > {HEAD_YAW_THRESHOLD:.0f}\u00b0",
            f"|PITCH| > {HEAD_PITCH_THRESHOLD:.0f}\u00b0",
        ]):
            cv2.putText(out, row, (px + 12, py + 42 + i * 18), cv2.FONT_HERSHEY_SIMPLEX, 0.42, YELLOW, 1)

        return out

    def ask(self, question: str) -> DMSEvent:
        return DMSEvent(event_type=EventType.DRIVER_ANSWER, severity=Severity.LOW, audience=Audience.TRIP, message="LLM Q&A disabled", trip_stats=self.trip.snapshot())