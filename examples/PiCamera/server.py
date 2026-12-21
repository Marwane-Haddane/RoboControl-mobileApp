"""Local Picamera2 MJPEG + snapshots + separate telemetry; no cloud services."""
import io
import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

started = time.monotonic()


class Frames(io.BufferedIOBase):
    def __init__(self):
        self.condition = threading.Condition()
        self.frame = None
        self.updated = 0

    def write(self, data):
        with self.condition:
            self.frame = bytes(data)
            self.updated = time.monotonic()
            self.condition.notify_all()
        return len(data)

    def latest(self):
        with self.condition:
            if not self.condition.wait_for(lambda: self.frame is not None and time.monotonic() - self.updated < 5, timeout=5):
                raise TimeoutError("Camera unavailable")
            return self.frame


frames = Frames()


def status():
    data = {"uptime_s": round(time.monotonic() - started)}
    try:
        data["temperature_c"] = int(Path("/sys/class/thermal/thermal_zone0/temp").read_text()) / 1000
    except (OSError, ValueError):
        pass
    return data


class Handler(BaseHTTPRequestHandler):
    # Do not log stream URLs, which may later carry private configuration.
    def log_message(self, *_args):
        pass

    def send_bytes(self, mime, body, code=200):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            if self.path == "/status":
                self.send_bytes("application/json", json.dumps(status()).encode())
            elif self.path == "/snapshot.jpg":
                try:
                    image = frames.latest()
                except TimeoutError:
                    self.send_bytes("application/json", b'{"ok":false,"error":"camera"}', 503)
                    return
                self.send_bytes("image/jpeg", image)
            elif self.path == "/stream":
                self.send_response(200)
                self.send_header("Content-Type", "multipart/x-mixed-replace;boundary=frame")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                while True:
                    image = frames.latest()
                    self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: " +
                                     str(len(image)).encode() + b"\r\n\r\n" + image + b"\r\n")
                    time.sleep(0.1)
            else:
                self.send_bytes("application/json", b'{"ok":false,"error":"endpoint"}', 404)
        except (ConnectionError, TimeoutError):
            pass


def main():
    # Imported only on the Pi; protocol tests can use a generated JPEG without camera hardware.
    from picamera2 import Picamera2
    from picamera2.encoders import JpegEncoder
    from picamera2.outputs import FileOutput
    from libcamera import controls

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=int, default=0, help="Camera index reported by rpicam-hello --list-cameras")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    camera = Picamera2(args.camera)
    camera.configure(camera.create_video_configuration(main={"size": (640, 480)}))
    # Camera Module 3 has autofocus; Module 2 does not expose this control.
    if "AfMode" in camera.camera_controls:
        camera.set_controls({"AfMode": controls.AfModeEnum.Continuous})
    camera.start_recording(JpegEncoder(), FileOutput(frames))
    server = ThreadingHTTPServer(("0.0.0.0", args.port), Handler)
    try:
        print(f"RoboContol camera listening on port {args.port} (trusted LAN only)")
        server.serve_forever()
    finally:
        server.server_close()
        camera.stop_recording()
        camera.close()


if __name__ == "__main__":
    main()
