import { test, expect, type Page } from "@playwright/test";

// Exercise native.html with a deterministic Android bridge, never a physical device.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 427, height: 900 });
  await page.addInitScript(() => {
    const w = window as any;
    w.requests = [];
    w.failCamera = false;
    w.failCommand = false;
    w.HexapodNative = undefined;
  });
});

async function setup(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.HexapodNative = { request(raw: string) {
      const r = JSON.parse(raw); w.requests.push(r);
      setTimeout(() => {
        if (r.action === "voiceModels" || r.action === "voiceSetDownloadPolicy" || ["voiceInstallModel", "voiceRemoveModel", "voiceCancelDownload"].includes(r.action)) {
          w.voiceModels ??= [
            { id: 'whisper-tiny', title: 'Whisper Tiny', engine: 'whisper', language: 'multilingual', sizeBytes: 77691713 },
            { id: 'whisper-base', title: 'Whisper Base', engine: 'whisper', language: 'multilingual', sizeBytes: 147951465 },
            { id: 'vosk-en', title: 'Vosk English', engine: 'vosk', language: 'en', sizeBytes: 41205931 },
            { id: 'vosk-fr', title: 'Vosk French', engine: 'vosk', language: 'fr', sizeBytes: 42233323 },
          ].map(model => ({ ...model, status: 'not-installed', downloadedBytes: 0, inUse: false, supported: true }));
          const model=w.voiceModels.find((model: any) => model.id === r.model);
          if (model) model.status=r.action === 'voiceInstallModel' ? 'installed' : 'not-installed';
          if (r.action === "voiceSetDownloadPolicy") w.wifiOnly=r.wifiOnly;
          w.__deviceResult?.(r.id,{ ok: true, models: w.voiceModels, wifiOnly: w.wifiOnly ?? true });
        } else if (r.action === 'voiceListen') w.__deviceResult?.(r.id,{ ok: true, text: 'status' });
        else if (r.action.startsWith("controller")) {
          let result: any = { ok: true };
          if (r.action === "controllerHttp") {
            result.data = r.body ? { ok: !w.failCommand } : { api: "robocontrol.v1", capabilities: ["keypad", "rgb", "led", "rover"], uptime_s: 42, rssi_dbm: -50 };
          } else if (r.action === "controllerCameraStart") result.session = 7;
          else if (r.action === "controllerCameraFrame" || r.action === "controllerSnapshot") {
            const canvas = document.createElement("canvas"); canvas.width = 8; canvas.height = 8;
            result = w.failCamera ? { ok: false, error: "Test camera offline" } : { ok: true, frame: canvas.toDataURL("image/jpeg") };
          }
          w.__controllerResult?.(r.id, result);
        } else if (r.action === "bluetoothDevices") w.__deviceResult?.(r.id, { ok: true, devices: [{ name: "Test HC-05", address: "AA:BB:CC:DD:EE:FF" }] });
        else if (r.action === "connectBluetooth") w.__deviceResult?.(r.id, { ok: true, name: "Test HC-05" });
        else w.__deviceResult?.(r.id, { ok: true });
      }, 15);
    } };
  });
  await page.goto("/native.html");
  await page.getByRole("button", { name: "More controllers", exact: false }).click();
}
async function template(page: Page, title: string) {
  await page.getByRole("button", { name: "New controller", exact: true }).click();
  await page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).getByRole("button", { name: "Use template" }).click();
}
async function commands(page: Page) {
  return page.evaluate(() => (window as any).requests.filter((r: any) => r.action === "sendText").map((r: any) => r.text));
}

