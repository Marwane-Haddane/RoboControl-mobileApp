# RoboContol controller examples

These are separate, adaptable starter projects. They do not replace the Freenove firmware or change calibration. No cloud account is needed. In the **Android app**, open **More controllers → Templates**, choose a template, and follow its setup notes. Profiles and keypad edits stay on the phone. Each sketch folder is an Arduino IDE project; do not combine the sketches.

| Example | Hardware | Transport | Implemented behavior |
| --- | --- | --- | --- |
| [Arduino keypad](ArduinoKeypad/ArduinoKeypad.ino) | Uno R3 + HC-05 | Bluetooth **Classic SPP**, UTF-8 text + LF | 12/16-key protocol; key 1 mirrors the built-in LED; LED commands and replies |
| [ESP32 control](ESP32Control/ESP32Control.ino) | Original ESP32 DevKit + basic RGB LED | Wi-Fi HTTP JSON | Keypad, PWM RGB, LED; optional H-bridge rover with timeout |
| [ESP32 camera](ESP32Camera/ESP32Camera.ino) | AI Thinker ESP32-CAM, OV2640, PSRAM | Wi-Fi HTTP MJPEG or JPEG; separate HTTP JSON | Actual captured camera frames; uptime, Wi-Fi RSSI and free heap |
| [Pi camera](PiCamera/server.py) | Raspberry Pi + Picamera2-compatible camera | Wi-Fi HTTP MJPEG or JPEG; separate HTTP JSON | Actual captured camera frames; uptime and available CPU temperature |

SPP is not BLE/GATT. The original ESP32 supports Classic Bluetooth; ESP32-S2/C3/S3 do not provide Classic SPP. The ESP32 examples here use **Wi-Fi only**. A camera attached to an Uno plus an HC-05 does not acquire an HTTP video server. For an **Arduino + Wi-Fi camera** build, the camera or companion processor must implement a supported video endpoint. Use **Camera by URL** only when that endpoint actually exists. Bluetooth control and Wi-Fi video are separate connections; no camera video is sent over Bluetooth.

## Arduino Uno R3 + HC-05 keypad

Upload `ArduinoKeypad/ArduinoKeypad.ino`, selecting **Arduino Uno**. `SoftwareSerial` ships with the AVR core. Connect:

- HC-05 TX → Uno D10 (software RX).
- Uno D11 (software TX) → suitable level shifter/divider → HC-05 RX. HC-05 UART is 3.3 V logic; never apply the Uno's 5 V TX directly unless your breakout explicitly provides conversion.
- Common ground. Power the module according to the exact breakout documentation; bare modules and breakout boards differ.
- Module data UART at **9600 baud**. Pair using Android Bluetooth settings before connecting in RoboContol.

The app template always appends **LF**, independently of older Bluetooth project's line-ending settings. A single command is at most 63 bytes in this sketch; reduce the app mapping to that limit. Commands are case-sensitive:

```text
KEY 1 DOWN\n  → OK KEY\r\n       (built-in LED on)
KEY 1 UP\n    → OK KEY\r\n       (built-in LED off)
KEY A DOWN\n  → OK KEY\r\n       (acknowledged, no output mapping)
LED ON\n      → OK LED\r\n
LED OFF\n     → OK LED\r\n
STATUS\n      → LED ON\r\n or LED OFF\r\n
invalid\n     → ERR COMMAND\r\n
oversize\n    → ERR LENGTH\r\n
```

Supported keys: `123A456B789C*0#D`. In **Edit keys**, select 3×4 or 4×4 and choose a key. Its label is independent of its command. A momentary key sends DOWN on press and UP on release/cancellation; keyboard and accessibility activation are supported too. A toggle sends the ON command on its first tap and its configured OFF command on its next tap. Example toggle: label `Lamp`, press `LED ON`, release `LED OFF`. When no release/OFF command is supplied, going inactive changes only the local UI. Leaving the panel attempts all configured releases, including active toggles. Terminal displays Bluetooth writes and board replies. A write is not a firmware acknowledgement.

