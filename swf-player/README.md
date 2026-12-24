# Flashback Player

A single page for downloading and playing Flash (.swf) files. Playback uses [Ruffle](https://ruffle.rs).

    npm install
    npm run dev      # http://localhost:3000

- `npm run build && npm start` runs the production version. `npm test` checks the SWF reader and address rules.
- `npm run assets` runs automatically first. It copies Ruffle and the sample games into `public/`, and writes the Neopets stand-ins.
- Every SWF in `../sample-swf-files` is offered as a sample, titled after its file name. Restart `npm run dev`, or build again, after changing that folder.
- Files you add live only in the open page: they are not uploaded or stored, and a refresh clears them. "Save SWF to computer" is the way to keep one.

## Neopets games

These games wait on their first frame for two helper movies: `bios.swf`, which browsers block, and
`include_movie.swf`, which Neopets has removed. `scripts/build-compat.mjs` writes small replacements, and
`lib/ruffle.ts` points the old addresses at them. The original SWF is never changed, and scores are not sent anywhere.
The replacements cover what `chia-bomber.swf` and `ice-cream-factory.swf` use; other games may call helper functions that are not there yet.

## Downloader

`/api/download` fetches a SWF on the server, because most sites don't allow browsers to read their files directly.
It refuses private network addresses, anything that isn't a SWF, and files over 64 MB.
Each visitor can start 10 downloads a minute and run 2 at once; everyone together, 120 a minute and 8 at once.

The counts are kept in memory, so on hosts that run several copies of the app (Vercel, for example) each copy counts
separately. For a strict limit there, also add a rule for `/api/download` in the host's firewall. Visitors are told apart
by the last `X-Forwarded-For` address, which suits one proxy in front of the app; behind two (such as Cloudflare in front
of another proxy), adjust `visitorFrom` in `lib/rate-limit.ts`.

## Hosting

Set `swf-player` as the project's root folder. The build also reads `../sample-swf-files`, so the host needs access to
the whole repository (on Vercel, keep "Include files outside the root directory in the Build Step" on).
