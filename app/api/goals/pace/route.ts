import { NextResponse } from "next/server";
import { requireAuthenticatedClient } from "@/lib/auth/require-session";
import { parseCurrentCollectionId } from "@/lib/collections/current";
import { updatePaceForToday } from "@/lib/goals/date-plan";
import { loadGoalDay } from "@/lib/goals/settings";

/** Works out today's goals for a collection with a date. Sent on page load, so it is a
 *  route rather than a Server Action (see saveInBackground). */
export async function POST(request: Request) {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { collectionId?: unknown } | null;
  const collectionId =
    typeof body?.collectionId === "string" ? parseCurrentCollectionId(body.collectionId) : null;
  if (!collectionId) return NextResponse.json({ error: "Invalid collection." }, { status: 400 });

  try {
    const day = await loadGoalDay(auth.supabase, collectionId);
    await updatePaceForToday(auth.supabase, auth.user.id, collectionId, day);
    return NextResponse.json({});
  } catch (error) {
    console.error("Couldn't update a goal date's pace:", error);
    return NextResponse.json({ error: "Couldn't update your pace." }, { status: 500 });
  }
}
