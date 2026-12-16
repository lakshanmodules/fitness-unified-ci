# media/manifest.json

The map from every exercise id to its media, committed here so the apk job can check what it has
before it builds: `still`, `clip.{lite,plus,pro}`, the pixel size per tier, the byte size and sha256
of every file, whether that file really moves, and the APK each tier came from with its sha256.

It is a copy. The archive of record, the extraction script and the verification script live in
`lakshanmodules/fitness-unified-visuals`, private. The files themselves are release assets on this
repository's `media-v1` release (`media-stills-v1.tar`, `media-lite-v1.tar`, `media-plus-v1.tar`,
`media-pro-v1.tar`, `SHA256SUMS`), because 1.2 GB of clips in the git history would make every clone
and every CI run carry it. The apk job downloads the tier it is building with the token the workflow
already has, so no separate secret is needed.

Refresh this file and the release together, from the visuals repository:

```
node scripts/extract-media.mjs --out . --tier lite:<apk> --tier plus:<apk> --tier pro:<apk>
node scripts/verify-media.mjs --root .
```
