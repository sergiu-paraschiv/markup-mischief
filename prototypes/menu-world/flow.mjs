/** Draws docs/menu-ux/flow.png: how the menus lead to each other */
const boxes = {
  start: [20, 40, 190, 'Page opens', '', '#fff'],
  login: [
    20,
    180,
    190,
    'Jetty: Login',
    'Register is a second side of the same sign',
    '#d9b49a',
  ],
  main: [
    330,
    180,
    230,
    'Beach: main menu',
    'Continue, other mode, Map, Settings, Profile, Log out',
    '#efbd89',
  ],
  level: [330, 20, 230, 'Level', 'Pause menu and win menu as today', '#b9d8b4'],
  map: [690, 100, 220, 'Hill: Map', 'HTML / CSS, 50 levels each', '#efbd89'],
  settings: [
    250,
    350,
    200,
    'Hold, left: Settings',
    'Character, font, story / minimal',
    '#efbd89',
  ],
  profile: [
    560,
    350,
    220,
    'Hold, right: Profile',
    'Progress, treasure, log out',
    '#efbd89',
  ],
  confirm: [860, 350, 170, 'Start over?', 'Cancel is preselected', '#d9b49a'],
};
// Points of the line, its text, where the text is, arrows on both ends
const lines = [
  [
    [
      [115, 100],
      [115, 180],
    ],
    'logged out',
    [122, 145],
    false,
  ],
  [
    [
      [210, 70],
      [270, 70],
      [270, 200],
      [330, 200],
    ],
    'logged in',
    [212, 60],
    false,
  ],
  [
    [
      [210, 235],
      [330, 235],
    ],
    'log in / log out',
    [222, 255],
    true,
  ],
  [
    [
      [445, 180],
      [445, 78],
    ],
    '1 click',
    [453, 134],
    true,
  ],
  [
    [
      [560, 215],
      [690, 150],
    ],
    '',
    [0, 0],
    true,
  ],
  [
    [
      [690, 115],
      [560, 60],
    ],
    '1 click',
    [630, 80],
    true,
  ],
  [
    [
      [400, 255],
      [360, 350],
    ],
    '',
    [0, 0],
    true,
  ],
  [
    [
      [500, 255],
      [620, 350],
    ],
    '',
    [0, 0],
    true,
  ],
  [
    [
      [780, 385],
      [860, 385],
    ],
    'reset',
    [800, 375],
    true,
  ],
  [
    [
      [90, 255],
      [90, 390],
      [250, 390],
    ],
    'only settings',
    [98, 380],
    true,
  ],
];
const wrap = (text, length) =>
  text.split(' ').reduce((all, word) => {
    const last = all[all.length - 1];
    if (last && `${last} ${word}`.length <= length)
      all[all.length - 1] += ` ${word}`;
    else all.push(word);
    return all;
  }, []);
export const flow = `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="450" font-family="sans-serif" font-size="13" fill="#33323d">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#5b2832"/></marker></defs>
<rect width="1050" height="450" fill="#fbf6ee"/>
${lines.map(([points, text, [x, y], both]) => `<polyline points="${points.join(' ')}" fill="none" stroke="#5b2832" stroke-width="2" marker-end="url(#a)" ${both ? 'marker-start="url(#a)"' : ''}/><text x="${x}" y="${y}" fill="#5b2832">${text}</text>`).join('')}
${Object.values(boxes)
  .map(([x, y, width, title, text, color]) => {
    const rows = text ? wrap(text, width / 7) : [];
    return `<rect x="${x}" y="${y}" width="${width}" height="${rows.length ? 40 + rows.length * 17 : 60}" rx="6" fill="${color}" stroke="#33323d" stroke-width="2"/><text x="${x + 12}" y="${y + (rows.length ? 24 : 35)}" font-size="15" font-weight="bold">${title}</text>${rows.map((row, i) => `<text x="${x + 12}" y="${y + 44 + i * 17}">${row}</text>`).join('')}`;
  })
  .join('')}</svg>`;
