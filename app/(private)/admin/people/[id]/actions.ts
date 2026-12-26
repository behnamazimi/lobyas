"use server";

import { z } from "zod";
import { AdminError } from "@/lib/admin/admin-error";
import { runAdminAction } from "@/lib/admin/action";
import { throwRpcError } from "@/lib/admin/rpc-error";
import { deleteUserScreenshots } from "@/lib/issues/storage";

const REASON_MAX = 200;

const targetSchema = z.object({
  userId: z.string().uuid(),
  reason: z.string().trim().min(1, "Give a reason.").max(REASON_MAX, "Keep the reason short."),
});

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new AdminError(parsed.error.issues[0]?.message ?? "Check the details.");
  return parsed.data;
}

function revalidateFor(userId: string) {
  return { revalidate: ["/admin", "/admin/people", `/admin/people/${userId}`] };
}

/** The person's page is gone afterwards, so refreshing it would show a 404 before the redirect. */
const REVALIDATE_AFTER_DELETE = { revalidate: ["/admin", "/admin/people"] };

export async function setUserSuspended(input: {
  userId: string;
  suspended: boolean;
  reason: string;
}) {
  return runAdminAction(async ({ supabase }) => {
    const { userId, reason } = parse(targetSchema, input);
    const { error } = await supabase.rpc("admin_set_user_suspended", {
      p_user_id: userId,
      p_suspended: input.suspended === true,
      p_reason: reason,
    });
    if (error) throwRpcError(error);
  }, revalidateFor(input.userId));
}

const giveProSchema = z.object({
  userId: z.string().uuid(),
  note: z.string().trim().max(REASON_MAX, "Keep the note short."),
  /** A day (YYYY-MM-DD); Pro ends with it, UTC. Blank means no end. */
  endsOn: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Pick a date."),
});

export async function givePro(input: { userId: string; note: string; endsOn: string }) {
  return runAdminAction(async ({ supabase }) => {
    const { userId, note, endsOn } = parse(giveProSchema, input);
    const { error } = await supabase.rpc("admin_give_pro", {
      p_user_id: userId,
      p_note: note,
      ...(endsOn ? { p_ends_at: `${endsOn}T23:59:59Z` } : {}),
    });
    if (error) throwRpcError(error);
  }, revalidateFor(input.userId));
}

export async function endPro(userId: string) {
  return runAdminAction(async ({ supabase }) => {
    const { error } = await supabase.rpc("admin_end_pro", { p_user_id: userId });
    if (error) throwRpcError(error);
  }, revalidateFor(userId));
}

const deleteSchema = targetSchema.extend({
  confirmEmail: z.string().trim().min(1, "Type their email."),
});

export async function deleteUser(input: { userId: string; reason: string; confirmEmail: string }) {
  return runAdminAction(async ({ supabase }) => {
    const { userId, reason, confirmEmail } = parse(deleteSchema, input);
    const { error } = await supabase.rpc("admin_delete_user", {
      p_user_id: userId,
      p_confirm_email: confirmEmail,
      p_reason: reason,
    });
    if (error) throwRpcError(error);
    await deleteUserScreenshots(userId).catch((err) =>
      console.error("Couldn't remove issue screenshots for a deleted account:", err),
    );
  }, REVALIDATE_AFTER_DELETE);
}
