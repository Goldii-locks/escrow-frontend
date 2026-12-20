# "Pay with Milestone Escrow" embed button

Freelancers can put a button on their own site that opens the hosted create
page (`/create`) with the job prefilled: themselves as the freelancer, an
optional token, milestone amounts and a response deadline. The visitor (the
client) still reviews everything and connects their own wallet — the embed
never submits anything and the client's address is never taken from the link.

The button is a single dependency-free script, `public/embed.js`, served
from the site root. It makes **no network requests** and sets **no cookies**;
it only rewrites elements carrying `data-milesto-*` attributes into a styled
link (including the StrKey checksum check on the addresses, completed
entirely in your visitor's browser).

## Copy-paste snippet

On an `<a>` element (the script sets `href`, opens in a new tab):

```html
<a
  data-milesto-freelancer="GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLDL"
  data-milesto-token="C…your-token-contract…"
  data-milesto-amounts="100,250.5"
  data-milesto-days="7"
>
  Pay with Milestone Escrow
</a>
<script src="https://milestonepay.app/embed.js" async></script>
```

Or on any placeholder element (the script replaces it with the link):

```html
<span
  data-milesto-freelancer="GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLDL"
  data-milesto-amounts="500,500"
></span>
<script src="https://milestonepay.app/embed.js" async></script>
```

Self-hosting? Serve the same file from your own origin and pass
`data-milesto-site` (below) to point the link back at the hosted app — by
default the link is built on the origin the script itself was loaded from.

## Attributes

| Attribute                 | Required | Meaning                                                                                                                                     |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-milesto-freelancer` | yes      | Your Stellar account (`G…`) or contract (`C…`) address, checksum included. The button is inert without a valid one.                         |
| `data-milesto-amounts`    | no       | Comma-separated milestone amounts in token units, e.g. `100,250.5`. At most 20 entries; invalid entries are dropped with a console warning. |
| `data-milesto-token`      | no       | Token contract address (`C…`). An invalid value makes the button inert.                                                                     |
| `data-milesto-days`       | no       | Response deadline in whole days, 1–365. Invalid values are dropped with a console warning.                                                  |
| `data-milesto-text`       | no       | Button label. Defaults to the element's own text, then to "Pay with Milestone Escrow".                                                      |
| `data-milesto-site`       | no       | Origin of the hosted app the link points to (default: the origin `embed.js` was loaded from, falling back to `https://milestonepay.app`).   |

## Behaviour notes

- The generated link looks like
  `/create?freelancer=G…&token=C…&amounts=100,250.5&days=7` and opens in a
  new tab (`target="_blank" rel="noopener noreferrer"`).
- If `data-milesto-freelancer` is missing/invalid, or `data-milesto-token`
  is present but invalid, the element is left inert: no link (or its `href`
  removed), `aria-disabled="true"`, and a `[milesto-embed]` warning in the
  console. A typo'd address can never silently point clients at the wrong
  freelancer's job.
- The script loads no iframe, font, stylesheet or analytics, and reads
  nothing but the attributes above.
- `nginx.conf` serves `/embed.js` with `Cache-Control: public, max-age=3600`.