This is an LED demonstration, with no motors, generic RGB, or camera protocol. When adapting it for motion, use momentary keys, explicit stop commands, and an independent firmware timeout: a disconnected phone cannot guarantee release delivery.

## ESP32 Wi-Fi control / RGB / optional rover

Use **esp32 by Espressif Systems 3.x** in Arduino IDE, board **ESP32 Dev Module**. The example uses bundled `WiFi`, `WebServer` and ESP-IDF `cJSON`; no cloud or third-party Arduino library is required. Set `WIFI_SSID`/`WIFI_PASSWORD` locally in the sketch, upload it, then read the assigned IPv4 address from Serial Monitor at 115200. Credentials are not printed. In the app's **ESP32 control lab → Profile & setup**, enter a base address such as `http://192.168.1.50`, then tap **Connect Wi-Fi profile**. Do not append `/status` to the base address.

For the basic **common-cathode RGB LED**, connect the common cathode to GND and each anode through its own resistor (for example 330 Ω, adjusted for LED specifications) to **R GPIO25, G GPIO26, B GPIO27**. Stay within GPIO current limits; high-power LEDs need external drivers. A test LED uses GPIO2 (onboard polarity varies by board).

**WS2812/NeoPixel is a different device**: it uses a data pin, a separately sized power supply, common ground, and often 3.3→5 V level translation. This sketch does not implement an addressable strip. Do not connect strip power to an ESP32 GPIO or claim that the PWM firmware drives it.

All HTTP requests use the board's port 80:

```http
GET /status
Content-Type (reply): application/json
{"api":"robocontrol.v1","capabilities":["keypad","rgb","led"],"uptime_s":123,"rssi_dbm":-52,"free_heap":100000}

POST /command
Content-Type: application/json
{"command":"rgb","r":65,"g":103,"b":200,"brightness":75}
```

Named `r`, `g`, `b` channels are integers **0–255**; brightness is an integer **0–100 percent**. Firmware writes each PWM channel as `channel × brightness / 100`. The app's presets include Cobalt, Red, Green, Blue, White and Off. Picking a color stages it; **Send color** writes only after the handshake advertises `rgb`. Successful commands return HTTP 200 `{"ok":true}`. Invalid commands return HTTP 400 `{"ok":false,"error":"command"}`; oversized input returns `error:"length"`; unknown paths return HTTP 404 with `error:"endpoint"`. The app treats a non-200 response as a request failure without displaying remote error text or URLs.

Other implemented command bodies:

```json
{"command":"key","key":"1","pressed":true}
{"command":"key","key":"1","pressed":false}
{"command":"led","on":true}
{"command":"led","on":false}
```

Key `1` mirrors the test LED. Other standard keypad keys are acknowledged for extension. Custom Wi-Fi key mappings must be JSON objects with a `command` field. Default 3×4 and 4×4 keys already use this format. Outgoing commands require a matching capability from `/status`; incompatible firmware cannot unlock RGB or keypad controls.

The rover is **disabled by default**. To implement the included rover commands, wire an appropriate H bridge's **IN1..IN4 to GPIO18/19/21/22**, common ground, suitable motor supply, and driver enable pins set according to its datasheet. Never connect motors directly to GPIO. Set `ENABLE_ROVER=true` and verify motor polarity with wheels lifted. Only then does `/status` advertise `rover`.

Configure a momentary keypad key's press as `{"command":"rover","motion":"forward"}` and release as `{"command":"rover","motion":"stop"}`. Other motions are `backward`, `left`, and `right`. A separate firmware task checks every 50 ms and stops outputs after about **1.2 seconds** without another accepted motion, or on lost Wi-Fi. The app does not continuously repeat held keys: the example limits a single movement to this time, even if a key stays down. Release/repress to move again. HTTP commands are serialized so a release follows its press; failed commands are never replayed on reconnect.

## ESP32-CAM

Select **AI Thinker ESP32-CAM** in Arduino IDE with Espressif 3.x and PSRAM enabled. This sketch contains the AI Thinker OV2640 pin map; other camera boards need their own pin definitions. Follow your board's documented flashing procedure with a **3.3 V logic** USB UART adapter, boot-mode wiring, and stable power. After flashing, return the board to normal boot. Power the board's **5 V input** from a stable supply suited to the board; never feed 5 V to its 3.3 V pin. A weak UART adapter's supply may not run the camera reliably.

