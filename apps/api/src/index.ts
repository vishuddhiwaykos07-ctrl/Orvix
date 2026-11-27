import { app } from "./app.ts";
import { db } from "./db.ts";
import { createServer } from "node:http";
import { attachRealtime } from "./services/realtime.ts";
const port = Number(process.env.PORT || 4000);
const server = createServer(app);
const realtime = attachRealtime(server);
server.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log(`Orvix API listening on http://localhost:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    realtime.close();
    server.close(() => {
      void db.$disconnect().then(() => process.exit(0));
    });
  });
