#include <SoftwareSerial.h>
#include <string.h>

// Uno RX D10 <- HC-05 TX; Uno TX D11 -> level shifter -> HC-05 RX.
SoftwareSerial link(10, 11);
char buffer[64];
size_t used = 0;
bool overflow = false;
bool led = false;

void command() {
  buffer[used] = 0;
  if (!strcmp(buffer, "STATUS")) { link.println(led ? F("LED ON") : F("LED OFF")); return; }
  if (!strcmp(buffer, "LED ON") || !strcmp(buffer, "LED OFF")) {
    led = !strcmp(buffer, "LED ON");
    digitalWrite(LED_BUILTIN, led); link.println(F("OK LED")); return;
  }
  // All 16 standard keys are acknowledged. Key 1 demonstrates press/release.
  if (strlen(buffer) >= 8 && !strncmp(buffer, "KEY ", 4) && strchr("123A456B789C*0#D", buffer[4]) && buffer[5] == ' ' &&
      (!strcmp(buffer + 6, "DOWN") || !strcmp(buffer + 6, "UP"))) {
    if (buffer[4] == '1') { led = !strcmp(buffer + 6, "DOWN"); digitalWrite(LED_BUILTIN, led); }
    link.println(F("OK KEY")); return;
  }
  link.println(F("ERR COMMAND"));
}
void setup() { pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, LOW); link.begin(9600); }
void loop() {
  while (link.available()) {
    char c = link.read();
    if (c == '\n') {
      if (overflow) link.println(F("ERR LENGTH")); else if (used) command();
      used = 0; overflow = false;
    } else if (c != '\r' && !overflow) {
      if (used < sizeof(buffer) - 1) buffer[used++] = c; else overflow = true;
    }
  }
}
