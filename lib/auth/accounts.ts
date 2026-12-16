/**
 * Email + password accounts, created by the server (setup wizard and the
 * doctor's Staff screen). Accounts are confirmed immediately, so a clinic
 * does not need an email provider to add staff.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), "Use letters and at least one number");

/** Finds the auth user id for an email through profiles (every account has one). */
export async function findUserIdByEmail(db: SupabaseClient, email: string): Promise<string | null> {
  const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data } = await db.from("profiles").select("id").ilike("email", pattern).limit(1).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

/**
 * Creates a confirmed email/password account, or sets the password on an
 * existing account with that email (for example someone who first signed in
 * with Google). Returns the user id and whether it already existed.
 */
export async function upsertPasswordAccount(
  db: SupabaseClient,
  input: { email: string; password: string; fullName?: string },
): Promise<{ userId: string; existed: boolean }> {
  const email = input.email.trim().toLowerCase();
  const existing = await findUserIdByEmail(db, email);
  if (existing) {
    const { error } = await db.auth.admin.updateUserById(existing, { password: input.password, email_confirm: true });
    if (error) throw new Error(error.message);
    return { userId: existing, existed: true };
  }
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: input.fullName ? { full_name: input.fullName } : undefined,
  });
  if (error || !data.user) throw new Error(error?.message ?? "Could not create the account");
  return { userId: data.user.id, existed: false };
}
