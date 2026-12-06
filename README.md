# Infinite carousel

An infinite image carousel in React. Every photo keeps its aspect ratio at one row height, the row
loops in both directions, and it stays fast with 12, 1,000 or 10,000 photos. Photos come from
[Picsum](https://picsum.photos).

```
npm install
npm run dev          # http://localhost:5173
npm run dev -- --host  # also on your network, to try it on a phone
```

Node 22 or newer.

## Using it

- **Mouse:** drag the strip. Release fast and it carries on; every gesture comes to rest with a photo centered.
- **Touch and trackpad:** native scrolling, then it settles on the nearest photo.
- **Mouse wheel:** one notch moves to the next photo.
- **Keyboard:** focus the strip, then use ← and →.

The stats line under the gallery shows how many tiles are in the DOM, the preload hit rate and how
long tiles stayed blank while scrolling.

## Scripts

| Script                  | What it does                                                                  |
| ----------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`           | Vite dev server                                                               |
| `npm run build`         | Type-check, then production build into `dist/`                                |
| `npm test`              | Jest                                                                          |
| `npm run test:watch`    | Jest in watch mode, for the test-first loop                                   |
| `npm run test:coverage` | Jest with coverage; fails below 100% statements, branches, functions or lines |
| `npm run lint`          | ESLint: typescript-eslint strict type-checked, React hooks rules              |
| `npm run check`         | Lint, coverage and build, in that order                                       |

## Layout

```
src/
  app/                 the demo page shell
  components/          demo components: Gallery/, Stats/
  hooks/               demo hooks: usePhotos
  services/            the Picsum API: fetching and validation
  utils/               formatting and dataset sizes
  styles/              global styles, SCSS variables and mixins
  carousel/            the reusable component: knows nothing about Picsum
    index.ts             public entry: import from here
    types.ts             public types
    components/          InfiniteCarousel/, CarouselImage/
    hooks/               scroll wiring, gestures, preloading, pixel ratio
    core/                no React: layout, loop, snapping, glide, store, prefetching, metrics
    context/             how tiles report metrics to their carousel
    utils/               small DOM and class name helpers
  test/                Jest setup and browser API doubles
```

Each component has its own folder with its SCSS module and test. Other tests sit next to their module:
`snap.ts` and `snap.test.ts`.

## How it works

- **Native scrolling, virtual content.** The strip is a real scroll container, so touch momentum, trackpads and
  assistive tech work as usual. Inside it is a 2,000,000 px band. Only the tiles near the viewport are rendered
  (about 5 to 10, whatever the list length), absolutely positioned with `translate3d`.
- **The loop.** A position on the band maps to an item with `position mod loopLength` and a binary search over
  prefix sums of tile widths, so lookups are O(log n) even at 10,000 items.
- **Recentering.** When the strip is at rest, the scroll offset is moved back to the middle of the band and the
  tiles move by the same amount in the same frame. Nothing moves on screen, nothing remounts (keys include the
  loop number), and the band never runs out.
- **Carousel behaviour.** A mouse drag writes the scroll offset directly; on release the speed of the last 100 ms
  projects where the throw would end, and the nearest photo there becomes the target. A flick always moves at
  least one photo. Glides ease toward a target that can change mid-way (repeated wheel notches or key presses).
- **Preloading.** The next photos in the direction of travel are downloaded and decoded at low priority, at
  least 10 ahead and further when scrolling fast (speed × slow image load time). Four at a time, 60 kept ready,
  paused when the tab is hidden or the carousel is off screen, nothing beyond the floor with Save-Data on.
- **Images.** Each tile asks for one of nine fixed widths for its size and pixel density, so the preloader and
  the `<img>` request the same file and resizes reuse the cache. Failed images retry twice with backoff.
- **Data.** Picsum has no total count, so list pages are fetched ten at a time in parallel until one comes back
  short. Rows are validated at the boundary; a bad aspect ratio is clamped instead of breaking the layout.

## Testing

Written test-first with Jest and Testing Library, every component test in React StrictMode, so a missing
cleanup fails a test. The geometry (layout, loop, snapping) also has property-based tests with fast-check.
Coverage is held at 100%.
