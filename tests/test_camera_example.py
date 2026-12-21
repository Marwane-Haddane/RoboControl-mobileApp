import importlib.util
import json
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path

spec = importlib.util.spec_from_file_location("pi_camera_example", Path(__file__).parent.parent / "examples/PiCamera/server.py")
camera = importlib.util.module_from_spec(spec)
spec.loader.exec_module(camera)


class PiCameraProtocolTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.jpeg = b"\xff\xd8fixture\xff\xd9"
        camera.frames.write(cls.jpeg)
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), camera.Handler)
        cls.worker = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.worker.join()

    def get(self, path):
        link = HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        link.request("GET", path)
        return link, link.getresponse()

    def test_status_is_separate_json_and_omits_unmeasured_battery(self):
        link, response = self.get("/status")
        self.assertEqual(response.status, 200)
        data = json.loads(response.read())
        self.assertIn("uptime_s", data)
        self.assertNotIn("battery_v", data)
        link.close()

    def test_snapshot_and_mjpeg_serve_the_camera_frame(self):
        link, response = self.get("/snapshot.jpg")
        self.assertEqual(response.getheader("Content-Type"), "image/jpeg")
        self.assertEqual(response.read(), self.jpeg)
        link.close()
        link, response = self.get("/stream")
        self.assertTrue(response.getheader("Content-Type").startswith("multipart/x-mixed-replace"))
        self.assertEqual(response.readline(), b"--frame\r\n")
        self.assertEqual(response.readline(), b"Content-Type: image/jpeg\r\n")
        self.assertEqual(response.readline(), b"Content-Length: " + str(len(self.jpeg)).encode() + b"\r\n")
        self.assertEqual(response.readline(), b"\r\n")
        self.assertEqual(response.read(len(self.jpeg)), self.jpeg)
        link.close()

    def test_unknown_endpoint_has_documented_error(self):
        link, response = self.get("/unknown")
        self.assertEqual(response.status, 404)
        self.assertEqual(json.loads(response.read()), {"ok": False, "error": "endpoint"})
        link.close()
