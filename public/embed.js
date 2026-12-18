/*
 * Milestone Escrow embed button (#1122).
 *
 * Drop-in script for freelancer sites: it turns any element carrying
 * `data-milesto-*` attributes into a styled link to the hosted create page,
 * prefilled with that freelancer's details:
 *
 *   <a data-milesto-freelancer="G..." data-milesto-amounts="100,250.5"
 *      data-milesto-token="C..." data-milesto-days="7">Pay with escrow</a>
 *   <script src="https://milestonepay.app/embed.js" async></script>
 *
 * It makes no network requests and sets no cookies — it only builds a link.
 * Invalid freelancer/token addresses leave the element inert (no link) and
 * log a console warning. See docs/EMBED.md for every attribute.
 */
(function () {
  "use strict";

  var STYLE_ID = "milesto-embed-styles";
  var DEFAULT_SITE = "https://milestonepay.app";
  var DEFAULT_TEXT = "Pay with Milestone Escrow";
  var MAX_AMOUNTS = 20;

  // --- StrKey validation ---------------------------------------------------
  // A Stellar address is base32( version || payload || crc16-xmodem ), where
  // the checksum covers the version byte + payload and is stored little-endian.
  var BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  var VERSION_ACCOUNT = 48; // (6 << 3) — Ed25519 public key, "G..."
  var VERSION_CONTRACT = 16; // (2 << 3) — contract account, "C..."

  function base32Decode(input) {
    var bytes = [];
    var bits = 0;
    var value = 0;
    for (var i = 0; i < input.length; i++) {
      var idx = BASE32_ALPHABET.indexOf(input.charAt(i));
      if (idx === -1) return null;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((value >> bits) & 0xff);
        value &= (1 << bits) - 1;
      }
    }
    return bytes;
  }

  function crc16Xmodem(bytes) {
    var crc = 0;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (var bit = 0; bit < 8; bit++) {
        crc = crc & 0x8000 ? (crc << 8) ^ 0x1021 : crc << 8;
        crc &= 0xffff;
      }
    }
    return crc;
  }

  function isValidStrKey(value, versions) {
    if (typeof value !== "string" || value.length !== 56) return false;
    var bytes = base32Decode(value);
    if (!bytes || bytes.length !== 35) return false;
    if (versions.indexOf(bytes[0]) === -1) return false;
    var checksum = bytes[33] | (bytes[34] << 8);
    return crc16Xmodem(bytes.slice(0, 33)) === checksum;
  }

  function isValidFreelancer(value) {
    return isValidStrKey(value, [VERSION_ACCOUNT, VERSION_CONTRACT]);
  }

  function isValidToken(value) {
    return isValidStrKey(value, [VERSION_CONTRACT]);
  }

  // --- Parameter building ----------------------------------------------------

  function validAmount(entry) {
    if (!entry || entry.length > 32) return false;
    if (!/^\d+(\.\d+)?$/.test(entry)) return false;
    var fraction = entry.split(".")[1] || "";
    if (fraction.length > 7) return false;
    return Number(entry) > 0;
  }

  function buildCreateUrl(site, el) {
    var params = new URLSearchParams();
    params.set("freelancer", el.getAttribute("data-milesto-freelancer").trim());

    var token = (el.getAttribute("data-milesto-token") || "").trim();
    if (token) params.set("token", token);

    var amountsRaw = el.getAttribute("data-milesto-amounts") || "";
    if (amountsRaw.trim()) {
      var entries = amountsRaw.split(",").map(function (e) {
        return e.trim();
      });
      var amounts = [];
      entries.slice(0, MAX_AMOUNTS).forEach(function (entry) {
        if (validAmount(entry)) {
          amounts.push(entry);
        } else {
          console.warn("[milesto-embed] Ignoring invalid milestone amount:", entry);
        }
      });
      if (entries.length > MAX_AMOUNTS) {
        console.warn(
          "[milesto-embed] Too many milestone amounts — only the first " +
            MAX_AMOUNTS +
            " are used."
        );
      }
      if (amounts.length > 0) params.set("amounts", amounts.join(","));
    }

    var days = (el.getAttribute("data-milesto-days") || "").trim();
    if (days && /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= 365) {
      params.set("days", days);
    } else if (days) {
      console.warn("[milesto-embed] Ignoring invalid days value:", days);
    }

    return site + "/create?" + params.toString();
  }

  function siteOrigin(el) {
    var override = (el.getAttribute("data-milesto-site") || "").trim().replace(/\/+$/, "");
    if (override) return override;
    var script = document.currentScript;
    if (script && script.src) {
      try {
        return new URL(script.src).origin;
      } catch (e) {
        /* fall through to the production default */
      }
    }
    return DEFAULT_SITE;
  }

  // --- DOM rewriting ---------------------------------------------------------

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = [
      ".milesto-pay-button{display:inline-block;padding:10px 18px;border-radius:8px;",
      "background:#2563eb;color:#fff;font:600 14px/1.4 system-ui,sans-serif;",
      "text-decoration:none;border:0;cursor:pointer}",
      ".milesto-pay-button:hover{background:#1d4ed8}",
      ".milesto-pay-button[aria-disabled='true']{opacity:.5;pointer-events:none;cursor:default}",
    ].join("");
    document.head.appendChild(style);
  }

  function makeInert(el, reason) {
    console.warn("[milesto-embed] Not rendering a Milestone Escrow button:", reason);
    el.setAttribute("aria-disabled", "true");
    if (el.tagName === "A") el.removeAttribute("href");
    el.classList.add("milesto-pay-button");
  }

  function enhance(el) {
    if (el.getAttribute("data-milesto-enhanced") === "true") return;
    el.setAttribute("data-milesto-enhanced", "true");

    var freelancer = (el.getAttribute("data-milesto-freelancer") || "").trim();
    var token = (el.getAttribute("data-milesto-token") || "").trim();

    if (!freelancer || !isValidFreelancer(freelancer)) {
      makeInert(el, "missing or invalid data-milesto-freelancer address");
      return;
    }
    if (token && !isValidToken(token)) {
      makeInert(el, "invalid data-milesto-token contract address");
      return;
    }

    ensureStyles();
    var url = buildCreateUrl(siteOrigin(el), el);
    var label =
      (el.getAttribute("data-milesto-text") || "").trim() ||
      (el.textContent || "").trim() ||
      DEFAULT_TEXT;

    if (el.tagName === "A") {
      el.setAttribute("href", url);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
      el.textContent = label;
      el.classList.add("milesto-pay-button");
      return;
    }

    var link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    link.className = ((el.getAttribute("class") || "") + " milesto-pay-button").trim();
    if (el.id) link.id = el.id;
    link.textContent = label;
    el.parentNode.replaceChild(link, el);
  }

  function init() {
    var els = document.querySelectorAll(
      "[data-milesto-freelancer], [data-milesto-amounts], [data-milesto-token]"
    );
    Array.prototype.forEach.call(els, enhance);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