Edit the Wi-Fi placeholders, upload `ESP32Camera.ino`, and read its address at 115200 baud. In the app choose **ESP32-CAM viewer**:

| Source | URL example | Response |
| --- | --- | --- |
| MJPEG video | `http://192.168.1.60:81/stream` | `multipart/x-mixed-replace;boundary=frame`, JPEG parts; HTTP chunking supported |
| Snapshot alternative | `http://192.168.1.60/capture` | `image/jpeg`, select JPEG snapshot in app |
| Optional status | `http://192.168.1.60/status` | `application/json`: `{"uptime_s":123,"rssi_dbm":-52,"free_heap":100000}` |

The stream runs on its own HTTP server, so `/status` stays independent on port 80. VGA JPEG, at most roughly 10 fps, one stream client; actual rate depends on Wi-Fi and hardware. No battery voltage, motor feedback or temperature is fabricated. A camera frame and a status reply need not arrive together.

## Raspberry Pi camera

Use Raspberry Pi OS with a working supported camera and Picamera2 stack. Connect CSI ribbon cables with power removed and follow your board's camera-port orientation instructions. Test the camera using the OS's `rpicam-*` tools. Install the OS package and run:

```sh
sudo apt install python3-picamera2
python3 examples/PiCamera/server.py
```

There are no pip or cloud dependencies. The server binds port 8080 on network interfaces; keep it on a trusted LAN and do not port-forward it to the internet. Select **Raspberry Pi camera** in the Android app and use:

- Stream: `http://192.168.1.70:8080/stream` (MJPEG).
- Snapshot alternative: `http://192.168.1.70:8080/snapshot.jpg` (`image/jpeg`).
- Optional status: `http://192.168.1.70:8080/status`, e.g. `{"uptime_s":123,"temperature_c":42.5}`. Temperature is omitted when the system does not expose it.

The server captures 640×480 JPEG frames and serves at most 10 fps per stream. The actual camera must be supported by Picamera2; a proprietary USB or IP camera is not automatically compatible. It serves no shell, motor commands or authentication endpoint.

## Camera and status connection rules

### Your Camera Module v2/v3, ESP32-CAM and ACEBOTT QD003

