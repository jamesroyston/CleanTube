/**
 * YouTube marks paid channel uploads with a badge whose style is
 * `BADGE_MEMBERS_ONLY` (lockup metadata) or whose label is "Members only".
 * Those videos do not play unless the viewer is signed into YouTube and a
 * paying member of that channel.
 */

function badgeText(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (
    value &&
    typeof value === "object" &&
    typeof (value as { toString?: () => string }).toString === "function"
  ) {
    const text = String((value as { toString: () => string }).toString()).trim();
    return text && text !== "[object Object]" ? text : undefined;
  }
  return undefined;
}

function badgeIsMembersOnly(badge: unknown): boolean {
  if (!badge || typeof badge !== "object") return false;
  const record = badge as Record<string, unknown>;
  const style = typeof record.style === "string" ? record.style : "";
  if (/MEMBERS_ONLY/i.test(style)) return true;
  const label =
    badgeText(record.label) ??
    badgeText(record.text) ??
    badgeText(record.accessibility_label);
  return Boolean(label && /members?\s*only/i.test(label));
}

function badgesAreMembersOnly(badges: unknown): boolean {
  return Array.isArray(badges) && badges.some(badgeIsMembersOnly);
}

function rowsAreMembersOnly(rows: unknown): boolean {
  if (!Array.isArray(rows)) return false;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (badgesAreMembersOnly((row as { badges?: unknown }).badges)) return true;
  }
  return false;
}

function metadataIsMembersOnly(metadata: unknown, depth = 0): boolean {
  if (!metadata || typeof metadata !== "object" || depth > 3) return false;
  const record = metadata as Record<string, unknown>;
  if (rowsAreMembersOnly(record.metadata_rows)) return true;
  return metadataIsMembersOnly(record.metadata, depth + 1);
}

function overlaysAreMembersOnly(contentImage: unknown): boolean {
  if (!contentImage || typeof contentImage !== "object") return false;
  const overlays = (contentImage as { overlays?: unknown[] }).overlays;
  if (!Array.isArray(overlays)) return false;
  for (const overlay of overlays) {
    if (!overlay || typeof overlay !== "object") continue;
    if (badgesAreMembersOnly((overlay as { badges?: unknown }).badges)) return true;
  }
  return false;
}

/** True when a feed or lockup node is a members-only upload. */
export function videoNodeIsMembersOnly(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const record = node as Record<string, unknown>;
  if (badgesAreMembersOnly(record.badges)) return true;
  if (metadataIsMembersOnly(record.metadata)) return true;
  return overlaysAreMembersOnly(record.content_image);
}
