"use server";

import { revalidatePath } from "next/cache";
import { saveSettingsSection } from "@/lib/settings";
import { parseFollowup, parseProfile, parseRules } from "@/lib/settings-form";

export type FormState = { ok: boolean; message: string } | null;

export async function saveRules(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = parseRules(form);
  if (!parsed.ok) return { ok: false, message: parsed.error };
  await saveSettingsSection("rules", parsed.value);
  revalidatePath("/", "layout");
  return { ok: true, message: "Rules saved. They apply to the next fetch; use “Re-score saved jobs” to update the jobs you already have." };
}

export async function saveProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = parseProfile(form);
  if (!parsed.ok) return { ok: false, message: parsed.error };
  await saveSettingsSection("profile", parsed.value);
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved. It is used to fill in your application emails." };
}

export async function saveFollowup(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = parseFollowup(form);
  if (!parsed.ok) return { ok: false, message: parsed.error };
  await saveSettingsSection("followup", parsed.value);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved. Jobs show “Follow up” after this many days without a reply." };
}
