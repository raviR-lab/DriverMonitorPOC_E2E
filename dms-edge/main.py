"""
Edge AI DMS - entry point (Smooth Sequential Playback).
"""
import argparse
import cv2
import os
import sys
import time
import threading

from src.config import (
    DISPLAY_WIDTH, DISPLAY_HEIGHT, OUTPUT_DIR,
    LOG_DIR, YOLO_FRAME_SKIP, UI_HOST, UI_PORT,
    EDGE_VEHICLE_REGISTRATION, TELEMATICS_SOURCE, PROCESS_FPS_CAP,
)
from src.ui_server import sink, start_server, update_latest_frame
from src.vehicle_config import load_vehicle_config
from agents.telematics_agent import TelematicsAgent
from agents.telematics_simulator import TelematicsSimulator
from agents.behaviour_detection_agent import BehaviourDetectionAgent
from agents.violation_detection_agent import ViolationDetectionAgent
from agents.alarm_agent import AlarmAgent
from agents.cloud_hub_agent import CloudHubAgent, EVIDENCE_EVENT_TYPES
from storage.database import init_db


def parse_args():
    p = argparse.ArgumentParser(
        description="Edge AI Driver Monitoring System - AI COE demo.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("--video", type=str, help="Path to input video file")
    p.add_argument("--camera", type=int, help="Camera index.")
    p.add_argument("--save", action="store_true", help="Save annotated output video")
    p.add_argument("--no-ui", action="store_true", help="Disable SSE / Flask UI")
    p.add_argument("--no-display", action="store_true", help="Disable cv2.imshow")
    p.add_argument("--no-cloud", action="store_true", help="Disable Cloud Hub Agent push")
    p.add_argument("--vehicle-config", type=str, default=None, help="Path to vehicle config JSON")
    return p.parse_args()


def file_logger(events_log_path: str):
    import json
    os.makedirs(LOG_DIR, exist_ok=True)
    f = open(events_log_path, "a", buffering=1)
    lock = threading.Lock()

    class _Sink:
        def emit(self, event):
            with lock:
                f.write(json.dumps(event.to_json()) + "\n")
        def close(self):
            f.close()
    return _Sink()


def main():
    args = parse_args()

    if not args.video and args.camera is None:
        print("Provide --video <path>")
        sys.exit(1)

    vehicle_config = load_vehicle_config(args.vehicle_config)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    init_db()

    log_path = os.path.join(LOG_DIR, "events.jsonl")
    file_sink = file_logger(log_path)

    telematics_agent = TelematicsAgent()
    threading.Thread(target=telematics_agent.start_listener, daemon=True).start()

    if TELEMATICS_SOURCE == "simulator":
        truck_id = vehicle_config.vehicle_registration if vehicle_config else EDGE_VEHICLE_REGISTRATION
        route = vehicle_config.route if vehicle_config else None
        simulator = TelematicsSimulator(telematics_agent, truck_id, route=route)
        threading.Thread(target=simulator.run_forever, daemon=True).start()

    behaviour_agent = BehaviourDetectionAgent()
    violation_agent = ViolationDetectionAgent()
    alarm_agent = AlarmAgent()
    cloud_hub_agent = None if args.no_cloud else CloudHubAgent(telematics_agent, vehicle_config)

    def dispatch(event):
        file_sink.emit(event)
        sink.emit(event)

        violation = violation_agent.run(event)
        alarm = None
        if violation is not None:
            vehicle_state = telematics_agent.get_latest_state()
            alarm = alarm_agent.run(violation, speed_kmh=vehicle_state.speed_kmh)

        if cloud_hub_agent is not None:
            evidence_frame = (
                behaviour_agent.last_frame if event.event_type in EVIDENCE_EVENT_TYPES else None
            )
            cloud_hub_agent.run(event, evidence_frame=evidence_frame)
            if violation is not None:
                cloud_hub_agent.push_violation(violation, alarm)

    if not args.no_ui:
        threading.Thread(target=start_server, args=(behaviour_agent.dms,), daemon=True).start()

    cap = cv2.VideoCapture(args.video)
    if not cap.isOpened():
        print(f"Error: cannot open input {args.video}")
        sys.exit(1)

    fps_in = cap.get(cv2.CAP_PROP_FPS) or 30.0
    fps_target = min(fps_in, PROCESS_FPS_CAP) if fps_in > 0 else PROCESS_FPS_CAP
    target_dt = 1.0 / fps_target if fps_target > 0 else 0.0
    print(f"Input FPS: {fps_in:.1f} (processing paced to {fps_target:.1f} FPS)")

    out = None
    if args.save:
        base = os.path.basename(args.video)
        out_path = os.path.join(OUTPUT_DIR, f"dms_out_{base}")
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        out = cv2.VideoWriter(out_path, fourcc, fps_in, (640, 480))
        print(f"Recording -> {out_path}")

    print(f"Processing smooth feed... press 'q' to quit")
    
    frame_count = 0
    start = time.time()
    last_frame_t = start
    fps_now = 0.0

    try:
        while cap.isOpened():
            # Read every frame normally to prevent hanging/stuttering
            ok, frame = cap.read()
            if not ok:
                break
                
            frame_count += 1
            now = time.time()
            frame_dt = now - last_frame_t
            last_frame_t = now

            events = behaviour_agent.run(frame, frame_index=frame_count, frame_dt=frame_dt)
            for event in events:
                dispatch(event)
                
            processed = behaviour_agent.last_frame

            elapsed = now - start
            fps_now = frame_count / elapsed if elapsed > 0 else 0
            
            cv2.putText(processed, f"FPS: {fps_now:.1f}",
                        (processed.shape[1] - 160, 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)

            if not args.no_ui:
                update_latest_frame(processed)

            if out:
                out.write(processed)

            if not args.no_display:
                try:
                    cv2.imshow("Edge AI DMS", processed)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break
                except Exception:
                    pass

            # Pace processing to the target FPS — saves CPU and keeps the
            # time-based detection windows true to wall-clock time.
            if target_dt > 0:
                delay = target_dt - (time.time() - now)
                if delay > 0:
                    time.sleep(delay)
    finally:
        cap.release()
        if out:
            out.release()
        cv2.destroyAllWindows()
        file_sink.close()

    stats = behaviour_agent.dms.trip.snapshot()
    print(f"\nDone. Processed {frame_count} frames @ {fps_now:.1f} FPS")


if __name__ == "__main__":
    main()