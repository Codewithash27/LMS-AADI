/*!
 * Aadi Technology "Buy" pop-up for the landing page.
 *
 * Add once to the landing page (before </body>), with the LMS address:
 *   <script src="https://YOUR-LMS-DOMAIN/embed/checkout-popup.js" data-lms="https://YOUR-LMS-DOMAIN"
 *           data-whatsapp="918983282779" defer></script>
 * (data-whatsapp is optional: it adds a "Chat on WhatsApp" link to the pop-up.)
 *
 * Then any button or link becomes a Buy button:
 *   <a href="https://wa.me/..." data-aadi-buy="sql-fundamentals">Enroll Now</a>
 * The value is the package's "Checkout link name" from the LMS admin page (Packages & Transactions).
 * Keep a normal href on the button: if this script can't load, the button still works as before.
 *
 * The pop-up loads the current price and details from the LMS, so price changes in the admin page show
 * up here automatically. "Pay & enroll" opens the LMS checkout, where the buyer signs in and pays with
 * Razorpay. The LMS must list the landing page address in CHECKOUT_ALLOWED_ORIGINS.
 * You can also open it from code: window.AadiCheckout.open("sql-fundamentals").
 *
 * Look matches the Aadi Technology landing page: navy + teal/green, Space Grotesk headings, Inter text.
 */
