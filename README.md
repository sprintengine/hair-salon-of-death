# Hair Salon of Death

A very silly 3D hairdressing game for the browser, made with three.js.

Customers walk in off the street and sit down to wait. Call one over, and they
will tell you what they want and show you a photo of it. Then you pick up the
scissors or the trimmer, and it is entirely up to you what happens next.

Good haircuts build your reputation, which brings more customers who pay higher
prices. Bad haircuts bring screaming. Everybody you have ever cut goes on the
Wall of Victims, and afterwards they walk past your window with the hair that
you gave them.

## Play it

You need Node.js 22 or newer.

```
npm install
npm run dev
```

Then open the address that it prints.

## Controls

| What you want to do | How to do it |
| --- | --- |
| Go over to a customer | Click on them |
| Cut or shave | Hold the mouse button on their hair |
| Turn the chair | Drag beside their head, scroll, or press A and D |
| Look from above | Drag up and down beside their head, or press W and S |
| Change tool | Click on it, or press 1 for scissors and 2 for the trimmer |
| Show them the result | Press "Ta-da!" |

It works with touch as well.

## How it is put together

- `src/hairPaths.js` works out how every strand of hair falls.
- `src/hair.js` draws the hair and cuts it.
- `src/styles.js` holds the haircuts that people ask for, and scores the results.
- `src/reputation.js` turns reputation into prices and customers.
- `src/person.js`, `src/salon.js` and `src/tools.js` build what you see.
- `src/audio.js` plays the sounds in `src/sounds`, which are all in the public domain.
- `src/main.js` runs the game.

`npm test` checks the scoring and the reputation rules.
