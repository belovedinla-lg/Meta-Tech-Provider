/**
 * stripEmoji — removes all emoji characters from a string.
 * Used to enforce plain-text-only message content.
 */
export function stripEmoji(str) {
  if (!str) return str
  // Remove emoji ranges: emoticons, symbols, transport, misc, supplemental
  return str
    .replace(/[\u{1F600}-\u{1F64F}]/gu, '') // emoticons
    .replace(/[\u{1F300}-\u{1F5FF}]/gu, '') // symbols & pictographs
    .replace(/[\u{1F680}-\u{1F6FF}]/gu, '') // transport & map
    .replace(/[\u{1F700}-\u{1F77F}]/gu, '') // alchemical
    .replace(/[\u{1F780}-\u{1F7FF}]/gu, '') // geometric shapes extended
    .replace(/[\u{1F800}-\u{1F8FF}]/gu, '') // supplemental arrows
    .replace(/[\u{1F900}-\u{1F9FF}]/gu, '') // supplemental symbols
    .replace(/[\u{1FA00}-\u{1FA6F}]/gu, '') // chess symbols
    .replace(/[\u{1FA70}-\u{1FAFF}]/gu, '') // symbols and pictographs extended
    .replace(/[\u{2600}-\u{26FF}]/gu, '')   // misc symbols
    .replace(/[\u{2700}-\u{27BF}]/gu, '')   // dingbats
    .replace(/[\u{FE00}-\u{FE0F}]/gu, '')   // variation selectors
    .replace(/[\u{1F1E0}-\u{1F1FF}]/gu, '') // flags
    .replace(/[\u{200D}]/gu, '')            // zero-width joiner
    .trim()
}
