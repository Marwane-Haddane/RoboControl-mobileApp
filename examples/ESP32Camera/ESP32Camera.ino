#include <WiFi.h>
#include "esp_camera.h"
#include "esp_http_server.h"

// AI Thinker ESP32-CAM / OV2640, Arduino-ESP32 3.x, PSRAM enabled.
const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASSWORD = "YOUR_PASSWORD";
httpd_handle_t apiServer = nullptr, streamServer = nullptr;

esp_err_t statusHandler(httpd_req_t* request) {
  char json[160];
  snprintf(json, sizeof(json), "{\"uptime_s\":%lu,\"rssi_dbm\":%d,\"free_heap\":%lu}",
    millis() / 1000, WiFi.RSSI(), (unsigned long) ESP.getFreeHeap());
  httpd_resp_set_type(request, "application/json");
  return httpd_resp_send(request, json, HTTPD_RESP_USE_STRLEN);
}
esp_err_t snapshotHandler(httpd_req_t* request) {
  camera_fb_t* frame = esp_camera_fb_get();
  if (!frame) return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Camera unavailable");
  httpd_resp_set_type(request, "image/jpeg");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  esp_err_t result = httpd_resp_send(request, (const char*) frame->buf, frame->len);
  esp_camera_fb_return(frame); return result;
}
esp_err_t streamHandler(httpd_req_t* request) {
  httpd_resp_set_type(request, "multipart/x-mixed-replace;boundary=frame");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  while (true) {
    camera_fb_t* frame = esp_camera_fb_get();
    if (!frame) return ESP_FAIL;
    char header[96];
    int length = snprintf(header, sizeof(header), "\r\n--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", (unsigned) frame->len);
    esp_err_t result = httpd_resp_send_chunk(request, header, length);
    if (result == ESP_OK) result = httpd_resp_send_chunk(request, (const char*) frame->buf, frame->len);
    esp_camera_fb_return(frame);
    if (result != ESP_OK) return result;
    delay(100); // at most 10 fps, one stream client per server
  }
}
void addHandler(httpd_handle_t server, const char* uri, esp_err_t (*handler)(httpd_req_t*)) {
  httpd_uri_t route = {}; route.uri = uri; route.method = HTTP_GET; route.handler = handler;
  httpd_register_uri_handler(server, &route);
}
void setup() {
  Serial.begin(115200);
  camera_config_t config = {};
  config.ledc_channel = LEDC_CHANNEL_0; config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = 5; config.pin_d1 = 18; config.pin_d2 = 19; config.pin_d3 = 21;
  config.pin_d4 = 36; config.pin_d5 = 39; config.pin_d6 = 34; config.pin_d7 = 35;
  config.pin_xclk = 0; config.pin_pclk = 22; config.pin_vsync = 25; config.pin_href = 23;
  config.pin_sccb_sda = 26; config.pin_sccb_scl = 27; config.pin_pwdn = 32; config.pin_reset = -1;
  config.xclk_freq_hz = 20000000; config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_VGA; config.jpeg_quality = 14; config.fb_count = 2;
  config.fb_location = CAMERA_FB_IN_PSRAM; config.grab_mode = CAMERA_GRAB_LATEST;
  if (!psramFound() || esp_camera_init(&config) != ESP_OK) { Serial.println("Camera or PSRAM unavailable"); return; }
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(250);
  Serial.println(WiFi.localIP());
  httpd_config_t api = HTTPD_DEFAULT_CONFIG();
  if (httpd_start(&apiServer, &api) == ESP_OK) { addHandler(apiServer, "/status", statusHandler); addHandler(apiServer, "/capture", snapshotHandler); }
  httpd_config_t video = HTTPD_DEFAULT_CONFIG(); video.server_port = 81; video.ctrl_port = api.ctrl_port + 1;
  if (httpd_start(&streamServer, &video) == ESP_OK) addHandler(streamServer, "/stream", streamHandler);
}
void loop() { delay(1000); }
