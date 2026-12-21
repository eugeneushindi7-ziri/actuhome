/**
 * Base PostgreSQL locale embarquée (PGlite) pour le développement.
 * Aucun mot de passe, aucun droit administrateur : les données sont dans ./data/pglite.
 *   npm run db:local   → écoute sur 127.0.0.1:5433
 * Dans .env.local :
 *   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres
 *   PG_POOL_MAX=1
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { mkdirSync } from "node:fs";

const port = Number(process.env.DEV_DB_PORT || 5433);
const dataDir = process.env.DEV_DB_DIR || "./data/pglite";
mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create(dataDir);
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 4 });
await server.start();
console.log(`Base locale ActuHome prête sur 127.0.0.1:${port} (données : ${dataDir})`);

// Point de sauvegarde régulier : sous Windows, fermer le terminal ou arrêter le
// processus coupe la base sans prévenir. Avec un CHECKPOINT récent, les fichiers
// restent cohérents et la base redémarre normalement.
const CHECKPOINT_EVERY_MS = 20_000;
const checkpoint = setInterval(() => {
  db.exec("CHECKPOINT").catch(() => undefined);
}, CHECKPOINT_EVERY_MS);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  clearInterval(checkpoint);
  await server.stop().catch(() => undefined);
  await db.exec("CHECKPOINT").catch(() => undefined);
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("SIGBREAK", stop);
process.on("SIGHUP", stop);
