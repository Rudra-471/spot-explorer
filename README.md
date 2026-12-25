# Picnora

Pick a place and a distance, and see the picnic spots, parks, dams and temples inside that circle.
UI only for now: the data is a local file.

## Run it

```bash
npm install
npm run dev
```

Needs Node 20.19 or newer. `npm run build` makes a production build in `dist/`.

## Where things are

| Path | What it is |
|---|---|
| `src/data/spots.js` | All spots. Add, edit or remove them here |
| `src/data/localities.js` | Starting points and the 5 / 15 / 25 km ranges |
| `src/components/Navbar.jsx` | Nav links: Home, Search, Contact Us, Login |
| `src/home/` | Home page and the 3D road |
| `src/explorer/` | Explorer page: map, cards, dropdowns, details |
| `src/pages/` | Contact and Login. Forms are UI only, nothing is sent yet |
| `src/three/miniatures.js` | The 3D model of each spot |
| `src/index.css` | Colours (top of the file), type and layout |

## Common changes

- **Use a real photo:** add `photo: '/photos/vedvyas.jpg'` to a spot and put the file in `public/photos/`. The card and the details page switch to it.
- **Add a spot:** copy an entry in `spots.js`. `scene` can be `hill`, `park`, `turf`, `stadium`, `garden`, `flowers`, `deer`, `confluence`, `embankment` or `dam`.
- **Home page text:** `HomePage.jsx`. It names no city.
- **Rename the site:** change "Picnora" in `Navbar.jsx`, `HomePage.jsx` and `index.html`.
- **Connect a backend:** return the same fields as `spots.js` from your API.

## Good to know

- Distances are straight lines worked out from coordinates. The road is longer.
- On the map, crowded models are nudged apart so you can see each one. The distance on the label is the correct one.
- Rivers, hills and buildings on the map are illustrated, not survey data.
- Timings and fees came from public listings in December 2026 and some sources disagree. Check them before launch.
