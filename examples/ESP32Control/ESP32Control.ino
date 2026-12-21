#include <WiFi.h>
#include <WebServer.h>
#include <cJSON.h>

// Arduino-ESP32 3.x, original ESP32 DevKit. No extra Arduino libraries.
const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASSWORD = "YOUR_PASSWORD";
constexpr int RGB_PINS[] = {25, 26, 27}; // common-cathode LED, one resistor per color
constexpr int MOTOR_PINS[] = {18, 19, 21, 22}; // H bridge IN1..IN4, not direct motors
constexpr bool ENABLE_ROVER = false; // wire the driver and read README before enabling
WebServer server(80);
volatile unsigned long lastMotion = 0;
volatile bool moving = false;
portMUX_TYPE motorLock = portMUX_INITIALIZER_UNLOCKED;

void stopMotors() { for (int pin : MOTOR_PINS) digitalWrite(pin, LOW); moving = false; }
void motorGuard(void*) {
  while (true) {
    // Independent of the HTTP handler, which may wait for a slow client.
    bool disconnected = WiFi.status() != WL_CONNECTED;
    portENTER_CRITICAL(&motorLock);
    if (moving && (millis() - lastMotion > 1200 || disconnected)) stopMotors();
    portEXIT_CRITICAL(&motorLock);
    vTaskDelay(pdMS_TO_TICKS(50));
  }
}
void reply(bool ok, const char* error = "command") {
  server.send(ok ? 200 : 400, "application/json", ok ? "{\"ok\":true}" : String("{\"ok\":false,\"error\":\"") + error + "\"}");
}
bool integer(cJSON* data, const char* name, int maximum, int& value) {
  cJSON* item = cJSON_GetObjectItemCaseSensitive(data, name);
  if (!cJSON_IsNumber(item) || item->valuedouble < 0 || item->valuedouble > maximum || item->valuedouble != item->valueint) return false;
  value = item->valueint; return true;
}
void handleCommand() {
  String raw = server.arg("plain");
  if (raw.length() > 512) { reply(false, "length"); return; }
  cJSON* data = cJSON_Parse(raw.c_str());
  cJSON* cmd = cJSON_GetObjectItemCaseSensitive(data, "command");
  bool ok = false;
  if (cJSON_IsString(cmd)) {
    if (!strcmp(cmd->valuestring, "rgb")) {
      int r, g, b, brightness;
      if (integer(data, "r", 255, r) && integer(data, "g", 255, g) && integer(data, "b", 255, b) && integer(data, "brightness", 100, brightness)) {
        const int values[] = {r, g, b};
        for (int i = 0; i < 3; i++) analogWrite(RGB_PINS[i], values[i] * brightness / 100);
        ok = true;
      }
    } else if (!strcmp(cmd->valuestring, "led")) {
      cJSON* on = cJSON_GetObjectItemCaseSensitive(data, "on");
      if (cJSON_IsBool(on)) { digitalWrite(2, cJSON_IsTrue(on)); ok = true; }
    } else if (!strcmp(cmd->valuestring, "key")) {
      cJSON* key = cJSON_GetObjectItemCaseSensitive(data, "key");
      cJSON* pressed = cJSON_GetObjectItemCaseSensitive(data, "pressed");
      if (cJSON_IsString(key) && strlen(key->valuestring) == 1 && strchr("123A456B789C*0#D", key->valuestring[0]) && cJSON_IsBool(pressed)) {
        // Key 1 mirrors the press. Other keys are accepted for you to extend.
        if (key->valuestring[0] == '1') digitalWrite(2, cJSON_IsTrue(pressed));
        ok = true;
      }
    } else if (!strcmp(cmd->valuestring, "rover") && ENABLE_ROVER) {
      cJSON* motion = cJSON_GetObjectItemCaseSensitive(data, "motion");
      if (cJSON_IsString(motion)) {
        const char* m = motion->valuestring;
        if (!strcmp(m, "stop")) { portENTER_CRITICAL(&motorLock); stopMotors(); portEXIT_CRITICAL(&motorLock); ok = true; }
        else if (!strcmp(m, "forward") || !strcmp(m, "backward") || !strcmp(m, "left") || !strcmp(m, "right")) {
          bool left = !strcmp(m, "forward") || !strcmp(m, "right");
          bool right = !strcmp(m, "forward") || !strcmp(m, "left");
          portENTER_CRITICAL(&motorLock);
          stopMotors();
          digitalWrite(18, left); digitalWrite(19, !left); digitalWrite(21, right); digitalWrite(22, !right);
          lastMotion = millis(); moving = true; ok = true;
          portEXIT_CRITICAL(&motorLock);
        }
      }
    }
  }
  cJSON_Delete(data);
  reply(ok);
}
void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT); digitalWrite(2, LOW);
  for (int pin : RGB_PINS) { pinMode(pin, OUTPUT); analogWrite(pin, 0); }
  for (int pin : MOTOR_PINS) pinMode(pin, OUTPUT);
  stopMotors();
  if (ENABLE_ROVER && xTaskCreate(motorGuard, "motorGuard", 2048, nullptr, 2, nullptr) != pdPASS) {
    Serial.println("Motor timeout task failed; control server disabled"); return;
  }
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(250);
  Serial.println(WiFi.localIP()); // never print Wi-Fi credentials
  server.on("/status", HTTP_GET, []() {
    String caps = ENABLE_ROVER ? "[\"keypad\",\"rgb\",\"led\",\"rover\"]" : "[\"keypad\",\"rgb\",\"led\"]";
    server.send(200, "application/json", "{\"api\":\"robocontrol.v1\",\"capabilities\":" + caps +
      ",\"uptime_s\":" + String(millis() / 1000) + ",\"rssi_dbm\":" + String(WiFi.RSSI()) + ",\"free_heap\":" + String(ESP.getFreeHeap()) + "}");
  });
  server.on("/command", HTTP_POST, handleCommand);
  server.onNotFound([]() { server.send(404, "application/json", "{\"ok\":false,\"error\":\"endpoint\"}"); });
  server.begin();
}
void loop() {
  server.handleClient();
}
