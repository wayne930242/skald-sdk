// Shared avatar resolution helpers used by both apps/web (message send path)
// and apps/bot (Discord embed construction defensive guard).

import type { SpeakMode } from "./types";

/** True only for values Discord's embed API (and <img src>) can actually load. */
export function isPublicHttpUrl(url: string | null | undefined): boolean {
  return typeof url === "string" && /^https?:\/\//.test(url);
}

// Firefox before 125 has no Segmenter: a flag may split there, but the page must load.
const initials = Intl.Segmenter && new Intl.Segmenter(undefined, { granularity: "grapheme" });
function initialOf(name: string) {
  return (initials ? initials.segment(name).containing(0)?.segment : Array.from(name)[0]) ?? "?";
}

/** Portraits are character data, never a player's account or table photo. */
export function characterPicture(data: unknown, name = "") {
  const raw = data && typeof data === "object" && "portrait" in data ? data.portrait : undefined;
  const value = raw && typeof raw === "object" && "url" in raw ? raw.url : raw;
  const url = typeof value === "string" ? value.trim() : "";
  const src = /^(?:https?:\/\/|\/(?!\/)|data:image\/|blob:)/i.test(url) ? url : null;
  return { src, initial: initialOf(name.trim()) };
}

export interface ResolveAvatarUrlInput {
  /** An explicit character identity prevents fallback even when the portrait is empty. */
  characterId?: string | null;
  /** The active character's `data.portrait`, if this message is tied to a character. */
  characterPortrait?: string | null;
  /** The sender's `table_members.avatar_url` for this table. */
  memberAvatarUrl?: string | null;
  /** The sender's account avatar (`profiles.avatar_url`). */
  senderAvatarUrl?: string | null;
  /** OOC messages speak as the member, not the active character. */
  speakMode?: SpeakMode;
}

/** Snapshot only public URLs. An absent character portrait means no image. */
export function resolveAvatarUrl({
  characterId,
  characterPortrait,
  memberAvatarUrl,
  senderAvatarUrl,
  speakMode,
}: ResolveAvatarUrlInput): string | undefined {
  if (speakMode === "npc") return undefined;
  if (speakMode === "ooc") return isPublicHttpUrl(senderAvatarUrl) ? senderAvatarUrl! : undefined;
  if (speakMode !== "narration" && (characterId || (characterId === undefined && characterPortrait))) {
    return isPublicHttpUrl(characterPortrait) ? characterPortrait! : undefined;
  }
  if (!characterId && isPublicHttpUrl(memberAvatarUrl)) return memberAvatarUrl!;
  if (isPublicHttpUrl(senderAvatarUrl)) return senderAvatarUrl!;
  return undefined;
}
