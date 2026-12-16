# Retired: seasonal decoration and the year in review

Out of the V2 interface on the owner's word. Nothing here is deleted and nothing here
is imported by the app any more: the screens call the seam in
`web/src/components/Seasonal.jsx`, which renders nothing.

| What | Where | What it did |
| --- | --- | --- |
| Halloween | `themes/halloween.jsx`, `themes/halloween.css` | 1 to 31 October: a spider that crosses the screen on the first open of the day, pumpkin glyphs, an opt-in accent override, decorations on the workout screen. |
| Christmas | `themes/christmas.jsx`, `themes/christmas.css` | 1 to 31 December: a garland of lights along the header, a snowman and a gingerbread house peeking over the first card, snow on the top edges of the cards, baubles, a star on the rest bar, a festive vignette in the corners. |
| Advent calendar | `themes/advent-doors.js`, the `home-advent` spot in `themes/christmas.jsx` | A card on Home, 1 to 24 December, with a door a day. |
| Snow globe | `themes/snow-globe.js` | The shake-and-settle animation behind the Christmas surprise. |
| Theme loader | `Seasonal.jsx` | The component the screens used to ask for a decoration (`SeasonalLayer`, `SeasonDeco`) and the Settings row that opened a theme's screen (`openSeasonal`). |
| Year in review | `Wrapped.jsx`, `Wrapped.css`, `WrappedEntry.jsx` | The "Your year in openGym" card on Home and the full-screen story it opened. |

The switch that decides whether a theme is on (`web/src/lib/seasonal.js`) and the
wrapped data (`web/src/lib/wrapped.js`, `wrapped-cards.js`, `wrapped-ui.js`) stayed
where they were, because the Settings screen and the profile state still read them.

## Switching it back on

1. Copy `Seasonal.jsx` back over `web/src/components/Seasonal.jsx`, and fix its imports
   one level shallower (`../../lib/` becomes `../lib/`, `../../store/` becomes `../store/`).
2. Move `themes/` back to `web/src/seasonal/` and fix the same imports one level shallower.
3. Put the year in review back: copy `WrappedEntry.jsx`, `Wrapped.jsx` and `Wrapped.css`
   into `web/src/components/`, restore the `WrappedHomeCard` line in
   `web/src/views/Home.jsx` and the `WrappedLayer` line in `web/src/App.jsx`, and point
   their imports at `components/` again.
4. `themes/*.test.js` and `Wrapped.test.jsx` come back with them. `Seasonal.lazy.test.jsx`
   asserts that only the loader names the theme folder, so it needs its paths updated to
   wherever the folder ends up.

The seasonal CSS was scoped to `html[data-season]`, so with no theme rendered none of it
was ever applied; that is why nothing else had to change when these left.
