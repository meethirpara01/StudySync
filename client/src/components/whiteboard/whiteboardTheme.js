export const WHITEBOARD_BLACK = '#0C0C0C';
export const WHITEBOARD_WHITE = '#F2F2F2';

export const getVisibleElementColor = (color, isDark, role = 'stroke') => {
  if (typeof color !== 'string') return color;
  const normalized = color.trim().toLowerCase();
  if (normalized === '#388250') return isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK;

  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(normalized);
  if (!match) return color;

  const hex = match[1].length === 3
    ? [...match[1]].map((channel) => `${channel}${channel}`).join('')
    : match[1];
  const [red, green, blue] = [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  const isNeutral = Math.max(red, green, blue) - Math.min(red, green, blue) < 24;

  if (isDark && isNeutral && luminance < 115) return WHITEBOARD_WHITE;
  if (!isDark && role !== 'fill' && isNeutral && luminance > 242) return WHITEBOARD_BLACK;
  return color;
};
