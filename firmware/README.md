# AUTOPAS24 Smart Gate Automation Controller V1 — Firmware

> **Verification status:** Firmware source code is ready for bench review and compilation in Arduino IDE / PlatformIO, **not yet flashed or tested on physical ESP32 hardware** because no hardware or SinricPro credentials are connected to this workspace.

## Setup
1. Copy `config.example.h` to `config.h` (gitignored).
2. Fill in your 2.4 GHz Wi-Fi credentials and SinricPro App Key / App Secret / 24-hex Device ID.
3. Install Arduino libraries:
   - `SinricPro` (latest 3.x)
   - `ArduinoJson`
   - `WebSockets`
4. Select board **ESP32 Dev Module** and compile/flash.

## Safety & Wiring Checklist (Mandatory Before Live Gate Power)
- Use an optically isolated relay module with dry-contact outputs compatible with your gate control board.
- Wire **Emergency Stop (`PIN_ESTOP`)** and **Photocell Beam (`PIN_PHOTOCELL`)** as **Normally-Closed (NC)** fail-safe loops so a cut wire stops or blocks gate motion.
- Use external 10 kΩ pull-up resistors on input-only pins `GPIO34` (`PIN_LIMIT_OPEN`) and `GPIO35` (`PIN_LIMIT_CLOSED`).
- Keep the gate motor board's built-in obstruction/current-sense/limit protection active. Never bypass OEM safety terminals.
- Verify **Manual Override (`PIN_MANUAL_BTN`)** operates locally with Wi-Fi disconnected.
- Test E-STOP and photocell obstruction reversal with the gate mechanically decoupled before live commissioning.
