// distinct outer glow colors cycled per class so classes are never confused with each other,
// used consistently in the class editor cards and the generated-timetable tabs.
export const CLASS_GLOW_COLORS = ['#2FE3C6', '#8B6BF2', '#F2B84B', '#F2597F', '#4FA3F7', '#6BE28B', '#F2836B', '#C77DFF'];

export function glowColorFor(index) {
  return CLASS_GLOW_COLORS[index % CLASS_GLOW_COLORS.length];
}

// Lab View colours - same 6 colours used in the Lab View Excel download
// (backend/utils/exporters.js LAB_CLASS_COLORS), so a class is the same
// colour on screen and in the downloaded workbook. Cycles for >6 classes.
export const LAB_CLASS_COLORS = [
  { name: 'Red', bg: '#E05252', fg: '#FFFFFF' },
  { name: 'Yellow', bg: '#F1C40F', fg: '#3B2F00' },
  { name: 'Pink', bg: '#FF6FA5', fg: '#FFFFFF' },
  { name: 'Purple', bg: '#9B59B6', fg: '#FFFFFF' },
  { name: 'Green', bg: '#27AE60', fg: '#FFFFFF' },
  { name: 'Blue', bg: '#3498DB', fg: '#FFFFFF' },
];

export function labColorFor(index) {
  return LAB_CLASS_COLORS[index % LAB_CLASS_COLORS.length];
}

// Same colour every time this class is shown, anywhere - keyed by the
// class's position in the FULL class list (config.classes), not by which
// classes happen to be selected/visible right now.
export function labColorForClass(config, className) {
  const idx = config.classes.findIndex(c => c.name === className);
  return labColorFor(idx === -1 ? 0 : idx);
}

// The classes that actually appear in one lab room's grid, in config.classes
// order, for that room's colour-key legend.
export function classesInLabRoom(config, labGrid, room) {
  if (!labGrid?.[room]) return [];
  const names = new Set();
  Object.values(labGrid[room]).forEach(dayCells => {
    (dayCells || []).forEach(cell => { if (cell) names.add(cell.cls); });
  });
  return config.classes.filter(c => names.has(c.name));
}
