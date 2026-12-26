# Friends server

**Hexstead comes with the address of a running server (`SERVER` in `app/hub.js`), so players have nothing to set up.** This page is for running your own.

Shows who of your friends is online and passes invites on, so that nobody has to send codes around. With your own server, one person sets it up once; everyone else gets its address with the friend code.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/txkasugiNQ/Hexstead/tree/main/server)

1. Click the button, sign in to Cloudflare (a free account is enough) and connect GitHub when asked. Keep the suggested settings and deploy.
2. Cloudflare shows the address, something like `hexstead-friends.yourname.workers.dev`. Opened in a browser, it answers "The Hexstead friends server is running."
3. In Hexstead: Settings, Friends list, enter the address, Save. Your friend code is then under Friends.

Connecting the whole repository in Cloudflare (Workers & Pages, Create, import a repository) works too: `wrangler.jsonc` in the main folder points to this server, and every push to `main` updates it.

With Node.js instead of the button: `npm install`, `npx wrangler login`, `npx wrangler deploy` in this folder.

## What it does and does not know

- While Hexstead is open, the server knows your name, the addresses on your friends list and your internet address. It writes nothing to disk; when everyone is offline it knows nothing.
- Invites pass through it, and they hold the internet address of a computer. Only two people who have each other on their list can send each other anything.
- Moves, cards and results never go there. The game runs directly between the computers.
- Every copy of the game has a secret key in its progress file. Whoever has that file can appear as you, so do not pass on an exported progress file.

## Checking a change

`npm install` and `npx wrangler dev --port 8787` here, then in the main folder `node tools/hub-test.js` and `HUB=127.0.0.1:8787 node tools/friends-test.js list`.
