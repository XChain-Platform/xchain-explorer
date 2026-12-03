# Explorer style guide

This guide turns measurements from the five approved Explorer pages into reusable rules. The source survey is committed at `src/style-guide/surveyData.json`; machine-readable rules are in `src/style-guide/explorerRules.json`.

## Evidence

The survey measured each approved URL at 1280, 1600, and 390 pixels in light and dark themes. A rule lists only URLs where its component was present. Theme-resolved colors are expressed through `--xc-*` tokens rather than fixed RGB values.

Approved evidence pages:

- Home: `/testnet`
- Token: `/TBTC/token/XCHAIN`
- Address: `/TBTC/address/tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl`
- Transaction: `/TBTC/tx/988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9`
- Action: `/TBTC/action/567`

The Explorer reuses wallet ruling topics by name. Those names come from `xchain-wallet/packages/web/src/style-guide/rulingTopics.json`. A null wallet rule means the measurement is Explorer-specific.

## Component rules

| Component | Approved rule | Token | Wallet rule |
| --- | --- | --- | --- |
| Container | No inline padding; 16px inherited text | `--xc-text-lg` | `content-width` |
| Card | 8px corners; solid `--xc-border` edge | `--xc-radius-md`, `--xc-border` | `card-style` |
| Panel | Square top-left corner and 8px other corners; `--xc-border` edge | `--xc-radius-md`, `--xc-border` | `card-style` |
| Tab bar | 2px gap, no outer padding, icon beside labels | none | `framed-tabs` |
| Table | No outer padding or table border; 16px inherited text | `--xc-text-lg` | `list-rows` |
| Button | Button variants use 0px or 8px corners and weights 400, 500, or 600 | `--xc-radius-md` | `action-buttons` |
| Badge | 8px internal gap; 14px / 700 type | `--xc-space-2`, `--xc-text-md` | `asset-network-badge` |
| Input | 1px block and 2px inline padding; 16px text | `--xc-text-lg` | `form-standard` |
| Heading | No padding; weight 700 | none | `page-header` |

The machine-readable file is authoritative for rule IDs, exact values, evidence URLs, examples, and wallet linkage. Each `example` is the component name the live style guide renders.

## Open rulings

There are no open rulings. The 2026-12-03 overnight operator ruling promoted every surveyed difference into a role-specific rule.

## Applying the guide

New pages should use wallet kit tokens for colors, typography, radius, and spacing. Reuse the wallet rule named by `walletRule`, render the component named by `example`, and retain every URL in `measuredOn` as regression evidence.

## Rulings taken overnight

- `container-padding-top`: chosen 0px for the home `main` and 8px for detail-page `main` elements. Rejected: none after separating the page roles.
- `container-padding-bottom`: chosen 16px at 1280px and 1600px, 12px for the home `main` at 390px, and 8px for detail-page `main` elements at 390px. Rejected: none after separating widths and page roles.
- `card-padding`: chosen 16px for default cards, 12px for home stat cards, and 8px for home list cards at 390px. Rejected: none after separating card classes and widths.
- `panel-padding-top`: chosen 0px for `listPanel` and 8px for content panels. Rejected: none after separating panel classes.
- `panel-padding-right`: chosen 0px for `listPanel`, 16px for content panels at 1280px and 1600px, and 8px for content panels at 390px. Rejected: none after separating panel classes and widths.
- `panel-padding-bottom`: chosen 0px for `listPanel`, 16px for content panels at 1280px and 1600px, and 8px for content panels at 390px. Rejected: none after separating panel classes and widths.
- `panel-padding-left`: chosen 0px for `listPanel`, 16px for content panels at 1280px and 1600px, and 8px for content panels at 390px. Rejected: none after separating panel classes and widths.
- `heading-font-size`: chosen 20px for page-title `h1`, 16px for content-title `h2`, 18px for content `h3`, and 14px for footer `h2`. Rejected: none after separating heading roles.