(function () {
  if (window.AadiCheckout) return;

  var script = document.currentScript;
  var LMS = ((script && (script.getAttribute("data-lms") || new URL(script.src).origin)) || "").replace(/\/+$/, "");
  var WHATSAPP = ((script && script.getAttribute("data-whatsapp")) || "").replace(/\D/g, "");
  var cache = {};
  var host, root, lastFocus;

  var ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    wa: '<path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4.1A8 8 0 1 1 20 12z"/>',
  };
  function icon(name) {
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  var css =
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    ".i{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}" +
    ".overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(8,17,31,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;animation:fade .2s ease-out}" +
    ".dialog{position:relative;width:100%;max-width:470px;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#0f1b2d;border-radius:22px;box-shadow:0 30px 70px rgba(0,0,0,.35),0 0 60px rgba(20,184,166,.18);animation:pop .22s cubic-bezier(.2,.8,.2,1)}" +
    // Navy header with a teal glow, like the landing page hero
    ".head{position:relative;overflow:hidden;color:#fff;padding:24px 26px 22px;border-radius:22px 22px 0 0;background:radial-gradient(120% 140% at 100% 0%,rgba(20,184,166,.35),transparent 55%),linear-gradient(135deg,#0e1c33,#08111f)}" +
    ".tag{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border:1px solid rgba(255,255,255,.18);border-radius:30px;color:#cfe3f5;font-size:12px;font-weight:500;background:rgba(255,255,255,.06);margin-bottom:12px}" +
    ".tag b{width:7px;height:7px;border-radius:50%;background:#34d399;box-shadow:0 0 0 0 #34d399;animation:pu 2s infinite}" +
    "h2{font-family:'Space Grotesk',Inter,sans-serif;font-size:23px;line-height:1.2;letter-spacing:-.02em;margin:0;padding-right:34px;font-weight:700}" +
    ".sub{margin:8px 0 0;color:#a9bdd3;font-size:13.5px;line-height:1.5}" +
    ".close{position:absolute;top:16px;right:16px;width:34px;height:34px;border:1px solid rgba(255,255,255,.2);border-radius:50%;background:rgba(255,255,255,.08);color:#fff;font-size:20px;line-height:30px;cursor:pointer;transition:.2s}" +
    ".close:hover{background:rgba(255,255,255,.2);transform:rotate(90deg)}" +
    ".close:focus-visible,.pay:focus-visible,.wa:focus-visible{outline:3px solid #ff9933;outline-offset:2px}" +
    ".body{padding:22px 26px 24px}" +
    // Price
    ".price{display:flex;align-items:center;flex-wrap:wrap;gap:10px 12px;padding:14px 16px;border:1px solid #e0e8f1;border-radius:16px;background:linear-gradient(135deg,#f0fdfa,#f2f6fb)}" +
    ".lbl{width:100%;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#5a6b80}" +
    ".now{font-family:'Space Grotesk',Inter,sans-serif;font-size:32px;font-weight:700;line-height:1;color:#0f1b2d;letter-spacing:-.02em}" +
    ".was{color:#5a6b80;text-decoration:line-through;font-size:15px}" +
    ".off{margin-left:auto;background:#fff4e8;color:#c2410c;border:1px solid #ffd2a6;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px}" +
    // Key facts grid
    ".facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:14px 0 0}" +
    ".fact{display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid #e0e8f1;border-radius:14px;background:#fff}" +
    ".fact .i{width:34px;height:34px;padding:8px;border-radius:10px;color:#0d9488;background:#ccfbf1}" +
    ".fact small{display:block;font-size:11px;color:#5a6b80;line-height:1.3}" +
    ".fact b{display:block;font-size:14px;color:#0f1b2d;line-height:1.3}" +
    ".desc{font-size:14px;line-height:1.65;color:#5a6b80;margin:16px 0 0;white-space:pre-line}" +
    "h3{font-family:'Space Grotesk',Inter,sans-serif;font-size:14px;margin:18px 0 10px;color:#0f1b2d;font-weight:700}" +
    ".chips{display:flex;flex-wrap:wrap;gap:8px}" +
    ".chip{display:inline-flex;align-items:center;gap:6px;background:#f2f6fb;color:#0f1b2d;border:1px solid #e0e8f1;font-size:13px;padding:6px 11px;border-radius:999px}" +
    ".chip .i{width:14px;height:14px;color:#14b8a6;stroke-width:3}" +
    // Call to action, same as the landing page .btn.p
    ".pay{display:block;width:100%;margin:22px 0 12px;padding:15px;border:0;border-radius:12px;background:linear-gradient(100deg,#0d9488,#22c55e);color:#fff;font-size:16px;font-weight:600;cursor:pointer;text-align:center;text-decoration:none;box-shadow:0 8px 24px rgba(20,184,166,.27);transition:.3s}" +
    ".pay:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(20,184,166,.33)}" +
    ".pay[aria-disabled=true]{background:#cbd5e1;box-shadow:none;cursor:not-allowed;transform:none}" +
    ".steps{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 14px;margin:0 0 12px;font-size:12px;color:#5a6b80}" +
    ".steps span{display:inline-flex;align-items:center;gap:6px}.steps em{font-style:normal;display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#ccfbf1;color:#0f766e;font-size:11px;font-weight:700}" +
    ".trust{display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:#5a6b80;margin:0}" +
    ".trust .i{width:14px;height:14px;color:#0d9488}" +
    ".wa{display:flex;align-items:center;justify-content:center;gap:8px;margin:14px 0 0;padding:11px;border:1px solid rgba(20,184,166,.5);border-radius:12px;color:#0d9488;font-size:14px;font-weight:600;text-decoration:none;transition:.3s}" +
    ".wa:hover{background:#f0fdfa}.wa .i{width:16px;height:16px}" +
    ".msg{padding:38px 26px;text-align:center;font-size:15px;color:#5a6b80}" +
    ".spin{width:34px;height:34px;margin:0 auto 12px;border:3px solid #ccfbf1;border-top-color:#14b8a6;border-radius:50%;animation:spin .8s linear infinite}" +
    "@keyframes spin{to{transform:rotate(360deg)}}@keyframes fade{from{opacity:0}}@keyframes pop{from{opacity:0;transform:translateY(14px) scale(.97)}}" +
    "@keyframes pu{70%{box-shadow:0 0 0 8px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}" +
    "@media (max-width:520px){.overlay{align-items:flex-end;padding:0}.dialog{max-width:none;border-radius:22px 22px 0 0;max-height:92vh}.head{border-radius:22px 22px 0 0;padding:22px 20px 20px}.body{padding:20px}h2{font-size:21px}.now{font-size:28px}}" +
    "@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function inr(n) {
    return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  function accessText(days) {
    if (!days) return "Lifetime";
    if (days % 365 === 0) return days / 365 + (days === 365 ? " year" : " years");
    return days + " days";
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
      if (e.key === "Escape" && root.querySelector(".overlay")) close();
    });
  }

  function waLink(name) {
    if (!WHATSAPP) return "";
    var text = "Hi Aadi Technology, I have a question about: " + (name || "your courses");
    return (
      '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/' + WHATSAPP + "?text=" + encodeURIComponent(text) + '">' +
      icon("wa") + "Have questions? Chat on WhatsApp</a>"
    );
  }

  function render(html, title) {
    root.innerHTML =
      "<style>" + css + "</style>" +
      '<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<button class="close" type="button" aria-label="Close">×</button>' + html + "</div></div>";
    root.querySelector(".close").addEventListener("click", close);
    root.querySelector(".overlay").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) close();
    });
    root.querySelector(".close").focus();
  }

  function message(text, name) {
    render(
      '<div class="head"><span class="tag"><b></b>Aadi Technology</span><h2>' + esc(name || "Enrol") + "</h2></div>" +
        '<div class="msg">' + text + waLink(name) + "</div>",
      "Aadi Technology"
    );
  }

  function packageHtml(p, slug) {
    var off = p.originalPrice && p.originalPrice > p.price ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;
    var facts = [];
    if (p.videoHours) facts.push(["play", "Video content", p.videoHours + " hours"]);
    if (p.courseDurationDays) facts.push(["clock", "Duration", p.courseDurationDays + " days"]);
    facts.push(["key", "LMS access", accessText(p.accessDays)]);
    var chips = (p.features || []).map(function (f) {
      return '<span class="chip">' + icon("check") + esc(f) + "</span>";
    });
    var payUrl = LMS + "/checkout/" + encodeURIComponent(slug);
    var pay = p.onSale
      ? '<a class="pay" href="' + esc(payUrl) + '">Pay ' + inr(p.price) + " &amp; Enroll →</a>" +
        '<div class="steps"><span><em>1</em>Sign in or sign up</span><span><em>2</em>Pay securely</span><span><em>3</em>Start learning</span></div>' +
        '<p class="trust">' + icon("lock") + "Secure payment by Razorpay · UPI, cards, net banking</p>"
      : '<span class="pay" aria-disabled="true">Enrolment closed right now</span>' +
        '<p class="trust">This course isn\'t open for enrolment at the moment.</p>';
    return (
      '<div class="head"><span class="tag"><b></b>' + (off ? "Launch offer · " + off + "% off" : "Enrolment open") + "</span>" +
      "<h2>" + esc(p.name) + "</h2>" +
      (p.courses && p.courses.length && p.courses[0] !== p.name ? '<p class="sub">Includes: ' + esc(p.courses.join(", ")) + "</p>" : "") +
      "</div>" +
      '<div class="body">' +
      '<div class="price"><span class="lbl">' + (off ? "Launch price" : "Course fee") + '</span><span class="now">' + inr(p.price) + "</span>" +
      (off ? '<span class="was">' + inr(p.originalPrice) + '</span><span class="off">Save ' + inr(p.originalPrice - p.price) + "</span>" : "") +
      "</div>" +
      '<div class="facts">' +
      facts.map(function (f) {
        return '<div class="fact">' + icon(f[0]) + "<span><small>" + f[1] + "</small><b>" + esc(f[2]) + "</b></span></div>";
      }).join("") +
      "</div>" +
      (p.description ? '<p class="desc">' + esc(p.description) + "</p>" : "") +
      (chips.length ? "<h3>What's included</h3><div class=\"chips\">" + chips.join("") + "</div>" : "") +
      pay +
      waLink(p.name) +
      "</div>"
    );
  }

  function open(slug) {
    if (!LMS) return console.error("AadiCheckout: set data-lms on the script tag");
    lastFocus = document.activeElement;
    ensureHost();
    message('<div class="spin" aria-hidden="true"></div>Loading course details…');
    document.documentElement.style.overflow = "hidden";
    load(slug).then(
      function (p) {
        if (root.firstChild) render(packageHtml(p, slug), p.name);
      },
      function (err) {
        if (!root.firstChild) return;
        message(
          err.message === "missing"
            ? "This course isn't available for online enrolment right now."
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
