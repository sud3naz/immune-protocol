const paths = {
  lab: "M4 6H20M4 12H20M4 18H20 M9 4V8 M15 10V14 M8 16V20",
  models: "M12 2L21 7V17L12 22 3 17V7Z M3 7L12 12 21 7M12 12V22",
  arena: "M5 3H19V9A7 7 0 0 1 5 9Z M5 5H2V8Q2 11 6 11 M19 5H22V8Q22 11 18 11M12 16V21M8 21H16",
  rank: "M3 20V11H9V20M9 20V4H15V20M15 20V14H21V20H3",
  proof: "M12 2L20 5V11Q20 18 12 22Q4 18 4 11V5Z M8 11L11 14 16 9",
  developers: "M8 6L2 12 8 18 M16 6L22 12 16 18 M14 3L10 21",
  mcp: "M7 8H17V12A5 5 0 0 1 7 12V8M9 8V3M15 8V3M12 17V22",
  records: "M4 3H15L20 8V21H4Z M8 11H16 M8 15H14",
  archive: "M3 4H21V8H3Z M5 8V20H19V8 M10 12H14",
};
export const icon = (id) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="' +
  (paths[id] || paths.records) +
  '"/></svg>';
