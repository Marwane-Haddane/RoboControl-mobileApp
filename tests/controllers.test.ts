import test from "node:test";
import assert from "node:assert/strict";
import { createController, defaultKeys, deviceEndpoint, localHttpUrl, controllerStorageKey, loadControllers, importController, exportController, wifiMessage, rgbMessage, telemetryFields } from "../src/controllers";

test("local network addresses reject internet, credentials, DNS, alternate IPv4 encodings and malformed ports", () => {
  for (const url of ["http://127.0.0.1", "http://8.8.8.8", "http://169.254.1.1", "http://camera.local", "https://192.168.1.1", "http://user:pass@192.168.1.1", "http://192.168.01.1", "http://192.168.1.1:0", "http://192.168.1.1:65536", "http://192.168.1.1/#secret", "http://192.168.1.1/\r\nHost:evil", "http://[::1]", "http://172.32.0.1"])
    assert.throws(() => localHttpUrl(url), url);
  for (const url of ["http://10.0.0.1", "http://172.16.0.1:8080/stream", "http://192.168.1.50/capture?size=small"])
    assert.equal(localHttpUrl(url), new URL(url).href);
  assert.equal(deviceEndpoint("http://192.168.1.2:8080", "command"), "http://192.168.1.2:8080/command");
  assert.throws(() => deviceEndpoint("http://192.168.1.2/stream", "command"));
});
test("keypad layouts match serial and Wi-Fi firmware, including releases", () => {
  assert.equal(defaultKeys(3, false).length, 12);
  assert.equal(defaultKeys(4, true).length, 16);
  assert.deepEqual(defaultKeys(3, false)[0], { label: "1", command: "KEY 1 DOWN", release: "KEY 1 UP", toggle: false });
  assert.deepEqual(wifiMessage(defaultKeys(4, true)[3].release), { command: "key", key: "A", pressed: false });
  assert.throws(() => wifiMessage("LED ON"));
  assert.throws(() => wifiMessage("[]"));
  assert.throws(() => wifiMessage('{"r":255}'));
});
test("controller profiles persist locally and exports omit network endpoints", () => {
  const p = createController("esp32-cam");
  p.streamUrl = "http://192.168.1.10/stream?token=secret";
  p.statusUrl = "http://192.168.1.10/status";
  const storage = { getItem: (key: string) => key === controllerStorageKey ? JSON.stringify([p, p, null, { ...p, columns: 9 }]) : null };
  assert.deepEqual(loadControllers(storage), [p]);
  const shared = exportController(p);
  assert.ok(!shared.includes("secret"));
  const copy = importController(shared);
  assert.notEqual(copy.id, p.id);
  assert.equal(copy.streamUrl, "");
  assert.deepEqual(copy.keys, p.keys);
  assert.throws(() => importController(shared.replace('"mjpeg"', '"rtsp"')));
  assert.throws(() => importController(shared.replace('"toggle": false', '"toggle": "false"')));
});
test("RGB uses named channels and bounded brightness; missing status never becomes sample data", () => {
  assert.deepEqual(rgbMessage("#4167c8", 75), { command: "rgb", r: 65, g: 103, b: 200, brightness: 75 });
  assert.equal(rgbMessage("#000000", -2).brightness, 0);
  assert.throws(() => rgbMessage("red", 50));
  assert.throws(() => rgbMessage("#ffffff", NaN));
  assert.ok(telemetryFields().every((field) => field.value === "Unavailable"));
  const fields = telemetryFields({ uptime_s: 0, battery_v: "12V", temperature_c: Infinity });
  assert.equal(fields[0].value, "0 s");
  assert.equal(fields[2].value, "Unavailable");
  assert.equal(fields[3].value, "Unavailable");
});
