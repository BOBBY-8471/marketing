export const key = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')

export function pairs(s: string) {
  const chars = [...key(s)]
  return new Set(chars.slice(1).map((c, i) => chars[i] + c))
}
