import type { SkillImportPreview, SkillType } from "@devdigest/shared";
import type { SkillDraft } from "@/components/skill-form";

/** Pure helpers for the import panel. */

/** Type select value meaning "keep the type the file declares / we guessed". */
export const AUTO_TYPE = "auto";
export type TypeChoice = SkillType | typeof AUTO_TYPE;

/**
 * Editable draft from a server preview plus the user's optional overrides:
 * a non-blank name replaces the derived one, a chosen type replaces the
 * file's type.
 */
export function draftFromPreview(p: SkillImportPreview, o: { name: string; type: TypeChoice }): SkillDraft {
  return {
    name: o.name.trim() || p.name,
    description: p.description,
    type: o.type === AUTO_TYPE ? p.type : o.type,
    body: p.body,
  };
}

/** ArrayBuffer → base64 (chunked so large files don't blow the call stack). */
export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export const ACCEPT = ".md,.markdown,.txt,.zip";

/** Read a File's bytes (FileReader works in every browser and in jsdom). */
export function readBytes(file: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}
