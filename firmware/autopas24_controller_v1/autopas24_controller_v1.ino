/*
 * AUTOPAS24 Smart Gate Automation Controller V1
 * Firmware: ESP32 + SinricPro (TLS) with Hardware Safety Interlocks
 *
 * SAFETY NOTICE:
 * - Physical Emergency Stop (PIN_ESTOP) and Photocell/Obstruction Beam
 *   (PIN_PHOTOCELL) ALWAYS take priority over remote/cloud commands.
 * - Physical Manual Override button (PIN_MANUAL_BTN) works even offline.
 * - Do NOT bypass limit switches, thermal protection, or motor board safety inputs.
 * - Relay outputs are mutually exclusive dry-contact pulses (never simultaneous).
 * - Actual gate state is derived from limit switches, never assumed from commands.
 * - Flash only after copying config.example.h to config.h with real credentials.
 */

#include <Arduino.h>
#include <WiFi.h>
#include <esp_task_wdt.h>
#include <SinricPro.h>
#include <SinricProGarageDoor.h>

#if __has_include("config.h")
  #include "config.h"
#else
  #error "Missing config.h. Copy config.example.h to config.h and enter your credentials."
#endif

enum class GateMotion {
  IDLE,
  OPENING,
  CLOSING,
  FAULT_ESTOP,
  FAULT_OBSTRUCTION
};

static GateMotion motionState = GateMotion::IDLE;
static unsigned long relayOffAt = 0;
static int activeRelayPin = -1;
static unsigned long lastCommandAt = 0;
static unsigned long motionStartedAt = 0;
static unsigned long lastWifiAttemptAt = 0;
static unsigned long wifiRetryDelayMs = 2000;
static unsigned long lastManualBtnAt = 0;
static bool cloudConnected = false;

static bool isEstopActive() {
  // NC safety loop: HIGH (open circuit / pressed / cut wire) = EMERGENCY STOP
  return digitalRead(PIN_ESTOP) == HIGH;
}

static bool isObstructionDetected() {
  // NC photocell beam: HIGH (beam broken / fault) = OBSTRUCTION
  return digitalRead(PIN_PHOTOCELL) == HIGH;
}

static bool isOpenLimitHit() {
  return digitalRead(PIN_LIMIT_OPEN) == LOW;
}

static bool isClosedLimitHit() {
  return digitalRead(PIN_LIMIT_CLOSED) == LOW;
}

static void stopAllRelays() {
  digitalWrite(PIN_RELAY_OPEN, LOW);
  digitalWrite(PIN_RELAY_CLOSE, LOW);
  activeRelayPin = -1;
  relayOffAt = 0;
}

static bool pulseRelay(int pin) {
  if (pin != PIN_RELAY_OPEN && pin != PIN_RELAY_CLOSE) return false;
  stopAllRelays();
  delay(20); // dead-time break-before-make interlock
  digitalWrite(pin, HIGH);
  activeRelayPin = pin;
  relayOffAt = millis() + RELAY_PULSE_MS;
  return true;
}

static bool canAcceptCommand() {
  unsigned long now = millis();
  if (now - lastCommandAt < COMMAND_COOLDOWN_MS) return false;
  if (isEstopActive()) {
    motionState = GateMotion::FAULT_ESTOP;
    stopAllRelays();
    return false;
  }
  return true;
}

static bool triggerOpen(const char *source) {
  if (!canAcceptCommand()) return false;
  if (isOpenLimitHit()) {
    Serial.printf("[SAFE] %s OPEN ignored: already at OPEN limit.\n", source);
    return true;
  }
  lastCommandAt = millis();
  motionStartedAt = millis();
  motionState = GateMotion::OPENING;
  Serial.printf("[CMD] %s -> OPEN pulse\n", source);
  return pulseRelay(PIN_RELAY_OPEN);
}

static bool triggerClose(const char *source) {
  if (!canAcceptCommand()) return false;
  if (isObstructionDetected()) {
    motionState = GateMotion::FAULT_OBSTRUCTION;
    stopAllRelays();
    Serial.printf("[SAFE] %s CLOSE blocked: obstruction detected.\n", source);
    return false;
  }
  if (isClosedLimitHit()) {
    Serial.printf("[SAFE] %s CLOSE ignored: already at CLOSED limit.\n", source);
    return true;
  }
  lastCommandAt = millis();
  motionStartedAt = millis();
  motionState = GateMotion::CLOSING;
  Serial.printf("[CMD] %s -> CLOSE pulse\n", source);
  return pulseRelay(PIN_RELAY_CLOSE);
}

static bool onDoorState(const String &deviceId, bool &doorState) {
  if (deviceId != SINRICPRO_DEVICE_ID) {
    Serial.println("[SEC] Rejected command for unknown deviceId.");
    return false;
  }
  // SinricProGarageDoor: doorState == true means CLOSE, false means OPEN
  bool ok = doorState ? triggerClose("SinricPro") : triggerOpen("SinricPro");
  // Report actual limit-switch state when available rather than claiming unconfirmed completion.
  if (isClosedLimitHit()) doorState = true;
  else if (isOpenLimitHit()) doorState = false;
  return ok;
}

