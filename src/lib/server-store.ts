import { ActuHomeDatabase } from "@/lib/seed-data";
import { pgRepo } from "@/lib/postgres-db";

export async function readDatabase(
  sessionUserId?: string | null
): Promise<ActuHomeDatabase> {
  return pgRepo.readFullSnapshot(sessionUserId);
}

export function getActiveStories(db: ActuHomeDatabase) {
  const now = Date.now();
  return db.stories.filter((s) => new Date(s.expiresAt).getTime() > now);
}
