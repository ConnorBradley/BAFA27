# FLAG27 notifications

The small server that buzzes a mate's phone when you challenge them or ask to be friends. It runs on a free Cloudflare account, with no card.

It checks who is asking, then looks in the game's database, as them, to see that the challenge or request is really there. It makes its own signing key the first time it runs, so there is nothing secret to set up.

To put it live by hand: `npm install`, then `npx wrangler deploy`. Put the address it prints in the app's settings as `push`.
