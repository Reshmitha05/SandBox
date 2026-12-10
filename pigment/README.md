# Pigment & Co.

**A pixel-art paint shop game.** Customers order litres of a colour. You pour real-feeling paints to the marks, discover new recipes in the lab, and work off the loan on your shop.

<p align="center">
  <img src="docs/02-counter.png" alt="Pigment & Co.: mixing a customer's order at the counter" width="720">
</p>

**Play it:** *(add your itch.io link here)* · works in any modern browser, on desktop and phone.

## How it plays

- **Serve the line.** Customers queue up and you serve whoever is at the front: pour each pigment up to its mark, or turn them away to move on. Paint comes out of your stock, so you restock with coins.
- **Discover recipes in the lab.** A *new* colour has no recipe yet. The lab is a test dish: work one out before the customer reaches the front, or just experiment to discover colours on your own. Save a recipe once it matches at 85% or better.
- **Accuracy pays.** You earn a multiple of the paint's cost: 1.0x at a 70% match, 1.2x at 85%, 1.6x at 95%, 2x at 100%. Your saved recipe is your best attempt, so go back and refine it. Customers refuse mixes below 70%.
- **Customer rarity.** Common, uncommon, rare, epic and legendary customers pay a bonus on top (1x to 2x). Legendary customers ask for famous colours that need 93% or better.
- **Mix like real paint.** Blue and yellow make green, red and yellow make orange, white lightens, black darkens.
- **Overshoot is lost.** Pour too much and the mix drifts off colour, and the extra litres are lost. Extra paint you make on purpose goes on the shelf, and you can take paint from a shelf tin when pouring a later order.
- **Grow the shop.** A colour lens for lab hints (four levels), a helper with their own line who mixes your known recipes, faster helper upgrades, more shelf space, and new pigments for fancier colours.
- **Pay off the loan.** You took over the shop with a 5,000 coin loan. No interest and no deadline. When it's cleared you can finish the game, or keep going to find every colour, with most customers then asking for colours you haven't found.
- **Collect.** 250 named colours grouped into families. Tap any found colour to see your recipe.
- **Never stuck.** If you run out of paint and coins, a supplier drops off a care package.

<p align="center">
  <img src="docs/05-book.png" alt="The colour book" width="420">
  <img src="docs/07-mobile.png" alt="Pigment & Co. on a phone" width="190">
</p>

## Accessibility

Colour is the whole game, so every swatch also has a name, and known colours show their names. Everything works with a keyboard, controls have labels, text meets WCAG AA contrast (checked with axe on every screen, 0 issues), and reduced-motion is respected.

## How the colour mixing works

Averaging RGB gives wrong results (blue plus yellow comes out grey). The game mixes with the Kubelka-Munk model through [Spectral.js](https://github.com/rvanwijnen/spectral.js), so paints behave like paints. Closeness is measured in the perceptual OKLab colour space.

Every colour in the book was checked by a script (`npm run gen:colors`) against a real, mixable recipe, so no order is impossible. The tests re-check this for all 250 colours.

## Run it

```bash
npm install
npm run dev      # play locally
npm test         # unit tests (mixing, scoring, orders, every colour is reachable)
npm run build    # static game in dist/ (relative paths, works from any folder)
```

### Publish on itch.io

`npm run build`, then zip the **contents** of `dist/` (so `index.html` is at the top of the zip) and upload it as an HTML game with "This file will be played in the browser" ticked.

## Built with

Vanilla JavaScript and Vite, no framework. Sounds are synthesized with the Web Audio API, so there are no audio files. Built with help from Claude, which I used to plan the design, write and test code, and run accessibility checks.

## Credits

- Colour names: [color-name-list](https://github.com/meodai/color-name-list) by David Aerne (MIT).
- Paint mixing: [Spectral.js](https://github.com/rvanwijnen/spectral.js) by Ronald van Wijnen (MIT).
- Fonts: Jersey 10 and Jersey 15 by The Soft Type Project Authors (SIL Open Font License), bundled via Fontsource.
- Art: all sprites (customers, coin, bottles, bucket, icons, shop) are drawn in code in `src/ui/art.js`.

See `THIRD_PARTY_LICENSES.txt`. Game code is all rights reserved (see `LICENSE`).
