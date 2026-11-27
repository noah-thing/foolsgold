# Visual consistency: notes for the `prize` owner

Optional. `game` pages (landing, `/enter`, `/board`) share one look. `/prize` and `/replay` use the original tokens, so moving between them changes style. We haven't edited `prize` files.

| | Landing, entry, board | Prize, replay |
| --- | --- | --- |
| Background | `#0a0c18` night blue | `#0f0e0c` warm black |
| Gold | `#ffc61a` | `#f2c14e` |
| Twin | `#c4d12b` yellow-green, as in the chest art | `#5ee08a` green |
| Pixel font | Pixelify Sans, bundled | Press Start 2P, loaded from Google Fonts |
| Shape | Square, stepped pixel buttons | Rounded, 10px |

**Smallest change that helps most:** update the colour values in `web/src/styles/tokens.css` and set `--radius: 0`. That file is shared, so agree before editing.

**Also useful:**
- A "Try another attack" link to `/enter` on the replay and the twin result, so players can go again in one tap.
- Check wording such as "never noticed", "identical" and "byte by byte" against what the live system does.
- Fonts loaded from Google may not load on weak venue wifi.

## Wording

`game` pages now use plain words: "the copy" for the decoy, "computer" for machine, "bug report" for issue. The prize and replay pages say "twin" and "real machine". Matching them would help players follow along.
