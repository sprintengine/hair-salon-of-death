# Hair Salon of Death

A very silly 3D hairdressing game for the browser, made with three.js.

Customers walk in off the street and sit down to wait. Call one over, and they
will tell you what they want and show you a photo of it. Then you pick up the
scissors or the trimmer, and it is entirely up to you what happens next.

Some men come in for a close shave with a razor, and that takes a steady hand. If
you go too fast, you cut them, and the blood runs down their neck. If you slip on
the throat, their next review comes from beyond the grave.

The shop is open from 9 to 5, which takes five minutes. Good haircuts build your
reputation, which brings more customers who pay higher prices. Bad haircuts
bring screaming. Everybody posts about you on Hairbook, with photos, and new
customers have often read it. Afterwards your victims walk past your window
with the hair that you gave them.

Up to four friends can share a shop. Everybody has their own chair and picks
customers from the same waiting room. The money and the reputation belong to
all of you, so choose your friends carefully.

## Play it

You need Node.js 22 or newer.

```
npm install
npm run build
npm start
```

Then open http://127.0.0.1:8793. To play with friends, press "Work with
friends", and then press the yellow code to get a link that you can send them.

That is one small Node program, which serves the game and runs the shared
shops. To put it on another machine, use the `Dockerfile`:

```
docker build -t hair-salon-of-death .
docker run -p 8080:8080 hair-salon-of-death
```

`PORT` and `HOST` choose where it listens, and `ROOMS` is how many shared shops
may be open at once, which is 20 unless you say otherwise. Shared shops live in
the server's memory. They close for good when the server restarts, or an hour
after the last person leaves. When you play alone, no server is involved, and
your shop is saved in your browser.

### On Cloudflare

The game also runs on Cloudflare Workers, with no server to look after:

```
npm run build
npx wrangler deploy
```

`wrangler.jsonc` holds the settings, and `cloudflare.js` does what `server.js`
does elsewhere. Every shared shop is a Durable Object of its own. It saves its
money, reputation and posts, but not the day. If everybody leaves for a few
minutes, or you deploy an update, the shop opens again at 9 o'clock. Somebody who
does nothing for 20 minutes is asked to leave, so that a forgotten tab costs
nothing.

While you work on the game, run `npm run dev` beside `npm start`.

## Controls

| What you want to do | How to do it |
| --- | --- |
| Go over to a customer | Click on them |
| Cut or shave | Hold the mouse button on their hair |
| Shave a beard | Hold the mouse button on the foam and drag slowly. Lift the razor before your hand starts to shake |
| Turn the chair | Drag beside their head, scroll, or press A and D |
| Look from above | Drag up and down beside their head, or press W and S |
| Change tool | Click on it, or press 1 for scissors and 2 for the trimmer |
| Show them the result | Press "Ta-da!" |

It works with touch as well.

## How it is put together

- `src/room.js` runs the shop: the customers, the day, the money and the
  barbers. It runs in the browser when you play alone, and in `server.js` when
  you play with friends.
- `src/door.js` lets people into a shared shop. `server.js` and `cloudflare.js`
  both use it.
- `src/look.js` makes a whole person from one number, so the server only has to
  send that number and the length of each strand of hair.
- `src/hairPaths.js` works out how every strand of hair falls.
- `src/styles.js` holds the haircuts that people ask for, and scores the results.
- `src/beard.js` knows where a beard grows, what a razor does to it, and which way
  blood runs. `src/whiskers.js` draws all of that.
- `src/reputation.js` turns reputation into prices and customers.
- `src/lines.js` holds everything that people say and post.
- `src/hair.js`, `src/person.js`, `src/salon.js` and `src/tools.js` draw it all.
- `src/textures.js` works out the wool, clay, wood and felt that everything is
  made of. There are no image files.
- `src/lens.js` films the shop like a small model set, with soft shadows in the
  corners and a blurred background. It turns parts of itself off when a device
  is too slow.
- `src/hairbook.js` and `src/photos.js` make Hairbook and its photos.
- `src/audio.js` plays the sounds in `src/sounds`, which are all in the public domain.
- `src/main.js` shows what the room says, and passes on what you do.

`npm test` checks the scoring, the day and the shared shop.
