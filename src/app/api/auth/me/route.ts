import { NextResponse } from "next/server";
import { getSessionUserId, sanitizeUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ user: null, agency: null });
  }

  const user = await pgRepo.findUserById(userId);
  if (!user) {
    return NextResponse.json({ user: null, agency: null });
  }

  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  return NextResponse.json({
    user: sanitizeUser(user),
    agency,
  });
}
