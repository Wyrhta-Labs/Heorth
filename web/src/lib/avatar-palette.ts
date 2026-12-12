/**
 * Member avatar palette (ember / taupe / sage / sky) — hex per the brand guide.
 * A neutral visual module: no domain or API imports, so components/ui/ can use
 * it. `lib/types` AvatarColor names the same four keys for the API contract.
 */
export const MEMBER_COLORS = {
  ember: '#b5542f',
  taupe: '#8a7c6a',
  sage: '#7a8b6f',
  sky: '#6b7e8c',
} as const;

export type AvatarPaletteColor = keyof typeof MEMBER_COLORS;
