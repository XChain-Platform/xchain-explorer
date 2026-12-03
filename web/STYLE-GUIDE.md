# Explorer style guide

This guide turns measurements from the five approved Explorer pages into reusable rules. The source survey is committed at `src/style-guide/surveyData.json`; machine-readable rules and unresolved page differences are in `src/style-guide/explorerRules.json`.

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

Measurements that differ between approved pages are not promoted to rules. Responsive values seen at more than one width remain listed separately for their URL so a later ruling can preserve or replace the breakpoint behavior deliberately.

| Ruling | Component | Property | Values observed |
| --- | --- | --- | --- |
| `container-padding-top` | Container | Top padding | Home: 0px; detail pages: 8px |
| `container-padding-bottom` | Container | Bottom padding | Home: 12px / 16px; detail pages: 8px / 16px |
| `card-padding` | Card | Padding on all edges | Home: 8px / 12px / 16px; detail pages: 16px |
| `panel-padding-top` | Panel | Top padding | Transaction: 0px; other detail pages: 8px |
| `panel-padding-right` | Panel | Right padding | Transaction: 0px; other detail pages: 8px / 16px |
| `panel-padding-bottom` | Panel | Bottom padding | Transaction: 0px; other detail pages: 8px / 16px |
| `panel-padding-left` | Panel | Left padding | Transaction: 0px; other detail pages: 8px / 16px |
| `heading-font-size` | Heading | Font size | 14px and 20px everywhere; 16px on home, token, and action; 18px on token |

## Applying the guide

New pages should use wallet kit tokens for colors, typography, radius, and spacing. Reuse the wallet rule named by `walletRule`, render the component named by `example`, and retain every URL in `measuredOn` as regression evidence. Do not use an open ruling as a default until it has moved into `rules`.
