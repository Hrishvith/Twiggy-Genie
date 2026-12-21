/** Entry point: read config, connect, listen. */
import { createApp } from "./app";
import { loadConfig } from "./config";
import { connect } from "./db/client";

const config = loadConfig(process.env);
const { db, close } = connect(config.DATABASE_URL);

const server = createApp(db, config).listen(config.PORT, (error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${config.PORT}`);
});

// Hosts send SIGTERM before replacing an instance: finish open requests, then exit.
process.on("SIGTERM", () => server.close(() => void close()));
