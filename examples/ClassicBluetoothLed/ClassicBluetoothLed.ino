#include <SoftwareSerial.h>
#include <string.h>

// Arduino Uno R3: D10 receives from the module, D11 transmits to it.
SoftwareSerial bluetooth(10, 11);
char command[32];
size_t used = 0;
bool overflow = false;
bool ledOn = false;

void sendStatus() {
  bluetooth.println(ledOn ? F("LED ON") : F("LED OFF"));
}

void handleCommand() {
  command[used] = '\0';
  if (strcmp(command, "LED ON") == 0) {
    ledOn = true;
  } else if (strcmp(command, "LED OFF") == 0) {
    ledOn = false;
  } else if (strcmp(command, "STATUS") != 0) {
    bluetooth.println(F("ERROR UNKNOWN COMMAND"));
    return;
  }
  digitalWrite(LED_BUILTIN, ledOn ? HIGH : LOW);
  sendStatus();
}

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  bluetooth.begin(9600);
}

void loop() {
  while (bluetooth.available() > 0) {
    char incoming = (char)bluetooth.read();
    if (incoming == '\r' || incoming == '\n') {
      if (overflow) bluetooth.println(F("ERROR COMMAND TOO LONG"));
      else if (used > 0) handleCommand();
      used = 0;
      overflow = false;
    } else if (!overflow) {
      if (used + 1 < sizeof(command)) command[used++] = incoming;
      else overflow = true;
    }
  }
}
