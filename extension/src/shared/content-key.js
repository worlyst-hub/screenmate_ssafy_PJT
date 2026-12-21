// Non-security change detection for HTTP pages without Web Crypto.
export function contentKey(text) {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  return (hash >>> 0).toString(16)
}
