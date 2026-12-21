import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
const output = mkdtempSync(join(tmpdir(), "robocontol-native-"));
const source = "android/app/src/main/java/dev/marwane/hexapod/";
try {
  for (const [command, args] of [
    ["javac", ["-d", output, `${source}RobotClient.java`, `${source}LocalHttpClient.java`, "tests/NativeProtocolTest.java", "tests/LocalHttpTest.java"]],
    ["java", ["-cp", output, "dev.marwane.hexapod.NativeProtocolTest"]],
    ["java", ["-cp", output, "dev.marwane.hexapod.LocalHttpTest"]],
  ]) {
    const result = spawnSync(command, args, { stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.status !== 0) { process.exitCode = result.status || 1; break; }
  }
} finally {
  if (!resolve(output).startsWith(resolve(tmpdir()) + (process.platform === "win32" ? "\\" : "/"))) throw new Error("Unexpected temporary path");
  rmSync(output, { recursive: true, force: true });
}
