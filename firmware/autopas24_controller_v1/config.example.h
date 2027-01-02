// Copy this file to config.h (which is gitignored) and fill in real values before flashing.
// NEVER commit config.h or real credentials to GitHub.

#pragma once

// Wi-Fi credentials (2.4 GHz network required for ESP32)
#define WIFI_SSID           "YOUR_WIFI_SSID"
#define WIFI_PASSWORD       "YOUR_WIFI_PASSWORD"

// SinricPro credentials (from https://portal.sinric.pro)
#define SINRICPRO_APP_KEY   "YOUR_SINRICPRO_APP_KEY"
#define SINRICPRO_APP_SECRET "YOUR_SINRICPRO_APP_SECRET"
#define SINRICPRO_DEVICE_ID "YOUR_24_HEX_DEVICE_ID"

// Unique controller serial matching customer portal registration
#define DEVICE_SERIAL       "AP24-V1-000001"
#define FIRMWARE_VERSION    "1.0.0"

// GPIO pin mapping (adjust to match your certified relay board & optical isolation wiring)
#define PIN_RELAY_OPEN      26   // Active-HIGH dry-contact pulse relay for OPEN command
#define PIN_RELAY_CLOSE     27   // Active-HIGH dry-contact pulse relay for CLOSE command
#define PIN_ESTOP           32   // Active-LOW NC Emergency Stop loop (INPUT_PULLUP)
#define PIN_PHOTOCELL       33   // Active-LOW NC safety photocell beam (INPUT_PULLUP; LOW = obstructed)
#define PIN_MANUAL_BTN      25   // Active-LOW local wall push button (INPUT_PULLUP)
#define PIN_LIMIT_OPEN      34   // Open limit switch (input-only pin; external pull-up required)
#define PIN_LIMIT_CLOSED    35   // Closed limit switch (input-only pin; external pull-up required)
#define PIN_STATUS_LED      2    // Onboard diagnostic LED

// Safety & timing parameters (milliseconds)
#define RELAY_PULSE_MS      700
#define COMMAND_COOLDOWN_MS 2000
#define MAX_TRAVEL_MS       45000
#define WDT_TIMEOUT_SEC     15
#define WIFI_RETRY_MAX_MS   60000