The Pi server is intended for **Camera Module v2 and v3** on a supported Raspberry Pi OS/Picamera2 setup. For v3 it enables continuous autofocus when the camera advertises `AfMode`; v2 keeps its supported fixed-focus behavior. List installed cameras with `rpicam-hello --list-cameras`; select one with `python3 examples/PiCamera/server.py --camera 0 --port 8080`. On a Pi supporting two attached cameras, a second process can select `--camera 1 --port 8081`, with a separate app profile. Actual simultaneous-camera throughput depends on the Pi. Use the correct CSI ribbon for your Pi; these modules are not standalone Wi-Fi cameras. The ESP32-CAM setup above is for the AI Thinker board; do not apply that pin map to another board without checking it. [Pi camera software](https://www.raspberrypi.com/documentation/accessories/camera-software.html), [Module 3 guide](https://www.raspberrypi.com/quickstart/raspberry-pi-camera-module-3/).

**ACEBOTT QD003 AI Vision Expansion is a different module.** The [vendor product page](https://acebott.com/stem-kits/explorer-series/qd003-steam-ai-vision-car-for-kids/) identifies K210 edge AI. The [vendor K210 tutorial, mirrored by a distributor](https://cdn-reichelt.de/documents/datenblatt/A300/K210VISIONMODULETUTORIAL.pdf) describes UART data to the controller and recognition results; it does not establish a compatible HTTP video endpoint. This release does **not** implement live QD003 video or its proprietary car/recognition protocol. Do not flash the ESP32-CAM sketch onto the K210 or assume the ESP32 car controller's IP is a camera URL. Live QD003 viewing needs verified frame-export firmware and a network bridge; recognition values alone cannot reconstruct the camera image. Its built-in display and recognition functions are distinct from phone video streaming. Use the Pi or ESP32-CAM for the implemented live-video path. Keep the QD003's existing firmware until a specific frame transport is established.

### Endpoints and limits

The phone and each board need a network path to each other. Connecting both to a router works only if client isolation/firewall rules permit it. A phone connected to an isolated robot AP cannot also assume access to a camera on another LAN. Configure an appropriate shared network; the app does not change hexapod firmware or Wi-Fi credentials.

Video supports **HTTP MJPEG with JPEG frames** and **HTTP JPEG snapshots**. Snapshot refresh is once per second after each completed request; MJPEG delivery to the WebView is capped near 10 fps. RTSP, HLS, H.264-only streams, BLE/SPP video, internet URLs, `.local` hostnames, IPv6, redirects, credentials and certificate exceptions are not supported. Frames are limited to 1 MiB, dimension ≤1920 on each side, and ≤2,073,600 pixels. Use VGA for these starters. A camera publishes actual images through its endpoint; the phone camera is never used.

The separate optional status endpoint returns an HTTP 200 `application/json` **object** with any of these numeric fields:

```json
{"uptime_s":123,"rssi_dbm":-52,"temperature_c":42.5,"battery_v":7.4,"free_heap":100000}
```

This describes the schema; no example implements all fields. Unknown fields are ignored. Missing, nonnumeric and stale/failed values show **Unavailable**. Status polls approximately every three seconds after each request. A status failure does not stop video; a video failure does not relabel telemetry as camera health. Disconnect or backgrounding clears both displays. Reconnect restarts loading and status independently. Local profiles store URLs; exports omit URLs so peers must enter their own endpoints. Commands may contain private strings, so review exports before sharing. App/native/example logs do not print credentials or stream URLs.

## Android network scope

The installed app retains `android:usesCleartextTraffic="false"`, `MIXED_CONTENT_NEVER_ALLOW`, asset-only WebView interception, and CSP `connect-src 'none'`, `img-src 'self' data:`. It does not navigate to camera pages or load remote scripts/images in the privileged WebView.

`LocalHttpClient` deliberately implements the small local HTTP subset over **Wi-Fi-bound native sockets**. Its own validation restricts every request to an explicitly entered literal RFC1918 IPv4 address (`10/8`, `172.16/12`, `192.168/16`), without DNS, redirects, userinfo or fragments. Generic HTTP has separate workers/callbacks from the Freenove binary TCP client. Bounded headers/JSON/frames, connection/read timeouts, media type checks and JPEG dimension checks constrain responses. JPEG bytes become data images in the bundled UI; JSON is parsed as data. No global cleartext exemption or arbitrary WebView remote access is enabled. The user's connection action explicitly opts into **unencrypted local HTTP**; this is appropriate for trusted LAN starter hardware and provides no encryption or authentication.

Android's [NetworkSecurityPolicy reference](https://developer.android.com/reference/android/security/NetworkSecurityPolicy) explains that raw sockets do not enforce the high-level cleartext flag; therefore the native client's address restrictions are essential. Firmware setup references: [Espressif LED control](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html), [Raspberry Pi camera software](https://www.raspberrypi.com/documentation/accessories/camera-software.html).

## Validation

Run `npm run check:runtime`, `npm test`, `npm run test:native`, `npm run test:examples`, `npm run test:runtime`, and `npm run build:android-ui`, followed by `android/gradlew.bat assembleDebug`. `test:runtime` includes `native.html` interaction tests using a deterministic fake Android bridge, separately from the protected mobile-runtime tests. They are not Bluetooth, Wi-Fi or camera hardware verification.

The Arduino examples can be compiled using `arduino-cli compile --fqbn arduino:avr:uno examples/ArduinoKeypad`, `--fqbn esp32:esp32:esp32 examples/ESP32Control`, and `--fqbn esp32:esp32:esp32cam examples/ESP32Camera`. Python protocol tests use injected fixture bytes without Picamera2. Physical wiring, radio links, camera capture, RGB polarity and motor behavior require on-device checks with your exact hardware.
