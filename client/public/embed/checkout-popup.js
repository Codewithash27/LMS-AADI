/*!
 * Aadi Technology "Buy" pop-up for the landing page.
 *
 * Add once to the landing page (before </body>), with the LMS address:
 *   <script src="https://YOUR-LMS-DOMAIN/embed/checkout-popup.js" data-lms="https://YOUR-LMS-DOMAIN" defer></script>
 *
 * Then any button or link becomes a Buy button:
 *   <button data-aadi-buy="sql-fundamentals">Buy now</button>
 * The value is the package's "Checkout link name" from the LMS admin page (Packages & Transactions).
 *
 * The pop-up loads the current price and details from the LMS, so price changes in the admin page show
 * up here automatically. "Pay now" opens the LMS checkout, where the buyer signs in and pays with Razorpay.
 * The LMS must list the landing page address in CHECKOUT_ALLOWED_ORIGINS.
 * You can also open it from code: window.AadiCheckout.open("sql-fundamentals").
 */
(function () {
  if (window.AadiCheckout) return;

  var script = document.currentScript;
  var LMS = ((script && (script.getAttribute("data-lms") || new URL(script.src).origin)) || "").replace(/\/+$/, "");
  var cache = {};
  var host, root, lastFocus;

  var css =
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:Poppins,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    ".overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;animation:fade .15s ease-out}" +
    ".dialog{position:relative;width:100%;max-width:440px;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#1f2937;border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.25);animation:pop .18s ease-out}" +
    ".head{background:linear-gradient(135deg,#0f766e,#0e7490);color:#fff;padding:22px 24px 20px;border-radius:20px 20px 0 0}" +
    ".brand{font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.85;margin:0 0 6px}" +
    "h2{font-size:21px;line-height:1.3;margin:0;padding-right:28px;font-weight:700}" +
    ".close{position:absolute;top:14px;right:14px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:20px;line-height:34px;cursor:pointer}" +
    ".close:hover{background:rgba(255,255,255,.3)}.close:focus-visible,.pay:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}" +
    ".body{padding:20px 24px 24px}" +
    ".price{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px;margin:0 0 14px}" +
    ".now{font-size:30px;font-weight:800;color:#0f172a}.was{color:#6b7280;text-decoration:line-through;font-size:16px}" +
    ".off{background:#d1fae5;color:#047857;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px}" +
    ".chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}" +
    ".chip{background:#f0fdfa;color:#115e59;border:1px solid #ccfbf1;font-size:13px;padding:5px 10px;border-radius:999px}" +
    ".desc{font-size:14px;line-height:1.6;color:#4b5563;margin:0 0 14px;white-space:pre-line}" +
    "h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#6b7280;margin:16px 0 8px}" +
    "ul{list-style:none;margin:0;padding:0}li{position:relative;padding-left:24px;font-size:14px;line-height:1.5;margin:0 0 6px}" +
    "li:before{content:'';position:absolute;left:2px;top:4px;width:12px;height:7px;border-left:2px solid #0f766e;border-bottom:2px solid #0f766e;transform:rotate(-45deg)}" +
    ".pay{display:block;width:100%;margin:20px 0 10px;padding:14px;border:0;border-radius:12px;background:linear-gradient(135deg,#0f766e,#0e7490);color:#fff;font-size:16px;font-weight:700;cursor:pointer;text-align:center;text-decoration:none}" +
    ".pay:hover{filter:brightness(1.08)}.pay[aria-disabled=true]{background:#9ca3af;cursor:not-allowed;filter:none}" +
    ".note{font-size:12px;color:#6b7280;text-align:center;margin:0}" +
    ".msg{padding:36px 24px;text-align:center;font-size:15px;color:#4b5563}" +
    ".spin{width:32px;height:32px;margin:0 auto 12px;border:3px solid #ccfbf1;border-top-color:#0f766e;border-radius:50%;animation:spin .8s linear infinite}" +
    "@keyframes spin{to{transform:rotate(360deg)}}@keyframes fade{from{opacity:0}}@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.98)}}" +
    "@media (max-width:480px){.overlay{align-items:flex-end;padding:0}.dialog{max-width:none;border-radius:20px 20px 0 0;max-height:92vh}.head{border-radius:20px 20px 0 0}}";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function inr(n) {
    return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  function accessText(days) {
    if (!days) return "Lifetime access";
    if (days % 365 === 0) return days / 365 + (days === 365 ? " year" : " years") + " access";
    return days + " days access";
  }

  function load(slug) {
    if (!cache[slug]) {
      cache[slug] = fetch(LMS + "/api/checkout/packages/" + encodeURIComponent(slug), { credentials: "omit" }).then(function (r) {
        if (r.status === 404) throw new Error("missing");
        if (!r.ok) throw new Error("error");
        return r.json();
      });
      cache[slug].catch(function () {
        delete cache[slug]; // let a later click retry
      });
    }
    return cache[slug];
  }

  function ensureHost() {
    if (host) return;
    host = document.createElement("div");
    host.setAttribute("data-aadi-checkout", "");
    root = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.firstChild && root.querySelector(".overlay")) close();
    });
  }

  function frame(inner, title) {
    return (
      "<style>" + css + "</style>" +
      '<div class="overlay" part="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<button class="close" type="button" aria-label="Close">×</button>' + inner + "</div></div>"
    );
  }

  function render(html, title) {
    root.innerHTML = frame(html, title);
    root.querySelector(".close").addEventListener("click", close);
    root.querySelector(".overlay").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) close();
    });
    root.querySelector(".close").focus();
  }

  function message(text) {
    render('<div class="head"><p class="brand">Aadi Technology</p><h2>&nbsp;</h2></div><div class="msg">' + text + "</div>", "Aadi Technology");
  }

  function packageHtml(p, slug) {
    var off = p.originalPrice && p.originalPrice > p.price ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;
    var chips = [];
    if (p.videoHours) chips.push(p.videoHours + " hrs of live videos");
    if (p.courseDurationDays) chips.push(p.courseDurationDays + "-day course");
    chips.push(accessText(p.accessDays));
    var list = function (items) {
      return "<ul>" + items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>";
    };
    var payUrl = LMS + "/checkout/" + encodeURIComponent(slug);
    var pay = p.onSale
      ? '<a class="pay" href="' + esc(payUrl) + '">Pay now · ' + inr(p.price) + "</a>"
      : '<span class="pay" aria-disabled="true">Not available right now</span>';
    return (
      '<div class="head"><p class="brand">Aadi Technology</p><h2>' + esc(p.name) + "</h2></div>" +
      '<div class="body">' +
      '<div class="price"><span class="now">' + inr(p.price) + "</span>" +
      (off ? '<span class="was">' + inr(p.originalPrice) + '</span><span class="off">' + off + "% off</span>" : "") +
      "</div>" +
      '<div class="chips">' + chips.map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("") + "</div>" +
      (p.description ? '<p class="desc">' + esc(p.description) + "</p>" : "") +
      (p.features && p.features.length ? "<h3>What you get</h3>" + list(p.features) : "") +
      (p.courses && p.courses.length ? "<h3>Course included</h3>" + list(p.courses) : "") +
      pay +
      '<p class="note">' + (p.onSale ? "You'll sign in or create your account, then pay securely with Razorpay (UPI, cards, net banking)." : "This offer isn't open for purchase at the moment.") + "</p>" +
      "</div>"
    );
  }

  function open(slug) {
    if (!LMS) return console.error("AadiCheckout: set data-lms on the script tag");
    lastFocus = document.activeElement;
    ensureHost();
    message('<div class="spin" aria-hidden="true"></div>Loading…');
    document.documentElement.style.overflow = "hidden";
    load(slug).then(
      function (p) {
        if (root.firstChild) render(packageHtml(p, slug), p.name);
      },
      function (err) {
        if (!root.firstChild) return;
        message(
          err.message === "missing"
            ? "This course isn't available right now."
            : "We couldn't load this course. Please check your connection and try again."
        );
      }
    );
  }

  function close() {
    if (root) root.innerHTML = "";
    document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest("[data-aadi-buy]");
    if (!el) return;
    e.preventDefault();
    open(el.getAttribute("data-aadi-buy"));
  });

  window.AadiCheckout = { open: open, close: close };
})();
