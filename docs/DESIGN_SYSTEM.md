# Design system

**Idea:** the land around Jinka. Its real relief, drawn from satellite elevation data, is the hero, the map and the contour pattern. The mark is a gabled roof and a mountain with a lit doorway.

| Colour | Value | Use |
|---|---|---|
| Forest | `#0d2b22` | Headers, footers, main buttons |
| Ivory | `#f8f3e6` | Page background |
| Champagne gold | `#c8a35a` | The one main action, thin lines |
| Terracotta | `#a94c2a`, dark `#8a3b1f` | Labels, warnings |
| Sandstone, charcoal | `#dccda9`, `#1f2723` | Borders, body text |

Exact values are the `@theme` tokens in `src/app/globals.css`. Use the token, never a new number.

**Type:** Marcellus for headlines, Hanken Grotesk for everything else, Noto Serif and Sans Ethiopic for Amharic. All are open fonts served from the site.

**Rules:** one gold button per view. Square corners. Thin lines, not boxes with shadows. Movement is short, and stops for people who ask their device for less motion. Colour never carries meaning alone: every status has an icon and a word.

**3D:** the hotel model and the rooms in `public/design` come from `scripts/render`. Each carries the label "3D design, not a photograph". Rooms use forest, teal or terracotta cloth, oak and brass, so they belong to the same family.

**Files:** logos in `public/brand` (forest, gold, ivory, wide, stacked and mark only), site icons, guest email layout in `src/server/notify.ts`, invoice, receipt and confirmation in `src/app/print`, social images in Marketing, Image maker.

The logo is a **proposal**. If the hotel already has one, replace the files in `public/brand` (keep the names) and the site icons.
