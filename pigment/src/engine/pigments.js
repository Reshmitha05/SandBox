// The paints you can pour. `basic` pigments are free from the start; the rest are bought.
export const PIGMENTS = [
  { id: 'crimson', name: 'Crimson', hex: '#d0204a', basic: true, price: 15 },
  { id: 'yellow', name: 'Yellow', hex: '#f5c518', basic: true, price: 15 },
  { id: 'blue', name: 'Blue', hex: '#1f3fa8', basic: true, price: 15 },
  { id: 'white', name: 'White', hex: '#f4f1ea', basic: true, price: 9 },
  { id: 'black', name: 'Black', hex: '#1b1b1b', basic: true, price: 9 },
  { id: 'cyan', name: 'Cyan', hex: '#00a6c8', cost: 120, price: 42, unlock: 200 },
  { id: 'viridian', name: 'Viridian', hex: '#008f6b', cost: 150, price: 48, unlock: 280 },
  { id: 'violet', name: 'Violet', hex: '#6a2c91', cost: 180, price: 54, unlock: 350 },
  { id: 'hotpink', name: 'Hot pink', hex: '#ff2bb0', cost: 260, price: 72, unlock: 500 },
  { id: 'ochre', name: 'Ochre', hex: '#c58a1b', cost: 320, price: 78, unlock: 650 }
];
export const PIGMENT_BY_ID = Object.fromEntries(PIGMENTS.map(p => [p.id, p]));
export const BASIC_IDS = PIGMENTS.filter(p => p.basic).map(p => p.id);
