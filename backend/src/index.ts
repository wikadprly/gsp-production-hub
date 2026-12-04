import { env } from "./config/env";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(
    `[GSP API] Express server berjalan di http://localhost:${env.port} (${env.nodeEnv})`,
  );
  console.log(`[GSP API] Base endpoint: http://localhost:${env.port}/api/v1`);
  console.log(`[GSP API] CORS origins: ${env.corsOrigins.join(", ")}`);
});

async function shutdown(signal: string) {
  console.log(`\n[GSP API] Menerima ${signal}, menutup server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
