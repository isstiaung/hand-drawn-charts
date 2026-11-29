/**
 * Which edits share an undo step.
 *
 *   none ─edit with signature S→ grouping{S, at}
 *   grouping{S} ─edit S within the window→ grouping{S, now}  (not recorded)
 *   grouping{S} ─any other edit, or S after the window→ recorded, new group
 *   any ─undo/redo or a structural edit→ none
 *
 * A signature names an in-place edit ("cell:1:2", "title"); structural and
 * wholesale changes have none and always get a step of their own.
 */
export type EditGroup = { signature: string; at: number } | null;

export function groupEdit(
  group: EditGroup,
  signature: string | null,
  at: number,
  windowMs: number
): { group: EditGroup; record: boolean } {
  const merge =
    signature !== null &&
    group?.signature === signature &&
    at - group.at < windowMs;
  return {
    group: signature === null ? null : { signature, at },
    record: !merge,
  };
}
