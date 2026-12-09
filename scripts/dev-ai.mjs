import { existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const rootDir = path.resolve(import.meta.dirname, "..");
const aiDir = path.join(rootDir, "ai-service");

const isWin = process.platform === "win32";
const venvPython = isWin
  ? path.join(aiDir, ".venv", "Scripts", "python.exe")
  : path.join(aiDir, ".venv", "bin", "python");

const pythonBin = existsSync(venvPython) ? venvPython : isWin ? "python" : "python3";
const port = process.env.AI_SERVICE_PORT || "8000";

const child = spawn(
  pythonBin,
  ["-m", "uvicorn", "app.main:app", "--reload", "--host", "0.0.0.0", "--port", port],
  {
    cwd: aiDir,
    stdio: "inherit",
    env: {
      ...process.env,
      PYTHONIOENCODING: "utf-8",
    },
  },
);

child.on("error", (err) => {
  console.error(`[AI] Gagal menjalankan ai-service (${pythonBin}):`, err.message);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
