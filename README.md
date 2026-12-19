# Tulips for Muggu

A one-page surprise in vanilla JavaScript with Vite and Three.js.
The camera opens on twelve pink tulips. The paper gathers first, the flowers
glide into place, the bow ties and the petals open. The title and controls
appear together. The note follows two seconds later.

## Run locally

Use Node.js 22 LTS with npm. From the folder containing package.json run

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Use the same Wi-Fi network and run
`npm run dev -- --host` on a trusted network to preview on a phone.
Open the network URL printed by Vite on the phone. Stop the server with Ctrl+C.

## Personalize

Edit **src/config.js** and save. Vite refreshes the page.

- Change `introText`, `titleText` and `bottomMessage`. The last word of the title
  is set in large italic type. The first sentence of the note gets its own line.
- Keep at least one short phrase in `petalMessages`. Each phrase fills the petal
  surfaces and appears in larger floating letters under the bouquet.
- Use six-digit hex values in `colours`. Each tulip, ribbon, paper and foliage
  gradient has three stops from shadow through midtone to highlight.
- Adjust the millisecond values under `timings`. Keep the three stage boundaries
  in ascending order between 0 and 1. The reduced-motion overrides are below them.

## Production build

```sh
npm run build
npm run preview
```

Vite writes the static site to `dist/`. The preview command serves that folder
for a final local check. The fonts are Cormorant Garamond and DM Sans from
Google Fonts, bundled via Fontsource. All other visuals are procedural.

## Share with Vercel

1. Commit the source files, including the generated package-lock.json, to a
   Git repository. Keep node_modules and dist out of the repository.
2. Sign in at [Vercel](https://vercel.com/new), import the repository and
   choose its project root. Use the Vite preset, build command `npm run build`
   and output directory `dist`. No environment variables are needed.
3. Deploy. Open the production URL on your phone in a private tab to check
   access before sending it. A public URL makes the messages visible to anyone
   who can access it.

See [Vite static deployment](https://vite.dev/guide/static-deploy.html) and
[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).

## Interaction and checks

- At 390 x 844 check the introduction, then watch for a 7.3-second assembly.
  The card and title have their own layout rows. Zoom stays inside the stage.
- Drag to turn, pinch or scroll to zoom, and use two fingers or a right-button
  drag to pan. Let go for 3.8 seconds to resume the slow, reversing orbit.
- Turn the flowers around to check that the lettering remains upright.
  Replay restores the home pose, timing, first phrase and hidden note.
- Try landscape and desktop widths, then enable reduced motion. Expect a
  shorter introduction, a still bouquet and manual camera control.
- WebGL 2 renders one indexed mesh with a DPR cap of 2. Two slow samples
  switch to a coarse index buffer, fewer particles and a lower pixel ratio.
  Browsers without WebGL 2 use a software renderer capped at 32 fps.