test("example code scrolls with the page and copies the complete source", async ({ page }) => {
  await setup(page);
  await template(page, "ESP32 control lab");
  await page.getByText("Profile & setup", { exact: true }).click();
  await page.getByText("Read example code", { exact: true }).click();
  const source = page.locator(".example-source pre");
  await expect(source).toBeVisible();
  const code = await source.textContent();
  expect(code).toContain("#include <WiFi.h>");
  expect(code!.length).toBeGreaterThan(1000);
  expect(await source.evaluate(el => getComputedStyle(el).overflowY)).toBe("visible");
  const scroll = page.locator(".app-scroll");
  await scroll.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Copy code" }).click();
  await expect(page.locator(".example-toolbar [role=status]")).toHaveText("Code copied to clipboard.");
  const copied = await page.evaluate(() => (window as any).requests.find((r: any) => r.action === "copyCode")?.text);
  expect(copied).toBe(code);
  await page.getByText("Read example code", { exact: true }).click();
  await expect(source).toBeHidden();
  await page.getByRole("button", { name: "My controllers", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your control desk" })).toBeVisible();
});

test("control desk filters tools, saves a controller and opens import without issuing device commands", async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('heading', { name: 'Your control desk', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Camera', exact: true }).click();
  await expect(page.locator('.template-card')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'ESP32 control lab', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'My controllers', exact: true }).click();
  await page.getByRole('button', { name: 'RGB', exact: true }).click();
  await expect(page.locator('.template-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use template', exact: true }).click();
  await expect(page.getByRole('button', { name: 'RGB light', exact: true })).toHaveClass('selected');
  await page.getByRole('button', { name: 'My controllers', exact: true }).click();
  await expect(page.locator('.desk-saved-row')).toHaveCount(1);
  await expect(page.locator('.desk-saved-row')).toContainText('ESP32 control lab');
  await expect(page.locator('.desk-saved-row')).toContainText('Disconnected');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import controller', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your control desk', exact: true })).toBeVisible();
  expect(await commands(page)).toEqual([]);
});

test("offline models require installation and recognition leaves the transcript unsent", async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'All modes', exact: true }).click();
  await page.getByRole('button', { name: 'Voice control', exact: false }).click();
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Live Bluetooth', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Speech models', exact: true }).click();
  const tiny=page.locator('.speech-model-card').filter({ hasText: 'Whisper Tiny' });
  await tiny.getByRole('button', { name: 'Install Whisper Tiny', exact: true }).click();
  await tiny.getByRole('button', { name: 'Use model', exact: true }).click();
  await expect(tiny).toContainText('Installed · selected');
  await page.getByRole('button', { name: 'Back to Voice Lab', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Recognition', exact: true })).toHaveValue('whisper-tiny');
  await page.getByRole('button', { name: 'Tap to speak', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Transcript', exact: true })).toHaveValue('status');
  await expect(page.getByRole('button', { name: 'Send command', exact: true })).toBeDisabled();
  expect(await commands(page)).toEqual([]);
  const heard=await page.evaluate(() => (window as any).requests.find((r: any) => r.action === 'voiceListen'));
  expect(heard.provider).toBe('whisper-tiny');
  await page.getByRole('button', { name: 'Speech models', exact: true }).click();
  await tiny.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Back to Voice Lab', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Recognition', exact: true })).toHaveValue('system');
});

test("voice commands reach the serial link only after the explicit Send action", async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'All modes', exact: true }).click();
  await page.getByRole('button', { name: 'Voice control', exact: false }).click();
  await page.getByRole('button', { name: 'Choose Bluetooth device', exact: false }).click();
  await page.getByRole('button', { name: 'Refresh paired devices', exact: false }).click();
  await page.getByRole('combobox', { name: 'Paired device', exact: true }).selectOption('AA:BB:CC:DD:EE:FF');
  await page.getByRole('button', { name: 'Connect device', exact: false }).click();
  await page.getByRole('button', { name: 'All modes', exact: true }).click();
  await page.getByRole('button', { name: 'Tap to speak', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Transcript', exact: true })).toHaveValue('status');
  expect(await commands(page)).toEqual([]);
  await page.getByRole('button', { name: 'Send command', exact: true }).click();
  await expect.poll(() => commands(page)).toEqual(['status\n']);
});

