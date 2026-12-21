export type TemplateId = "arduino-spp" | "esp32-wifi" | "esp32-cam" | "pi-camera" | "network-camera";
export type KeyBinding = { label: string; command: string; release: string; toggle: boolean };
export type ControllerProfile = {
  id: string; name: string; template: TemplateId; columns: 3 | 4; keys: KeyBinding[];
  baseUrl: string; streamUrl: string; statusUrl: string; format: "mjpeg" | "snapshot";
};
export const controllerStorageKey = "robocontol-controllers-v1";
export const controllerTemplates: Record<TemplateId, { title: string; transport: string; board: string; setup: string; commands: string; limits: string; example: string }> = {
  "arduino-spp": {
    title: "Arduino keypad", transport: "Bluetooth Classic SPP · text + LF", board: "Uno R3 + HC-05 serial module",
    setup: "Module TX → D10, module RX ← D11 through suitable level shifting; common ground. Check your breakout’s supply voltage. UART: 9600 baud. Pair in Android settings, then choose the paired device.",
    commands: "KEY 1 DOWN / KEY 1 UP → OK KEY. LED ON / LED OFF → OK LED. STATUS → LED ON or LED OFF. Unknown input → ERR COMMAND.",
    limits: "Built-in LED demonstration; no motor driver or RGB support. HC-05 uses Classic SPP, not BLE. A bare module and a breakout may have different power requirements.", example: "examples/ArduinoKeypad/ArduinoKeypad.ino",
  },
  "esp32-wifi": {
    title: "ESP32 control lab", transport: "Local Wi-Fi · HTTP JSON", board: "ESP32 DevKit (original ESP32), basic common-cathode RGB LED",
    setup: "Use a resistor per RGB channel: R → GPIO25, G → GPIO26, B → GPIO27; common cathode → GND. Onboard/test LED: GPIO2. Enter the board’s private IPv4 HTTP address after joining the same reachable network.",
    commands: 'GET /status → {"api":"robocontrol.v1","capabilities":["keypad","rgb","led"]}. Rover capability is added only when enabled in the sketch. POST /command: {"command":"rgb","r":65,"g":103,"b":200,"brightness":75}. Reply: {"ok":true}; error: {"ok":false,"error":"command"}.',
    limits: "Basic PWM RGB LED only; WS2812/NeoPixel strips need different code and power wiring. Optional rover uses an H bridge, never motors on GPIO. BLE is not implemented. ESP32-S2/C3/S3 do not provide Bluetooth Classic SPP; this example uses Wi-Fi.", example: "examples/ESP32Control/ESP32Control.ino",
  },
  "esp32-cam": {
    title: "ESP32-CAM viewer", transport: "Local Wi-Fi · HTTP MJPEG / JPEG", board: "AI Thinker ESP32-CAM with OV2640 and PSRAM",
    setup: "Flash the included sketch using a suitable 3.3 V UART adapter; follow the board’s programming procedure. Supply stable 5 V to the board’s 5 V input. Stream :81/stream; snapshot /capture; optional status /status on port 80.",
    commands: 'Video is separate from telemetry. GET /status → {"uptime_s":123,"rssi_dbm":-52,"free_heap":100000}. No control commands.',
    limits: "Phone needs a network path to the camera. Video never uses Bluetooth. No measured battery, motor, or temperature telemetry. Requires the AI Thinker pin map and PSRAM.", example: "examples/ESP32Camera/ESP32Camera.ino",
  },
  "pi-camera": {
    title: "Raspberry Pi camera", transport: "Local Wi-Fi · HTTP MJPEG / JPEG", board: "Raspberry Pi + Camera Module v2/v3 with Picamera2",
    setup: "Install the OS Picamera2 package, enable and test the camera, then run the included Python server. Stream :8080/stream; snapshot :8080/snapshot.jpg; optional status :8080/status.",
    commands: 'GET /status → {"uptime_s":123,"temperature_c":42.5}. Fields depend on the board. No remote shell or motor commands.',
    limits: "Local trusted network only. No cloud account. No RTSP or Bluetooth video. Picamera2 needs a supported Raspberry Pi OS camera stack. The server enables continuous autofocus only when the camera exposes it (v3); v2 has no autofocus control.", example: "examples/PiCamera/server.py",
  },
  "network-camera": {
    title: "Camera by URL", transport: "Local Wi-Fi · HTTP MJPEG / JPEG", board: "Camera module with its own compatible HTTP video server",
    setup: "For Arduino builds with a separate Wi-Fi camera module, enter the video URL that the camera module actually serves. Select MJPEG or JPEG snapshots. An optional JSON status URL may come from a different board.",
    commands: "Video: HTTP 200 with multipart/x-mixed-replace JPEG frames, or image/jpeg snapshots. Status: a separate application/json response with optional uptime_s, rssi_dbm, temperature_c, battery_v and free_heap numbers.",
    limits: "SPI/UART cameras do not automatically provide a video server. HC-05/HC-06 carry serial commands. ACEBOTT QD003 is a K210 recognition module: a compatible stock video endpoint is not verified. It needs a frame-export/network bridge before this viewer can show images. RTSP, BLE video and proprietary streams are unsupported.", example: "examples/README.md",
  },
};
export function defaultKeys(columns: 3 | 4, wifi: boolean): KeyBinding[] {
  const labels = columns === 3 ? "123456789*0#" : "123A456B789C*0#D";
  return [...labels].map((label) => ({ label, toggle: false,
    command: wifi ? JSON.stringify({ command: "key", key: label, pressed: true }) : `KEY ${label} DOWN`,
    release: wifi ? JSON.stringify({ command: "key", key: label, pressed: false }) : `KEY ${label} UP`,
  }));
}
export function createController(template: TemplateId): ControllerProfile {
  return { id: crypto.randomUUID(), name: controllerTemplates[template].title, template, columns: 3,
    keys: defaultKeys(3, template === "esp32-wifi"), baseUrl: "", streamUrl: "", statusUrl: "", format: "mjpeg" };
}
/** Literal RFC1918 addresses only: no DNS rebinding, credentials, fragments, redirects or internet hosts. */
export function localHttpUrl(value: string): string {
  const match = /^http:\/\/(\d{1,3}(?:\.\d{1,3}){3})(?::([0-9]{1,5}))?(\/[^\s#\\]*)?$/.exec(value);
  if (!match) throw new Error("Use http:// with a private IPv4 address, optional port, and path. No credentials or fragments.");
  const ip = match[1].split(".").map(Number);
  if (ip.some((x, i) => x > 255 || String(x) !== match[1].split(".")[i]) ||
      !(ip[0] === 10 || (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31) || (ip[0] === 192 && ip[1] === 168)) ||
      (match[2] && (+match[2] < 1 || +match[2] > 65535))) throw new Error("Use a private IPv4 network address and a valid port.");
  return new URL(value).href;
}
export function deviceEndpoint(base: string, path: "status" | "command") {
  const url = new URL(localHttpUrl(base));
  if (url.pathname !== "/" || url.search) throw new Error("Control address must be a base address, for example http://192.168.1.50");
  return new URL(path, url).href;
}
function validProfile(raw: unknown): raw is ControllerProfile {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as ControllerProfile;
  return typeof p.id === "string" && p.id.length < 100 && typeof p.name === "string" && p.name.length <= 48 &&
    Object.hasOwn(controllerTemplates, p.template) && (p.columns === 3 || p.columns === 4) &&
    Array.isArray(p.keys) && p.keys.length === p.columns * 4 && p.keys.every((k) => k &&
      typeof k.label === "string" && k.label.length <= 18 && typeof k.command === "string" && k.command.length <= 256 &&
      typeof k.release === "string" && k.release.length <= 256 && typeof k.toggle === "boolean") &&
    [p.baseUrl, p.streamUrl, p.statusUrl].every((s) => typeof s === "string" && s.length <= 1024) &&
    (p.format === "mjpeg" || p.format === "snapshot");
}
export function loadControllers(storage: Pick<Storage, "getItem">): ControllerProfile[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(controllerStorageKey) ?? "[]");
    return Array.isArray(data) ? data.filter(validProfile).filter((p, i, all) => all.findIndex((v) => v.id === p.id) === i).slice(0, 50) : [];
  } catch { return []; }
}
export function exportController(profile: ControllerProfile) {
  return JSON.stringify({ app: "RoboContol", version: 1, controller: { ...profile, baseUrl: "", streamUrl: "", statusUrl: "" } }, null, 2);
}
export function importController(text: string): ControllerProfile {
  const data = JSON.parse(text);
  if (data.app !== "RoboContol" || data.version !== 1 || !validProfile(data.controller)) throw new Error("Invalid controller profile.");
  return { ...data.controller, id: crypto.randomUUID(), baseUrl: "", streamUrl: "", statusUrl: "" };
}
export function wifiMessage(text: string): Record<string, unknown> {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("Wi-Fi key commands must be JSON objects."); }
  if (!data || Array.isArray(data) || typeof data !== "object" || typeof (data as Record<string, unknown>).command !== "string")
    throw new Error("Wi-Fi commands need a command field.");
  return data as Record<string, unknown>;
}
export const rgbPresets = [
  { name: "Cobalt", r: 65, g: 103, b: 200 }, { name: "Red", r: 255, g: 0, b: 0 },
  { name: "Green", r: 0, g: 255, b: 0 }, { name: "Blue", r: 0, g: 0, b: 255 },
  { name: "White", r: 255, g: 255, b: 255 }, { name: "Off", r: 0, g: 0, b: 0 },
];
export function rgbMessage(hex: string, brightness: number) {
  if (!/^#[0-9a-f]{6}$/i.test(hex) || !Number.isFinite(brightness)) throw new Error("Invalid RGB value.");
  return { command: "rgb", r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), brightness: Math.round(Math.max(0, Math.min(100, brightness))) };
}
export function telemetryFields(data?: Record<string, unknown>) {
  return ([ ["uptime_s", "Uptime", "s"], ["rssi_dbm", "Wi-Fi signal", "dBm"], ["temperature_c", "Temperature", "°C"], ["battery_v", "Battery", "V"], ["free_heap", "Free memory", "B"] ] as const)
    .map(([key, label, unit]) => ({ label, value: typeof data?.[key] === "number" && Number.isFinite(data[key]) ? `${data[key]} ${unit}` : "Unavailable" }));
}
export type ControllerResult = { ok: boolean; error?: string; data?: Record<string, unknown>; frame?: string; session?: number };
declare global { interface Window { __controllerResult?: (id: number, result: ControllerResult) => void } }
let requestId = 10000;
const pending = new Map<number, (r: ControllerResult) => void>();
export function controllerRequest(action: string, args: Record<string, unknown> = {}): Promise<ControllerResult> {
  window.__controllerResult = (id, result) => pending.get(id)?.(result);
  return new Promise((resolve) => {
    const id = ++requestId;
    const timer = setTimeout(() => finish({ ok: false, error: "Device timed out. Check Wi-Fi and reconnect." }), 12000);
    const finish = (result: ControllerResult) => { clearTimeout(timer); pending.delete(id); resolve(result); };
    pending.set(id, finish);
    if (!window.HexapodNative) { finish({ ok: false, error: "Local Wi-Fi and video require the Android app. Preview sends no network requests." }); return; }
    try { window.HexapodNative.request(JSON.stringify({ ...args, id, action })); }
    catch { finish({ ok: false, error: "Android connection unavailable." }); }
  });
}
