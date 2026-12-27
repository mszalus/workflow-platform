import type { Priority, StatusCategory } from './items/api';

const STATUS_COLORS: Record<StatusCategory, { background: string; border: string; text: string; line: string }> = {
  OPEN: { background: '#faf5ec', border: '#a0968a', text: '#4d4741', line: '#8f867b' },
  TODO: { background: '#e5daf8', border: '#e5daf8', text: '#4b2a8a', line: '#7c4dcc' },
  IN_PROGRESS: { background: '#ffd84d', border: '#ffd84d', text: '#4a3500', line: '#e6a700' },
  DONE: { background: '#c8ead0', border: '#c8ead0', text: '#14532d', line: '#2e8b57' },
};

const PRIORITY_COLORS: Record<Priority, string> = { HIGH: '#c9372c', MEDIUM: '#d96a00', LOW: '#7a7168' };

const PERSON_COLORS = [
  { background: '#bfe8e2', text: '#0b4f4a' },
  { background: '#f6cfe3', text: '#7d1550' },
  { background: '#cfe0fb', text: '#1d3f7a' },
  { background: '#d5ebc0', text: '#2f5212' },
  { background: '#fbd9b5', text: '#6b3a00' },
];

const ITEM_TYPE_COLORS = ['#c9372c', '#0f766e', '#1d5fa8', '#7c4dcc', '#8a5a00'];

export const colorVariables: Record<string, string> = {
  '--board-column-background': '#d9d3ca',
  '--current-status-background': '#ffd84d',
  '--current-status-line': '#8a6400',
  ...Object.fromEntries(
    Object.entries(STATUS_COLORS).flatMap(([category, { background, border, text, line }]) => [
      [`--status-${category}-background`, background],
      [`--status-${category}-border`, border],
      [`--status-${category}-text`, text],
      [`--status-${category}-line`, line],
    ]),
  ),
  ...Object.fromEntries(Object.entries(PRIORITY_COLORS).map(([priority, color]) => [`--priority-${priority}`, color])),
  ...Object.fromEntries(
    PERSON_COLORS.flatMap(({ background, text }, index) => [
      [`--person-${index}-background`, background],
      [`--person-${index}-text`, text],
    ]),
  ),
  ...Object.fromEntries(ITEM_TYPE_COLORS.map((color, index) => [`--item-type-${index}`, color])),
};

function indexFromName(name: string, count: number) {
  const sum = Array.from(name).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return sum % count;
}

export function statusColors(category: StatusCategory) {
  return {
    background: `var(--status-${category}-background)`,
    borderColor: `var(--status-${category}-border)`,
    color: `var(--status-${category}-text)`,
  };
}

export function statusLineColor(category: StatusCategory) {
  return `var(--status-${category}-line)`;
}

export function priorityColor(priority: Priority) {
  return `var(--priority-${priority})`;
}

export function personColors(username: string) {
  const index = indexFromName(username, PERSON_COLORS.length);
  return { background: `var(--person-${index}-background)`, color: `var(--person-${index}-text)` };
}

export function itemTypeColor(typeName: string) {
  return `var(--item-type-${indexFromName(typeName, ITEM_TYPE_COLORS.length)})`;
}
