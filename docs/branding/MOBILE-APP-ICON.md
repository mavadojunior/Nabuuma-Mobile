# Nabuuma Hospitality Platform — Mobile App Icon

## Brand direction

The mobile application icon combines the Nabuuma coffee-cup and roasted-bean identity with the mobile platform's established dark-slate and teal interface palette. Antique gold and warm ivory are retained as identity accents from the supplied Nabuuma mark.

## Palette

- Deep slate: `#07121D`
- Deep teal: `#073E3E`
- Interface teal accent: `#0D766E`
- Warm ivory: `#F5EAD0`
- Antique gold: gradient based on `#DCA84B` and `#F5D27A`

## Assets

- `assets/icon.png`: 1024 × 1024 primary app icon.
- `assets/nabuuma-icon.svg`: editable vector source for the primary icon.
- `assets/android-icon-foreground.png`: transparent adaptive-icon foreground, emblem only.
- `assets/nabuuma-adaptive-foreground.svg`: editable foreground vector source.
- `assets/android-icon-monochrome.png`: Android themed-icon monochrome asset.
- `assets/nabuuma-adaptive-monochrome.svg`: editable monochrome vector source.
- `assets/favicon.png`: 256 × 256 web favicon.

## Android adaptive icon

The adaptive foreground keeps the cup-and-bean emblem separate from its background. The foreground is scaled into the central safe area; no wordmark is included in the adaptive foreground because Android launchers apply different masks and icon sizes. The monochrome asset is a single-colour silhouette for themed icons.

## Integration

`app.json` references the primary icon, Android adaptive foreground, Android monochrome asset and web favicon. The Android adaptive background is the platform's deep slate colour. The original starter background/foreground artwork is no longer referenced by the Expo configuration.
