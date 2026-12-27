// Everything you are likely to rename or re-tune lives here.
globalThis.PUF = globalThis.PUF || {};

PUF.config = {
  brand: 'Blufferfish',                 // site name, shown in the header and on the felt
  server: '',                           // leave empty when the game server also serves this site. Otherwise 'https://your-server.com/'
  maxSeats: 8,
  blinds: [[5, 10], [10, 20], [25, 50], [50, 100], [100, 200]],
  // buy-ins are counted in big blinds, so they work at every stake
  buyIns: [
    { bb: 20, label: 'Short', note: 'Fast, lots of all-ins' },
    { bb: 50, label: 'Medium', note: 'A bit of everything' },
    { bb: 100, label: 'Standard', note: 'The usual cash game' },
    { bb: 200, label: 'Deep', note: 'Big pots, hard choices' },
  ],
  timers: [[0, 'No limit'], [15, '15 sec'], [25, '25 sec'], [40, '40 sec']],
};

// The regulars. loose, aggro and bluff (0 to 1) drive the demo bots AND the meters on the home page.
PUF.bots = [
  { id: 'puffer', name: 'Puffer', tag: 'The bluffer', line: 'Puffs up when it bets. Sometimes it has the cards.', loose: .52, aggro: .66, bluff: .42, color: '#ffcb45' },
  { id: 'shark',  name: 'Shark',  tag: 'The hunter', line: 'Plays good hands and bets them hard.', loose: .32, aggro: .82, bluff: .24, color: '#8fb4c4' },
  { id: 'crab',   name: 'Crab',   tag: 'The rock', line: 'Folds nearly everything. Worry when it doesn’t.', loose: .14, aggro: .42, bluff: .05, color: '#f2644c' },
  { id: 'whale',  name: 'Whale',  tag: 'The big spender', line: 'Loves a pot. Any pot.', loose: .82, aggro: .56, bluff: .3, color: '#4b86d6' },
  { id: 'guppy',  name: 'Guppy',  tag: 'The caller', line: 'Just wants to see what you have.', loose: .8, aggro: .1, bluff: .03, color: '#ff9a4d' },
  { id: 'eel',    name: 'Eel',    tag: 'The maniac', line: 'Raises first, looks at its cards later.', loose: .74, aggro: .92, bluff: .62, color: '#7cc46a' },
  { id: 'turtle', name: 'Turtle', tag: 'The patient one', line: 'Slow, careful, hard to push around.', loose: .3, aggro: .3, bluff: .08, color: '#3fb79a' },
];

PUF.avatars = [
  { id: 'diver', name: 'Diver' }, { id: 'penguin', name: 'Penguin' }, { id: 'jelly', name: 'Jelly' },
  { id: 'star', name: 'Starfish' }, { id: 'seal', name: 'Seal' },
];