test("Vosk language gating and the Wi-Fi download preference follow the selected language and native setting", async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'All modes', exact: true }).click();
  await page.getByRole('button', { name: 'Voice control', exact: false }).click();
  await page.getByRole('button', { name: 'Speech models', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Wi-Fi only downloads' })).toBeChecked();
  await page.getByRole('switch', { name: 'Wi-Fi only downloads' }).uncheck();
  await expect(page.getByRole('switch', { name: 'Wi-Fi only downloads' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Browse packs', exact: true }).click();
  const french=page.locator('.speech-model-card').filter({ hasText: 'Vosk French' });
  await french.getByRole('button', { name: 'Install Vosk French', exact: true }).click();
  await expect(french.getByRole('button', { name: 'Use model', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Back to Voice Lab', exact: true }).click();
  await page.getByRole('combobox', { name: 'Speech language', exact: true }).selectOption('fr-FR');
  await page.getByRole('button', { name: 'Speech models', exact: true }).click();
  await french.getByRole('button', { name: 'Use model', exact: true }).click();
  await page.getByRole('button', { name: 'Back to Voice Lab', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Recognition', exact: true })).toHaveValue('vosk-fr');
  await page.getByRole('combobox', { name: 'Speech language', exact: true }).selectOption('ar-MA');
  await expect(page.getByRole('combobox', { name: 'Recognition', exact: true })).toHaveValue('system');
});

test("smart panel colours and add/remove edits survive save and reload while Cancel keeps the saved count", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "All modes", exact: true }).click();
  await page.getByRole("button", { name: "Smart buttons", exact: false }).click();
  await expect(page.locator('.smart-button')).toHaveCount(6);
  await expect(page.locator('.smart-button').nth(0)).toHaveCSS('background-color', 'rgb(8, 123, 232)');
  await expect(page.locator('.smart-button').nth(4)).toHaveCSS('background-color', 'rgb(0, 155, 114)');
  await page.getByRole("button", { name: "Configure buttons" }).click();
  await page.getByRole("button", { name: "Add button", exact: true }).click();
  await page.getByLabel("Smart buttons button 7 label", { exact: true }).fill("Relay 7");
  await page.getByLabel("Smart buttons button 7 command", { exact: true }).fill("RELAY 7");
  await page.getByRole("button", { name: "Remove last button" }).click();
  await page.getByRole("button", { name: "Add button", exact: true }).click();
  await expect(page.getByLabel("Smart buttons button 7 command", { exact: true })).toHaveValue("RELAY 7");
  await page.getByRole("button", { name: "Save controls" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Smart buttons", exact: false }).click();
  await expect(page.locator('.smart-button')).toHaveCount(7);
  await expect(page.locator('.smart-button').last()).toContainText("Relay 7");
  await page.getByRole("button", { name: "Configure buttons" }).click();
  await page.getByRole("button", { name: "Add button", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator('.smart-button')).toHaveCount(7);
  await page.getByRole("button", { name: "Configure buttons" }).click();
  await page.getByRole("button", { name: "Remove last button" }).click();
  await page.getByRole("button", { name: "Save controls" }).click();
  await expect(page.locator('.smart-button')).toHaveCount(6);
  expect(await commands(page)).toEqual([]);
});

test("project smart-button counts remain independent from the standalone panel after reload", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "All modes", exact: true }).click();
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "New project", exact: false }).click();
  await page.getByLabel("Project name", { exact: true }).fill("Panel count");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await page.getByRole("button", { name: /Smart buttons/ }).click();
  await page.getByRole("button", { name: "Configure buttons" }).click();
  await page.getByRole("button", { name: "Add button", exact: true }).click();
  await page.getByRole("button", { name: "Save controls" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Smart buttons", exact: false }).click();
  await expect(page.locator('.smart-button')).toHaveCount(6);
  await page.getByRole("button", { name: "All modes", exact: true }).click();
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page.locator('.project-row').filter({ hasText: 'Panel count' }).click();
  await page.getByRole("button", { name: /Smart buttons/ }).click();
  await expect(page.locator('.smart-button')).toHaveCount(7);
});

test("native keypad sends ordered press/release, supports toggles, cancellation and persistence", async ({ page }) => {
  await setup(page); await template(page, "Arduino keypad");
  await expect(page.getByRole("button", { name: "Key 1", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Choose Bluetooth Classic SPP device" }).click();
  await page.getByRole("button", { name: /Refresh paired/ }).click();
  await page.getByLabel("Paired device").selectOption("AA:BB:CC:DD:EE:FF");
  await page.getByRole("button", { name: "Connect device", exact: true }).click();
  await expect(page.getByText("Bluetooth serial connected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "All modes", exact: true }).first().click();
  const key = page.getByRole("button", { name: "Key 1", exact: true });
  await expect(key).toBeEnabled();
  const box = (await key.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await page.mouse.up();
  await expect.poll(() => commands(page)).toEqual(["KEY 1 DOWN\n", "KEY 1 UP\n"]);
  await page.getByRole("button", { name: "Edit keys" }).click();
  await page.getByRole("combobox", { name: "Layout", exact: true }).selectOption("4");
  await page.getByLabel("Key label", { exact: true }).fill("Lamp");
  await page.getByRole("combobox", { name: "Behavior", exact: true }).selectOption("toggle");
  await page.getByLabel("Press / ON command", { exact: true }).fill("LED ON");
  await page.getByLabel("Release / OFF command (optional)", { exact: true }).fill("LED OFF");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const lamp = page.getByRole("button", { name: "Key Lamp", exact: true });
  await lamp.click(); await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await lamp.click(); await expect(lamp).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => commands(page)).toEqual(["KEY 1 DOWN\n", "KEY 1 UP\n", "LED ON\n", "LED OFF\n"]);
  const lampBox = (await lamp.boundingBox())!;
  await page.mouse.move(lampBox.x + 8, lampBox.y + 8); await page.mouse.down();
  await page.mouse.move(lampBox.x + 28, lampBox.y + 8); await page.mouse.up();
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => commands(page)).toHaveLength(4);
  const two = page.getByRole("button", { name: "Key 2", exact: true });
  const twoBox = (await two.boundingBox())!;
  await page.mouse.move(twoBox.x + 10, twoBox.y + 10); await page.mouse.down();
  await two.dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await expect.poll(() => commands(page)).toContain("KEY 2 UP\n");
  await two.focus(); await page.keyboard.down("Space"); await page.keyboard.up("Space");
  await expect.poll(() => commands(page)).toHaveLength(8);
  await page.reload();
  await page.getByRole("button", { name: "More controllers", exact: false }).click();
  await page.locator('.desk-saved-row').filter({ hasText: 'Arduino keypad' }).click();
  await expect(page.getByRole("button", { name: "Key Lamp", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Key / })).toHaveCount(16);
});

test("native Wi-Fi gates RGB on firmware compatibility and sends documented JSON only", async ({ page }) => {
  await setup(page); await template(page, "ESP32 control lab");
  await page.getByRole("button", { name: "RGB light", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send color" })).toBeDisabled();
  await page.getByText("Profile & setup", { exact: true }).click();
  await page.getByLabel("Board base address").fill("http://192.168.1.50");
  await page.getByRole("button", { name: "Connect Wi-Fi profile" }).click();
  await expect(page.getByText("Wi-Fi firmware connected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Red", exact: true }).click();
  await page.getByRole("slider", { name: "RGB brightness" }).fill("50");
  await page.getByRole("button", { name: "Send color" }).click();
  await expect(page.getByText("Device acknowledged the command.", { exact: true })).toBeVisible();
  const requests = await page.evaluate(() => (window as any).requests);
  expect(requests.find((r: any) => r.body)?.body).toEqual({ command: "rgb", r: 255, g: 0, b: 0, brightness: 50 });
  expect(requests.some((r: any) => ["command", "sendText"].includes(r.action))).toBe(false);
  await page.evaluate(() => { (window as any).failCommand = true; });
  await page.getByRole("button", { name: "Send color" }).click();
  await expect(page.getByRole("alert")).toContainText("Device rejected");
  await expect(page.getByRole("button", { name: "Send color" })).toBeDisabled();
});

test("native camera separates status, shows failures, reconnects and stops on background", async ({ page }) => {
  await setup(page); await template(page, "ESP32-CAM viewer");
  await page.getByLabel("Stream / snapshot URL", { exact: true }).fill("http://192.168.1.50:81/stream");
  await page.getByLabel("Separate status URL (optional)", { exact: true }).fill("http://192.168.1.50/status");
  await page.getByRole("button", { name: "Connect camera", exact: true }).click();
  await expect(page.getByText("Camera live", { exact: true })).toBeVisible();
  await expect(page.getByAltText("Local camera view")).toBeVisible();
  await expect(page.getByText("42 s", { exact: true })).toBeVisible();
  await expect(page.locator(".telemetry-panel dd").filter({ hasText: "Unavailable" })).toHaveCount(3);
  await page.evaluate(() => { (window as any).failCamera = true; });
  await expect(page.getByRole("alert")).toHaveText("Test camera offline");
  await page.evaluate(() => { (window as any).failCamera = false; });
  await page.getByRole("button", { name: "Reconnect", exact: true }).click();
  await expect(page.getByText("Camera live", { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("hexapod-background")));
  await expect(page.getByText("Camera disconnected", { exact: true })).toBeVisible();
  await expect(page.getByAltText("Local camera view")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Format", exact: true }).selectOption("snapshot");
  await page.getByRole("button", { name: "Connect camera", exact: true }).click();
  await expect(page.getByText("Snapshots updating", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "My controllers", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your control desk", exact: true })).toBeVisible();
});
