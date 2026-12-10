// What customers say at the counter. Picked from the order's seed, so the same customer always says the same thing.
const KNOWN = [
  'Same as last time, please!', 'Got a wall that needs this one.', 'My mum swears by this shade.', 'Quick one today, I hope.',
  'This will look great on the door.', 'I have a whole fence to do.', 'Perfect weather for painting.', 'Back again! You know the one.'
];
const NEW = [
  'I saw this colour in a dream. Can you make it?', 'No idea what it is called. Can you work it out?', 'Never seen it in a shop. Surprise me?',
  'Try your Lab on this one!', 'Something new. I trust you.', 'A friend described this to me. Good luck!'
];
const LEGENDARY = ['I have travelled far for this shade.', 'They say only a true colourist can mix this.', 'The old stories mention this colour.'];
const PRIMARY = ['Just the plain stuff, thanks.', 'Straight from the tin, please.'];

export function sayFor(order, known) {
  const pool = order.legendary ? LEGENDARY : order.kind === 'primary' ? PRIMARY : known ? KNOWN : NEW;
  return pool[Math.abs(order.seed | 0) % pool.length];
}
