// Seasonal decoration is out of the interface as of V2. The themes, their art, the
// advent calendar and the year in review are kept, whole, in src/retired/seasonal/
// with a README that says what each one is and how to switch it back on.
//
// What stays here is the seam: the screens still ask for a decoration, and they get
// nothing. Re-enabling a theme means restoring the real component from
// src/retired/seasonal/Seasonal.jsx over this file, and nothing else.
//
//   SeasonalLayer  the screen-wide layer (snow, the spider, the colour tint)
//   SeasonDeco     one decoration in a named spot ('home-hero', 'home-streak', ...)
//   openSeasonal   the Settings row that opens a theme's own screen

export function SeasonalLayer() {
  return null
}

export function SeasonDeco() {
  return null
}

export function openSeasonal() {}
