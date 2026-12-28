// [UI] Small original line icons (24×24, stroke = currentColor) for the HUD: top bar, panels, building kinds.
// ico("name") returns an inline <svg>; extra classes / size via the optional arguments.

const P: Record<string, string> = {
  // --- top bar
  crest: `<path d="M12 2.5l7.5 3v5.3c0 4.6-3.2 8.6-7.5 10.2-4.3-1.6-7.5-5.6-7.5-10.2V5.5z"/><path d="M7.5 15.5l4.5-6 4.5 6" /><path d="M9.5 15.5v-2.5h5v2.5"/><path d="M12 6.5v3"/>`,
  pause: `<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>`,
  play: `<path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor"/>`,
  people: `<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.5 2.7-5.5 5.5-5.5s5 2 5.5 5.5"/><circle cx="16.5" cy="9" r="2.4"/><path d="M15 13.6c.5-.1 1-.1 1.5-.1 2.4 0 4 1.7 4.4 4.8"/>`,
  mood: `<circle cx="12" cy="12" r="8.5"/><path d="M8.3 14.2c1.9 2.3 5.5 2.3 7.4 0"/><circle cx="9.2" cy="10" r=".9" fill="currentColor"/><circle cx="14.8" cy="10" r=".9" fill="currentColor"/>`,
  knowledge: `<path d="M12 6.5C10 5 7 4.6 3.8 5.2v12.6c3.2-.6 6.2-.2 8.2 1.3 2-1.5 5-1.9 8.2-1.3V5.2C17 4.6 14 5 12 6.5z"/><path d="M12 6.5v12.6"/>`,
  idea: `<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a5.8 5.8 0 0 0-3.5 10.4c.6.5 1 1.2 1 2v.6h5v-.6c0-.8.4-1.5 1-2A5.8 5.8 0 0 0 12 3.5z"/>`,
  superstition: `<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2.5v1.5M5 4.5l1 1.2M19 4.5l-1 1.2"/>`,
  food: `<path d="M4.5 12.5c0-3.8 3.4-6 7.5-6s7.5 2.2 7.5 6v1.5c0 .8-.7 1.5-1.5 1.5H6c-.8 0-1.5-.7-1.5-1.5z"/><path d="M9 9.2l1 2.3M12.2 8.6l.6 2.6M15.4 9.2l-.4 2.4"/><path d="M5.5 18.5h13"/>`,
  coins: `<ellipse cx="10" cy="7.5" rx="5.5" ry="2.5"/><path d="M4.5 7.5v4c0 1.4 2.5 2.5 5.5 2.5"/><ellipse cx="14.5" cy="14" rx="5.5" ry="2.5"/><path d="M9 14v3.5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V14"/>`,
  diversity: `<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><circle cx="12" cy="16.5" r="3"/><path d="M9.6 9.7l1.1 4.3M14.4 9.7l-1.1 4.3M10 8h4"/>`,
  zeitung: `<path d="M5 5h12v13.5a1.5 1.5 0 0 0 1.5 1.5H6.5A1.5 1.5 0 0 1 5 18.5z"/><path d="M17 9h2.5v9.5a1.5 1.5 0 0 1-3 0"/><path d="M8 8.5h6M8 11.5h6M8 14.5h4"/>`,
  berichte: `<path d="M7 4h10.5a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2H17v10a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2v0a2 2 0 0 1 2-2H7z"/><path d="M7 4a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2"/><path d="M10 10.5h4.5M10 13.5h4.5"/>`,
  chart: `<path d="M4 4.5v15h16"/><path d="M7 15l3.5-4 3 2.5L19 7"/><circle cx="19" cy="7" r="1.2" fill="currentColor"/>`,
  god: `<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>`,
  game: `<path d="M5 4.5h11l3.5 3.5v11.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1z"/><path d="M8 4.5v4.5h6.5V4.5"/><path d="M8 20v-6h8v6"/>`, // [Saves]
  follow: `<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>`,
  suche: `<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>`, // [Search]
  close: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,
  chronik: `<path d="M6 3.8h11.5v16.4H6a1.5 1.5 0 0 1-1.5-1.5V5.3A1.5 1.5 0 0 1 6 3.8z"/><path d="M4.5 17.2A1.5 1.5 0 0 1 6 15.7h11.5"/><path d="M8.5 7.5h6M8.5 10.5h4"/>`,
  back: `<path d="M14.5 6l-6 6 6 6"/>`,
  chevron: `<path d="M7 10l5 5 5-5"/>`,
  map: `<path d="M3.5 6.5l5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>`,
  heart: `<path d="M12 19.5s-7.5-4.6-7.5-9.6A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 2.5c0 5-7.5 9.6-7.5 9.6z"/>`,
  // --- building kinds
  house: `<path d="M3.5 11.5L12 4.5l8.5 7"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/><path d="M15.5 6.8V4.5h2v4"/>`,
  church: `<path d="M12 2.5v4M10.3 4.2h3.4"/><path d="M8.5 11l3.5-4.5 3.5 4.5v9h-7z"/><path d="M8.5 13H4.5v7h4M15.5 13h4v7h-4"/><path d="M11 20v-3a1 1 0 0 1 2 0v3"/>`,
  tavern: `<path d="M6 7.5h9v11a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 6 18.5z"/><path d="M15 10h2.2a1.8 1.8 0 0 1 1.8 1.8v1.4a1.8 1.8 0 0 1-1.8 1.8H15"/><path d="M6 7.5c0-2 1.6-3 3-2.6.6-1.2 2.4-1.5 3.4-.4 1.4-.5 2.6.6 2.6 3"/><path d="M9 11v6M12 11v6"/>`,
  market: `<path d="M3.5 9.5L5.5 4.5h13l2 5"/><path d="M3.5 9.5c0 1.5 1.1 2.3 2.4 2.3s2.4-.8 2.4-2.3c0 1.5 1.1 2.3 2.4 2.3S13 11 13 9.5c0 1.5 1.1 2.3 2.4 2.3s2.4-.8 2.4-2.3c0 1.5.9 2.3 2.2 2.3"/><path d="M5.5 12v7.5h13V12"/><path d="M9.5 19.5v-4h5v4"/>`,
  farm: `<path d="M12 20.5V8"/><path d="M12 8c-2.5 0-3.5-2-3.5-4 2.5 0 3.5 2 3.5 4zM12 8c2.5 0 3.5-2 3.5-4-2.5 0-3.5 2-3.5 4z"/><path d="M12 13c-2.5 0-3.5-2-3.5-4 2.5 0 3.5 2 3.5 4zM12 13c2.5 0 3.5-2 3.5-4-2.5 0-3.5 2-3.5 4z"/><path d="M12 18c-2.5 0-3.5-2-3.5-4 2.5 0 3.5 2 3.5 4zM12 18c2.5 0 3.5-2 3.5-4-2.5 0-3.5 2-3.5 4z"/>`,
  mill: `<path d="M8.5 20.5l1.5-9h4l1.5 9z"/><circle cx="12" cy="9" r="1.2"/><path d="M12 9L6 3.5M12 9l5.5-5.5M12 9l-6 5.5M12 9l6 5.5"/>`,
  bakery: `<path d="M4 15c0-4.4 3.6-8 8-8s8 3.6 8 8v1.5H4z"/><path d="M8.5 9.3l1.2 3M12 8.4v3.2M15.5 9.3l-1.2 3"/><path d="M3 19.5h18"/>`,
  smithy: `<path d="M4 8.5h11.5c0 2.5 2 3.5 4.5 3.5v1.5h-6.5c-1 0-1.5.7-1.5 1.5v1.5h2.5v3h-9v-3H8V15c0-1.8-1.5-3.3-4-3.5z"/>`,
  woodcutter: `<path d="M14.5 4.5l5 5-2 2-5-5z"/><path d="M13.5 8.5l-9 9 2 2 9-9"/><path d="M15 3.5c1.5-.5 3.5 0 5 1.5s2 3.5 1.5 5"/>`,
  well: `<path d="M5 10.5h14l-1.5-4.5h-11z"/><path d="M7 10.5v9M17 10.5v9"/><path d="M5.5 14.5h13v5h-13z"/><path d="M12 10.5v2.5"/>`,
  school: `<path d="M12 7C10 5.5 7 5.1 3.8 5.7v12.6c3.2-.6 6.2-.2 8.2 1.3 2-1.5 5-1.9 8.2-1.3V5.7C17 5.1 14 5.5 12 7z"/><path d="M12 7v12.6M6.5 9.5c1.4-.1 2.6.1 3.5.6M6.5 12.5c1.4-.1 2.6.1 3.5.6"/>`,
  graveyard: `<path d="M12 3.5v17M7.5 8h9"/><path d="M4.5 20.5h15"/>`,
  mine: `<path d="M4.5 10c3-4.5 12-4.5 15 0"/><path d="M12 7v13.5"/><path d="M3.5 20.5h17"/>`,
  kiln: `<path d="M3.5 19.5c0-5.5 3.8-9 8.5-9s8.5 3.5 8.5 9z"/><path d="M12 10.5c-1-1.5.5-2.5 0-4.5 1.8 1 2.3 2.7 1.2 4.5M10.5 4c.6-.8.4-1.6 0-2.5"/>`,
  smelter: `<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 3-5.4 3.4-9.4 1.8 1.2 2.6 3 2.6 4.6 1-1 1.4-2.2 1.3-3.6 2.4 1.6 4.7 4.6 4.7 8.4 0 3.2-2.4 5.6-6 5.6z"/><path d="M12 21c-1.5 0-2.5-1-2.5-2.4 0-1.6 1.5-2.4 2.5-4 1 1.6 2.5 2.4 2.5 4 0 1.4-1 2.4-2.5 2.4z"/>`,
  altar: `<path d="M4 20.5h16M6 20.5v-3h12v3M8 17.5V12h8v5.5"/><path d="M12 9.5c-1-1-1-2.2 0-3.5 1 1.3 1 2.5 0 3.5z"/><path d="M12 9.5v2.5"/>`, // [Being]
  kollegium: `<path d="M8.5 20.5V9.5h7v11"/><path d="M7.5 9.5L12 3.5l4.5 6"/><path d="M11 20.5v-3h2v3M11.2 12.5h1.6"/><path d="M4 16c1.5-.8 3-.8 4.5 0M15.5 17.5c1.5-.8 3-.8 4.5 0"/>`, // [Guilds] tower in the mist
  baustelle: `<path d="M6 20.5V3.5l13 3"/><path d="M6 6.5l13 0M6 10l4-3.5M6 13.5l4-7M6 17l4-10.5"/><path d="M17 6.5v4.5M15.5 11h3v2.5h-3z"/><path d="M3.5 20.5h17"/>`,
  brickworks: `<path d="M3.5 7.5h8v4h-8zM12.5 7.5h8v4h-8zM8 12.5h8v4H8zM3.5 12.5H7v4H3.5zM17 12.5h3.5v4H17zM3.5 17.5h8v3h-8zM12.5 17.5h8v3h-8z"/>`,
  limekiln: `<path d="M7 20.5l1-11h8l1 11z"/><path d="M6 9.5h12"/><path d="M10.5 20.5v-3a1.5 1.5 0 0 1 3 0v3"/><path d="M10 7c-.8-1.2.4-2-.2-3.5M14 7c-.8-1.2.4-2-.2-3.5"/>`,
  glassworks: `<path d="M8.5 3.5h7M10 3.5v4.2c-2.5 1-4 3.4-4 6.3a6 6 0 0 0 12 0c0-2.9-1.5-5.3-4-6.3V3.5"/><path d="M8 14.5c1.3.8 2.7.8 4 0s2.7-.8 4 0"/>`,
};

export function ico(name: string, cls = "", size = 18): string {
  const p = P[name] ?? P.crest!;
  return `<svg class="ico${cls ? " " + cls : ""}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
export const hasIcon = (name: string) => name in P;