static void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptAt = millis();
  Serial.printf("[NET] Connecting to Wi-Fi %s\n", WIFI_SSID);
}

static void maintainWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiRetryDelayMs = 2000;
    return;
  }
  unsigned long now = millis();
  if (now - lastWifiAttemptAt >= wifiRetryDelayMs) {
    lastWifiAttemptAt = now;
    Serial.printf("[NET] Reconnecting Wi-Fi (backoff %lums)\n", wifiRetryDelayMs);
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    wifiRetryDelayMs = min(wifiRetryDelayMs * 2, (unsigned long)WIFI_RETRY_MAX_MS);
  }
}

static void setupSinricPro() {
  SinricProGarageDoor &gate = SinricPro[SINRICPRO_DEVICE_ID];
  gate.onDoorState(onDoorState);

  SinricPro.onConnected([]() {
    cloudConnected = true;
    Serial.println("[CLOUD] SinricPro connected.");
  });
  SinricPro.onDisconnected([]() {
    cloudConnected = false;
    Serial.println("[CLOUD] SinricPro disconnected.");
  });
  SinricPro.begin(SINRICPRO_APP_KEY, SINRICPRO_APP_SECRET);
}

static void handleSafetyAndRelays() {
  unsigned long now = millis();

  if (isEstopActive()) {
    if (motionState != GateMotion::FAULT_ESTOP) {
      Serial.println("[SAFE] E-STOP triggered! Halting all relay outputs.");
      motionState = GateMotion::FAULT_ESTOP;
    }
    stopAllRelays();
    return;
  } else if (motionState == GateMotion::FAULT_ESTOP) {
    Serial.println("[SAFE] E-STOP cleared. Returning to IDLE.");
    motionState = GateMotion::IDLE;
  }

  if (motionState == GateMotion::CLOSING && isObstructionDetected()) {
    Serial.println("[SAFE] Obstruction during CLOSE! Stopping relays immediately.");
    stopAllRelays();
    motionState = GateMotion::FAULT_OBSTRUCTION;
    return;
  }

  if (activeRelayPin != -1 && (long)(now - relayOffAt) >= 0) {
    stopAllRelays();
  }

  if (motionState == GateMotion::OPENING && isOpenLimitHit()) {
    motionState = GateMotion::IDLE;
    if (cloudConnected) SinricPro[SINRICPRO_DEVICE_ID].sendDoorStateEvent(false);
  } else if (motionState == GateMotion::CLOSING && isClosedLimitHit()) {
    motionState = GateMotion::IDLE;
    if (cloudConnected) SinricPro[SINRICPRO_DEVICE_ID].sendDoorStateEvent(true);
  }

  if ((motionState == GateMotion::OPENING || motionState == GateMotion::CLOSING)
      && (now - motionStartedAt > MAX_TRAVEL_MS)) {
    Serial.println("[SAFE] Max travel timeout exceeded. Returning to IDLE.");
    stopAllRelays();
    motionState = GateMotion::IDLE;
  }
}

static void handleManualOverride() {
  if (digitalRead(PIN_MANUAL_BTN) == LOW && (millis() - lastManualBtnAt > 600)) {
    lastManualBtnAt = millis();
    if (isOpenLimitHit()) triggerClose("ManualButton");
    else triggerOpen("ManualButton");
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nAUTOPAS24 Controller V1 | Serial: %s | FW: %s\n", DEVICE_SERIAL, FIRMWARE_VERSION);

  pinMode(PIN_RELAY_OPEN, OUTPUT);
  pinMode(PIN_RELAY_CLOSE, OUTPUT);
  stopAllRelays();

  pinMode(PIN_ESTOP, INPUT_PULLUP);
  pinMode(PIN_PHOTOCELL, INPUT_PULLUP);
  pinMode(PIN_MANUAL_BTN, INPUT_PULLUP);
  pinMode(PIN_LIMIT_OPEN, INPUT);   // GPIO 34: external pull-up required
  pinMode(PIN_LIMIT_CLOSED, INPUT); // GPIO 35: external pull-up required
  pinMode(PIN_STATUS_LED, OUTPUT);

  esp_task_wdt_init(WDT_TIMEOUT_SEC, true);
  esp_task_wdt_add(NULL);

  setupWiFi();
  setupSinricPro();
}

void loop() {
  esp_task_wdt_reset();
  handleSafetyAndRelays();
  handleManualOverride();
  maintainWiFi();
  if (WiFi.status() == WL_CONNECTED) {
    SinricPro.handle();
  }
  digitalWrite(PIN_STATUS_LED, cloudConnected && motionState != GateMotion::FAULT_ESTOP ? HIGH : ((millis() / 500) % 2));
}
