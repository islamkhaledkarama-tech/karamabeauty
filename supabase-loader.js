// Karama storefront: load products from Supabase (v5 — 2026-11-28)
// Adds: multi-image gallery in product modal, customer reviews (stars),
// homepage sections, advanced filters, favorites, coupons.
// Keeps the built-in catalog as fallback if the fetch fails.
(function () {
  var cfg = window.KARAMA_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;

  var COLORS = [
    "from-amber-100 to-orange-50",
    "from-rose-100 to-pink-50",
    "from-emerald-100 to-teal-50",
    "from-sky-100 to-indigo-50",
    "from-violet-100 to-purple-50",
    "from-lime-100 to-green-50"
  ];

  var HEADERS = { apikey: cfg.SUPABASE_ANON_KEY, Authorization: "Bearer " + cfg.SUPABASE_ANON_KEY };

  function iconFor(cat, name) {
    var s = (cat + " " + name).toLowerCase();
    if (s.indexOf("perfume") > -1 || s.indexOf("fragrance") > -1 || s.indexOf("spray") > -1 || s.indexOf("splash") > -1) return "perfume";
    if (s.indexOf("serum") > -1 || s.indexOf("oil") > -1) return "serum";
    if (s.indexOf("makeup") > -1 || s.indexOf("lip") > -1 || s.indexOf("nail") > -1 || s.indexOf("lash") > -1 || s.indexOf("mascara") > -1 || s.indexOf("foundation") > -1) return "makeup";
    if (s.indexOf("bundle") > -1 || s.indexOf("kit") > -1 || s.indexOf("trio") > -1 || s.indexOf("routine") > -1) return "bundle";
    return "cream";
  }

  function starsHTML(avg, size) {
    var full = Math.round(avg || 0);
    var out = "";
    for (var i = 1; i <= 5; i++) {
      out += '<span style="color:' + (i <= full ? "#c9a24b" : "#d6d3d1") + ';font-size:' + (size || 13) + 'px;">★</span>';
    }
    return out;
  }

  function mapRow(r, i) {
    var cat = r.category || "الكل";
    var name = r.name || "";
    return {
      id: String(r.sku),
      name: name,
      category: cat,
      isBundle: !!r.is_bundle || /bundle|kit|trio|routine|gift set/i.test(name),
      oldPrice: Number(r.old_price) || 0,
      newPrice: Number(r.new_price) || 0,
      stock: Number(r.stock) || 0,
      badge: r.badge || "",
      tags: Array.isArray(r.tags) ? r.tags : [],
      shortDesc: r.short_desc || "",
      icon: iconFor(cat, name),
      color: COLORS[i % COLORS.length],
      details: (r.details && typeof r.details === "object") ? r.details : {},
      imageUrl: r.image_url || "",
      updatedAt: r.updated_at || "",
      images: [],
      ratingAvg: 0,
      ratingCount: 0
    };
  }

  // ---------- Favorites ----------
  var FAV_KEY = "karama_favs_v1";
  function getFavs() { try { return JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); } catch (e) { return []; } }
  function isFav(id) { return getFavs().indexOf(id) > -1; }
  window.toggleFav = function (id, btn) {
    var favs = getFavs();
    var i = favs.indexOf(id);
    if (i > -1) { favs.splice(i, 1); } else { favs.push(id); }
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {}
    if (btn) btn.textContent = i > -1 ? "♡" : "♥";
    if (window.KARAMA_FILTERS && window.KARAMA_FILTERS.favsOnly) window.renderProducts();
  };

  // Product card: same markup as the original, with a real photo when available,
  // plus a star-rating line when the product has customer reviews
  window.productCardHTML = function (p) {
    var saving = p.oldPrice > p.newPrice ? Math.round(((p.oldPrice - p.newPrice) / p.oldPrice) * 100) : 0;
    var visual = p.imageUrl
      ? '<img src="' + p.imageUrl + '" alt="" loading="lazy" class="absolute inset-0 h-full w-full object-cover" onerror="this.style.display=\'none\'">'
      : getProductIllustration(p.icon);
    var ratingLine = p.ratingCount > 0
      ? '<div class="mb-2">' + starsHTML(p.ratingAvg, 12) + ' <span class="text-[11px] text-stone-400 font-bold">(' + p.ratingCount + ')</span></div>'
      : '';
    return '<article class="bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col">'
      + '<div onclick="openProductModal(\'' + p.id + '\')" class="cursor-pointer relative h-44 bg-gradient-to-br ' + p.color + ' flex items-center justify-center border-b border-stone-100">'
      + (p.badge ? '<span class="absolute top-3 right-3 z-10 bg-brand-ink/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">' + p.badge + '</span>' : '')
      + (saving > 0 ? '<span class="absolute top-3 left-3 z-10 bg-white/90 text-rose-700 text-[11px] font-extrabold px-2 py-1 rounded-full border border-rose-100">خصم ' + saving + '%</span>' : '')
      + '<button onclick="event.stopPropagation();toggleFav(\'' + p.id + '\',this)" title="المفضلة" class="absolute bottom-3 left-3 z-10 w-8 h-8 rounded-full bg-white/90 border border-stone-200 text-rose-600 text-base leading-none flex items-center justify-center">' + (isFav(p.id) ? "♥" : "♡") + '</button>'
      + visual
      + '</div>'
      + '<div class="p-4 flex-1 flex flex-col">'
      + '<span class="text-[11px] font-bold text-brand-gold mb-1">' + p.category + '</span>'
      + '<h4 onclick="openProductModal(\'' + p.id + '\')" class="karama-card-title cursor-pointer font-extrabold text-sm sm:text-base leading-snug mb-1.5 hover:text-brand-gold transition">' + p.name + '</h4>'
      + ratingLine
      + '<p class="karama-card-desc text-xs text-brand-muted leading-relaxed mb-3 flex-1">' + p.shortDesc + '</p>'
      + '<div class="flex items-center justify-between gap-2 pt-3 border-t border-stone-100">'
      + '<div><span class="font-extrabold text-base text-brand-ink">' + formatEGP(p.newPrice) + '</span>'
      + (p.oldPrice > p.newPrice ? '<span class="block text-[11px] text-stone-400 line-through">' + formatEGP(p.oldPrice) + '</span>' : '')
      + '</div>'
      + '<div class="flex gap-1.5">'
      + '<button onclick="openProductModal(\'' + p.id + '\')" class="px-3 py-2 rounded-xl border border-stone-200 text-xs font-bold hover:bg-stone-50 transition">التفاصيل</button>'
      + '<button onclick="addToCart(\'' + p.id + '\')" class="px-3.5 py-2 rounded-xl bg-brand-ink hover:bg-brand-gold text-white text-xs font-bold transition">أضف للسلة</button>'
      + '</div></div></div></article>';
  };

  // ---------- Reviews ----------
  function fetchReviewsFor(sku) {
    var url = cfg.SUPABASE_URL + "/rest/v1/reviews?select=customer_name,rating,comment,created_at&sku=eq." + encodeURIComponent(sku) + "&order=created_at.desc&limit=50";
    return fetch(url, { headers: HEADERS }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  }

  function renderReviews(box, reviews) {
    box.innerHTML = "";
    if (!reviews.length) {
      var empty = document.createElement("p");
      empty.style.cssText = "font-size:12px;color:#a8a29e;";
      empty.textContent = "لسه مفيش تقييمات للمنتج ده — كن أول من يقيّم.";
      box.appendChild(empty);
      return;
    }
    reviews.forEach(function (rv) {
      var item = document.createElement("div");
      item.style.cssText = "border-bottom:1px solid #f5f0ea;padding:8px 0;";
      var head = document.createElement("div");
      head.style.cssText = "display:flex;justify-content:space-between;align-items:center;";
      var nm = document.createElement("span");
      nm.style.cssText = "font-weight:800;font-size:12px;color:#1c1917;";
      nm.textContent = rv.customer_name || "عميل";
      var st = document.createElement("span");
      st.innerHTML = starsHTML(rv.rating, 12);
      head.appendChild(nm); head.appendChild(st);
      item.appendChild(head);
      if (rv.comment) {
        var cm = document.createElement("p");
        cm.style.cssText = "font-size:12px;color:#57534e;line-height:1.8;margin-top:2px;";
        cm.textContent = rv.comment;
        item.appendChild(cm);
      }
      box.appendChild(item);
    });
  }

  function appendReviewsSection(body, p) {
    try {
      var wrap = document.createElement("div");
      wrap.style.cssText = "margin-top:16px;border-top:1px solid #f5f0ea;padding-top:12px;";
      var title = document.createElement("p");
      title.style.cssText = "font-weight:800;font-size:14px;color:#1c1917;margin-bottom:6px;";
      title.textContent = "⭐ تقييمات العملاء";
      wrap.appendChild(title);
      if (p.ratingCount > 0) {
        var avg = document.createElement("div");
        avg.style.cssText = "margin-bottom:8px;font-size:12px;color:#78716c;font-weight:700;";
        avg.innerHTML = starsHTML(p.ratingAvg, 14) + " " + p.ratingAvg.toFixed(1) + " من 5 (" + p.ratingCount + " تقييم)";
        wrap.appendChild(avg);
      }
      var list = document.createElement("div");
      wrap.appendChild(list);
      fetchReviewsFor(p.id).then(function (revs) { renderReviews(list, revs); });

      // Add-review form
      var form = document.createElement("div");
      form.style.cssText = "margin-top:10px;background:#faf7f2;border:1px solid #f0e6da;border-radius:12px;padding:10px;";
      var fTitle = document.createElement("p");
      fTitle.style.cssText = "font-weight:800;font-size:12px;margin-bottom:6px;color:#4a112f;";
      fTitle.textContent = "قيّم المنتج";
      form.appendChild(fTitle);
      var nameIn = document.createElement("input");
      nameIn.placeholder = "اسمك";
      nameIn.style.cssText = "width:100%;border:1px solid #e7e5e4;border-radius:8px;padding:7px 10px;font-size:12px;margin-bottom:6px;background:#fff;";
      form.appendChild(nameIn);
      var chosen = 5;
      var starRow = document.createElement("div");
      starRow.style.cssText = "margin-bottom:6px;";
      var starBtns = [];
      function paintStars() {
        starBtns.forEach(function (b, idx) { b.style.color = idx < chosen ? "#c9a24b" : "#d6d3d1"; });
      }
      for (var s = 1; s <= 5; s++) {
        (function (val) {
          var b = document.createElement("button");
          b.type = "button";
          b.textContent = "★";
          b.style.cssText = "font-size:22px;line-height:1;background:none;border:none;cursor:pointer;padding:0 2px;";
          b.onclick = function () { chosen = val; paintStars(); };
          starBtns.push(b); starRow.appendChild(b);
        })(s);
      }
      paintStars();
      form.appendChild(starRow);
      var commentIn = document.createElement("textarea");
      commentIn.placeholder = "رأيك في المنتج (اختياري)";
      commentIn.rows = 2;
      commentIn.style.cssText = "width:100%;border:1px solid #e7e5e4;border-radius:8px;padding:7px 10px;font-size:12px;margin-bottom:6px;background:#fff;resize:vertical;";
      form.appendChild(commentIn);
      var submit = document.createElement("button");
      submit.type = "button";
      submit.textContent = "إرسال التقييم";
      submit.style.cssText = "background:#4a112f;color:#fff;font-weight:800;font-size:12px;padding:8px 16px;border-radius:10px;border:none;cursor:pointer;";
      var msg = document.createElement("p");
      msg.style.cssText = "font-size:11px;margin-top:6px;font-weight:700;";
      submit.onclick = function () {
        var nm = nameIn.value.trim();
        if (!nm) { msg.style.color = "#be123c"; msg.textContent = "اكتب اسمك الأول."; return; }
        submit.disabled = true;
        fetch(cfg.SUPABASE_URL + "/rest/v1/reviews", {
          method: "POST",
          headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=minimal" }, HEADERS),
          body: JSON.stringify({ sku: p.id, customer_name: nm, rating: chosen, comment: commentIn.value.trim() })
        }).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          msg.style.color = "#047857"; msg.textContent = "شكراً! تقييمك اتسجل ✅";
          nameIn.value = ""; commentIn.value = "";
          return fetchReviewsFor(p.id);
        }).then(function (revs) {
          renderReviews(list, revs);
          p.ratingCount = revs.length;
          p.ratingAvg = revs.length ? revs.reduce(function (a, x) { return a + x.rating; }, 0) / revs.length : 0;
        }).catch(function () {
          msg.style.color = "#be123c"; msg.textContent = "حصلت مشكلة، جرّب تاني.";
        }).finally(function () { submit.disabled = false; });
      };
      form.appendChild(submit);
      form.appendChild(msg);
      wrap.appendChild(form);
      body.appendChild(wrap);
    } catch (e) { /* reviews never break the modal */ }
  }

  // ---------- Product modal: gallery + description + reviews ----------
  var _openProductModal = window.openProductModal;
  window.openProductModal = function (id) {
    _openProductModal(id);
    var p = PRODUCTS.find(function (x) { return x.id === id; });
    if (!p) return;
    var body = document.getElementById("product-modal-body");
    if (!body) return;
    try {
      var imgs = (p.images && p.images.length) ? p.images : (p.imageUrl ? [p.imageUrl] : []);
      if (imgs.length) {
        var svg = body.querySelector("svg");
        var holder = svg ? svg.parentElement : body.firstElementChild;
        if (holder) {
          holder.innerHTML = "";
          holder.style.height = "auto";
          var main = document.createElement("img");
          main.src = imgs[0];
          main.alt = "";
          main.style.cssText = "width:100%;max-height:280px;object-fit:cover;border-radius:12px;display:block;";
          holder.appendChild(main);
          if (imgs.length > 1) {
            var thumbs = document.createElement("div");
            thumbs.style.cssText = "display:flex;gap:6px;margin-top:8px;overflow-x:auto;padding-bottom:2px;";
            imgs.forEach(function (src, idx) {
              var t = document.createElement("img");
              t.src = src;
              t.alt = "";
              t.loading = "lazy";
              t.style.cssText = "width:56px;height:56px;object-fit:cover;border-radius:8px;cursor:pointer;flex:none;border:2px solid " + (idx === 0 ? "#c9a24b" : "transparent") + ";";
              t.onclick = function () {
                main.src = src;
                Array.prototype.forEach.call(thumbs.children, function (c) { c.style.borderColor = "transparent"; });
                t.style.borderColor = "#c9a24b";
              };
              thumbs.appendChild(t);
            });
            holder.appendChild(thumbs);
          }
        }
      }
    } catch (e) { /* gallery never breaks the modal */ }
    var desc = p.details && p.details.description_ar;
    if (desc) {
      var d = document.createElement("div");
      d.style.cssText = "margin-top:14px;font-size:13px;line-height:1.9;color:#44403c;white-space:pre-line;border-top:1px solid #f5f0ea;padding-top:12px;";
      d.textContent = desc;
      body.appendChild(d);
    }
    appendReviewsSection(body, p);
  };

  // ---------- Homepage sections ----------
  function sectionRow(title, items) {
    if (!items.length) return "";
    var cards = items.map(function (p) {
      return '<div style="min-width:240px;max-width:240px;flex:none;">' + window.productCardHTML(p) + '</div>';
    }).join("");
    return '<section class="max-w-6xl mx-auto px-4 pt-8">'
      + '<h3 class="karama-section-title text-2xl font-extrabold mb-4" style="color:#4a112f;">' + title + '</h3>'
      + '<div class="karama-hscroll flex gap-4 overflow-x-auto no-scrollbar pb-2">' + cards + '</div></section>';
  }

  function renderHomeSections() {
    try {
      if (document.getElementById("karama-home-sections")) return;
      var catalog = document.getElementById("catalog");
      if (!catalog || !PRODUCTS.length) return;
      var real = PRODUCTS.filter(function (p) { return p.id !== "sample-10ml" && p.newPrice > 0; });
      var best = real.slice().sort(function (a, b) {
        var sa = a.oldPrice > a.newPrice ? (a.oldPrice - a.newPrice) / a.oldPrice : 0;
        var sb = b.oldPrice > b.newPrice ? (b.oldPrice - b.newPrice) / b.oldPrice : 0;
        return sb - sa;
      }).slice(0, 10);
      var fresh = real.slice().sort(function (a, b) {
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      }).slice(0, 10);
      var wrap = document.createElement("div");
      wrap.id = "karama-home-sections";
      wrap.innerHTML = sectionRow("🔥 الأكثر مبيعاً", best) + sectionRow("✨ وصل حديثاً", fresh);
      catalog.parentNode.insertBefore(wrap, catalog);
    } catch (e) { /* sections never break the page */ }
  }

  // ---------- Advanced filters ----------
  window.KARAMA_FILTERS = { min: 0, max: 0, sort: "default", offersOnly: false, favsOnly: false, brand: "" };
  window.renderProducts = function () {
    var qEl = document.getElementById("search-input");
    var q = qEl ? qEl.value.trim().toLowerCase() : "";
    var f = window.KARAMA_FILTERS;
    var favs = getFavs();
    var filtered = PRODUCTS.filter(function (p) {
      var matchCat = (typeof activeCategory === "undefined") || activeCategory === "الكل" || p.category === activeCategory;
      var matchQ = !q || p.name.toLowerCase().includes(q) || (p.shortDesc || "").toLowerCase().includes(q) || (p.tags || []).some(function (t) { return String(t).toLowerCase().includes(q); });
      var matchPrice = (!f.min || p.newPrice >= f.min) && (!f.max || p.newPrice <= f.max);
      var matchOffers = !f.offersOnly || p.oldPrice > p.newPrice;
      var matchFavs = !f.favsOnly || favs.indexOf(p.id) > -1;
      var matchBrand = !f.brand || p.name.toLowerCase().indexOf(f.brand.toLowerCase()) === 0;
      return matchCat && matchQ && matchPrice && matchOffers && matchFavs && matchBrand;
    });
    if (f.sort === "price-asc") filtered.sort(function (a, b) { return a.newPrice - b.newPrice; });
    if (f.sort === "price-desc") filtered.sort(function (a, b) { return b.newPrice - a.newPrice; });
    if (f.sort === "discount") filtered.sort(function (a, b) {
      var sa = a.oldPrice > a.newPrice ? (a.oldPrice - a.newPrice) / a.oldPrice : 0;
      var sb = b.oldPrice > b.newPrice ? (b.oldPrice - b.newPrice) / b.oldPrice : 0;
      return sb - sa;
    });
    var grid = document.getElementById("products-grid");
    var empty = document.getElementById("empty-state");
    var countEl = document.getElementById("catalog-count");
    if (countEl) countEl.textContent = filtered.length.toLocaleString("ar-EG") + " منتج";
    if (!grid) return;
    if (!filtered.length) { grid.innerHTML = ""; if (empty) empty.classList.remove("hidden"); }
    else { if (empty) empty.classList.add("hidden"); grid.innerHTML = filtered.map(window.productCardHTML).join(""); }
  };

  function renderFilterBar() {
    try {
      if (document.getElementById("karama-filters")) return;
      var tabs = document.getElementById("category-tabs");
      if (!tabs) return;
      var bar = document.createElement("div");
      bar.id = "karama-filters";
      bar.className = "flex flex-wrap items-center gap-2 mb-5 text-xs font-bold";
      bar.innerHTML =
        '<input id="flt-min" type="number" min="0" placeholder="السعر من" class="border border-stone-300 rounded-xl px-3 py-2 w-24 bg-white">'
        + '<input id="flt-max" type="number" min="0" placeholder="السعر إلى" class="border border-stone-300 rounded-xl px-3 py-2 w-24 bg-white">'
        + '<select id="flt-sort" class="border border-stone-300 rounded-xl px-3 py-2 bg-white">'
        + '<option value="default">الترتيب: الافتراضي</option>'
        + '<option value="price-asc">السعر: من الأقل</option>'
        + '<option value="price-desc">السعر: من الأعلى</option>'
        + '<option value="discount">الأعلى خصماً</option></select>'
        + '<select id="flt-brand" class="border border-stone-300 rounded-xl px-3 py-2 bg-white">'
        + '<option value="">البراند: الكل</option>'
        + ["Golden", "Energy", "Morfose", "Ardell", "Redrings", "Oriense", "Deomania", "Souvenir", "Carroten", "KISS", "Slazenger", "Modish", "Lilien", "ZeroFrizz", "Schick", "Fashkool", "Gabrini", "Momento", "Revlon", "Cabana", "Calypso"].map(function (b) { return '<option value="' + b + '">' + b + '</option>'; }).join("")
        + '</select>'
        + '<label class="flex items-center gap-1.5 bg-white border border-stone-300 rounded-xl px-3 py-2 cursor-pointer"><input id="flt-offers" type="checkbox"> العروض فقط</label>'
        + '<label class="flex items-center gap-1.5 bg-white border border-stone-300 rounded-xl px-3 py-2 cursor-pointer"><input id="flt-favs" type="checkbox"> ♥ المفضلة</label>';
      tabs.parentNode.insertBefore(bar, tabs.nextSibling);
      function apply() {
        window.KARAMA_FILTERS.min = Number(document.getElementById("flt-min").value) || 0;
        window.KARAMA_FILTERS.max = Number(document.getElementById("flt-max").value) || 0;
        window.KARAMA_FILTERS.sort = document.getElementById("flt-sort").value;
        window.KARAMA_FILTERS.offersOnly = document.getElementById("flt-offers").checked;
        window.KARAMA_FILTERS.favsOnly = document.getElementById("flt-favs").checked;
        window.KARAMA_FILTERS.brand = document.getElementById("flt-brand").value;
        window.renderProducts();
      }
      ["flt-min", "flt-max", "flt-sort", "flt-offers", "flt-favs", "flt-brand"].forEach(function (id) {
        var el = document.getElementById(id);
        el.addEventListener("change", apply);
        el.addEventListener("input", apply);
      });
    } catch (e) { /* filters never break the page */ }
  }

  // ---------- Data loading ----------
  function fetchPage(offset) {
    var url = cfg.SUPABASE_URL + "/rest/v1/products?select=sku,name,category,old_price,new_price,stock,badge,short_desc,image_url,is_bundle,tags,details,updated_at&stock=gt.0&order=name.asc&limit=1000&offset=" + offset;
    return fetch(url, { headers: HEADERS })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }

  function loadAll(offset, acc) {
    return fetchPage(offset).then(function (rows) {
      acc = acc.concat(rows);
      if (rows.length === 1000) return loadAll(offset + 1000, acc);
      return acc;
    });
  }

  function loadImagesMap() {
    return fetch("/images.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
  }

  function loadRatingAggregates() {
    var url = cfg.SUPABASE_URL + "/rest/v1/reviews?select=sku,rating&limit=10000";
    return fetch(url, { headers: HEADERS }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  }

  // Save each checkout order to Supabase (public.orders) before WhatsApp opens.
  // Fire-and-forget: a failed insert never blocks the WhatsApp order.
  var _submitWhatsAppOrder = window.submitWhatsAppOrder;
  if (typeof _submitWhatsAppOrder === "function") {
    window.submitWhatsAppOrder = function (e) {
      var _payEl = document.querySelector('input[name="payment"]:checked');
      if (_payEl && _payEl.value === "card" && cart && cart.length) {
        e.preventDefault();
        var govParts2 = document.getElementById("cust-gov").value.split("|");
        var subtotal2 = 0;
        var items2 = cart.map(function (entry) {
          var p = PRODUCTS.find(function (x) { return x.id === entry.id; });
          var price = p ? p.newPrice : 0;
          subtotal2 += price * entry.qty;
          return { sku: entry.id, name: p ? p.name : entry.id, qty: entry.qty, price: price, line_total: price * entry.qty };
        });
        var rate2 = (typeof PREPAID_DISCOUNT_RATE !== "undefined") ? PREPAID_DISCOUNT_RATE : 0.05;
        var threshold2 = (typeof FREE_SHIPPING_THRESHOLD !== "undefined") ? FREE_SHIPPING_THRESHOLD : 1000;
        var discount2 = 0;
        try { if (typeof appliedCoupon !== "undefined" && appliedCoupon && typeof COUPONS !== "undefined" && COUPONS[appliedCoupon]) discount2 += Math.round(subtotal2 * COUPONS[appliedCoupon]); } catch (err2) {}
        var shipping2 = subtotal2 >= threshold2 ? 0 : Number(govParts2[1]);
        var gift2 = (typeof window.karamaGiftFee === "function" ? window.karamaGiftFee() : 0);
        if (gift2) { items2.push({ sku: "gift-wrap", name: "تغليف هدايا 🎁", qty: 1, price: gift2, line_total: gift2 }); subtotal2 += gift2; }
        if (subtotal2 >= 1500) items2.push({ sku: "free-gift", name: "🎁 هدية مجانية: Redrings Cotton Buds 100pcs", qty: 1, price: 0, line_total: 0 });
        var total2 = subtotal2 - discount2 + shipping2;
        var order2 = {
          user_id: (typeof window.karamaUserId === "function" ? window.karamaUserId() : null),
          customer_name: document.getElementById("cust-name").value.trim(),
          customer_phone: document.getElementById("cust-phone").value.trim(),
          governorate: govParts2[0],
          address: document.getElementById("cust-address").value.trim(),
          payment_method: "الدفع بالكارت (Paymob)",
          items: items2,
          subtotal: subtotal2,
          discount: discount2,
          shipping: shipping2,
          total: total2
        };
        fetch(cfg.SUPABASE_URL + "/rest/v1/orders", {
          method: "POST",
          headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=representation" }, HEADERS),
          body: JSON.stringify(order2)
        }).then(function (r) { return r.json(); }).then(function (rows) {
          var oid = rows && rows[0] && rows[0].id;
          if (!oid) throw new Error("order save failed");
          return fetch(cfg.SUPABASE_URL + "/functions/v1/paymob-create-payment", {
            method: "POST",
            headers: Object.assign({ "Content-Type": "application/json" }, HEADERS),
            body: JSON.stringify({ amount: total2, order_id: oid, customer_name: order2.customer_name, customer_phone: order2.customer_phone })
          });
        }).then(function (r) { return r.json(); }).then(function (res) {
          if (res && res.iframe_url) { window.location.href = res.iframe_url; }
          else { throw new Error("no iframe"); }
        }).catch(function () {
          alert("الدفع بالكارت غير متاح حالياً، هنكمل طلبك عبر واتساب.");
          _submitWhatsAppOrder(e);
        });
        return;
      }
      try {
        if (cart && cart.length) {
          var govParts = document.getElementById("cust-gov").value.split("|");
          var payment = document.querySelector('input[name="payment"]:checked').value;
          var subtotal = 0;
          var items = cart.map(function (entry) {
            var p = PRODUCTS.find(function (x) { return x.id === entry.id; });
            var price = p ? p.newPrice : 0;
            subtotal += price * entry.qty;
            return { sku: entry.id, name: p ? p.name : entry.id, qty: entry.qty, price: price, line_total: price * entry.qty };
          });
          var rate = (typeof PREPAID_DISCOUNT_RATE !== "undefined") ? PREPAID_DISCOUNT_RATE : 0.05;
          var threshold = (typeof FREE_SHIPPING_THRESHOLD !== "undefined") ? FREE_SHIPPING_THRESHOLD : 1000;
          var discount = payment === "cod" ? Math.round(subtotal * rate) : 0;
          try { if (typeof appliedCoupon !== "undefined" && appliedCoupon && typeof COUPONS !== "undefined" && COUPONS[appliedCoupon]) discount += Math.round(subtotal * COUPONS[appliedCoupon]); } catch (e) {}
          var shipping = subtotal >= threshold ? 0 : Number(govParts[1]);
          var giftFee = (typeof window.karamaGiftFee === "function" ? window.karamaGiftFee() : 0);
          if (giftFee) { items.push({ sku: "gift-wrap", name: "تغليف هدايا 🎁", qty: 1, price: giftFee, line_total: giftFee }); subtotal += giftFee; }
          if (subtotal >= 1500) items.push({ sku: "free-gift", name: "🎁 هدية مجانية: Redrings Cotton Buds 100pcs", qty: 1, price: 0, line_total: 0 });
          var order = {
            user_id: (typeof window.karamaUserId === "function" ? window.karamaUserId() : null),
            customer_name: document.getElementById("cust-name").value.trim(),
            customer_phone: document.getElementById("cust-phone").value.trim(),
            governorate: govParts[0],
            address: document.getElementById("cust-address").value.trim(),
            payment_method: payment === "prepaid" ? "إنستاباي / محفظة إلكترونية" : "الدفع عند الاستلام",
            items: items,
            subtotal: subtotal,
            discount: discount,
            shipping: shipping,
            total: subtotal - discount + shipping
          };
          fetch(cfg.SUPABASE_URL + "/rest/v1/orders", {
            method: "POST",
            keepalive: true,
            headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=minimal" }, HEADERS),
            body: JSON.stringify(order)
          }).catch(function () {});
        }
      } catch (err) { /* never block checkout */ }
      return _submitWhatsAppOrder(e);
    };
  }

  // Keep the original sample product: the cart upsell references it by id
  var sampleProduct = PRODUCTS.find(function (p) { return p.id === "sample-10ml"; });

  Promise.all([loadAll(0, []), loadImagesMap(), loadRatingAggregates()]).then(function (res) {
    var rows = res[0], imagesMap = res[1] || {}, ratings = res[2] || [];
    if (!rows.length) return;
    var agg = {};
    ratings.forEach(function (r) {
      var k = String(r.sku);
      if (!agg[k]) agg[k] = { sum: 0, n: 0 };
      agg[k].sum += Number(r.rating) || 0; agg[k].n++;
    });
    var mapped = rows.map(function (r, i) {
      var p = mapRow(r, i);
      if (imagesMap[p.id]) p.images = imagesMap[p.id];
      if (agg[p.id]) { p.ratingCount = agg[p.id].n; p.ratingAvg = agg[p.id].sum / agg[p.id].n; }
      return p;
    });
    if (sampleProduct && !mapped.some(function (p) { return p.id === "sample-10ml"; })) mapped.push(sampleProduct);
    PRODUCTS.length = 0;
    Array.prototype.push.apply(PRODUCTS, mapped);
    var cats = [];
    mapped.forEach(function (p) { if (cats.indexOf(p.category) === -1) cats.push(p.category); });
    cats.sort();
    CATEGORIES.length = 0;
    CATEGORIES.push("الكل");
    Array.prototype.push.apply(CATEGORIES, cats);
    cart = cart.filter(function (i) { return PRODUCTS.some(function (p) { return p.id === i.id; }); });
    saveCart();
    renderCategoryTabs();
    renderBundles();
    renderProducts();
    renderCart();
    renderHomeSections();
    renderFilterBar();
  }).catch(function (e) { console.warn("Supabase products load failed, keeping built-in catalog.", e); });

  // ---------- Customer accounts + loyalty ----------
  var SESSION_KEY = "karama_session_v1";
  function getSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; } }
  function setSession(sess) { try { sess ? localStorage.setItem(SESSION_KEY, JSON.stringify(sess)) : localStorage.removeItem(SESSION_KEY); } catch (e) {} }
  function authHeaders() {
    var sess = getSession();
    return sess ? { apikey: cfg.SUPABASE_ANON_KEY, Authorization: "Bearer " + sess.access_token } : HEADERS;
  }
  window.karamaUserId = function () { var sess = getSession(); return sess && sess.user ? sess.user.id : null; };

  function authFetch(path, body) {
    return fetch(cfg.SUPABASE_URL + path, {
      method: "POST",
      headers: { apikey: cfg.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); });
  }

  function upsertProfile(name, phone) {
    var sess = getSession();
    if (!sess || !sess.user) return Promise.resolve();
    return fetch(cfg.SUPABASE_URL + "/rest/v1/profiles", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, authHeaders()),
      body: JSON.stringify({ id: sess.user.id, email: sess.user.email, full_name: name || null, phone: phone || null })
    }).catch(function () {});
  }

  function fetchProfile() {
    var sess = getSession();
    if (!sess || !sess.user) return Promise.resolve(null);
    return fetch(cfg.SUPABASE_URL + "/rest/v1/profiles?id=eq." + sess.user.id + "&select=*", { headers: authHeaders() })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) { return rows && rows[0] ? rows[0] : null; })
      .catch(function () { return null; });
  }

  function fetchMyOrders() {
    var sess = getSession();
    if (!sess || !sess.user) return Promise.resolve([]);
    return fetch(cfg.SUPABASE_URL + "/rest/v1/orders?user_id=eq." + sess.user.id + "&select=id,created_at,total,status,tracking_number&order=created_at.desc&limit=20", { headers: authHeaders() })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; });
  }

  function prefillCheckout() {
    fetchProfile().then(function (p) {
      if (!p) return;
      var n = document.getElementById("cust-name"), ph = document.getElementById("cust-phone");
      if (n && p.full_name && !n.value) n.value = p.full_name;
      if (ph && p.phone && !ph.value) ph.value = p.phone;
    });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function openAccountModal() {
    var old = document.getElementById("account-modal");
    if (old) old.remove();
    var overlay = el("div", "fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4");
    overlay.id = "account-modal";
    var box = el("div", "bg-white rounded-2xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto");
    var head = el("div", "flex items-center justify-between mb-4");
    head.appendChild(el("h3", "font-black text-lg text-[#4a112f]", "👤 حسابي"));
    var closeBtn = el("button", "text-2xl leading-none px-2", "×");
    closeBtn.onclick = function () { overlay.remove(); };
    head.appendChild(closeBtn);
    box.appendChild(head);
    var body = el("div");
    box.appendChild(body);
    overlay.appendChild(box);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);

    var sess = getSession();
    if (!sess) {
      var mode = "login";
      var tabs = el("div", "flex gap-2 mb-4");
      var loginTab = el("button", "flex-1 py-2 rounded-xl font-bold bg-[#4a112f] text-white", "تسجيل الدخول");
      var signupTab = el("button", "flex-1 py-2 rounded-xl font-bold bg-stone-100", "حساب جديد");
      tabs.appendChild(loginTab); tabs.appendChild(signupTab);
      body.appendChild(tabs);
      var form = el("div", "space-y-3");
      var nameIn = el("input", "w-full border rounded-xl px-3 py-2"); nameIn.placeholder = "الاسم بالكامل"; nameIn.style.display = "none";
      var phoneIn = el("input", "w-full border rounded-xl px-3 py-2"); phoneIn.placeholder = "رقم الموبايل"; phoneIn.style.display = "none";
      var emailIn = el("input", "w-full border rounded-xl px-3 py-2"); emailIn.placeholder = "البريد الإلكتروني"; emailIn.type = "email";
      var passIn = el("input", "w-full border rounded-xl px-3 py-2"); passIn.placeholder = "كلمة المرور"; passIn.type = "password";
      var msg = el("p", "text-sm text-red-600");
      var submit = el("button", "w-full py-2.5 rounded-xl font-black bg-[#B8894A] text-white", "دخول");
      form.appendChild(nameIn); form.appendChild(phoneIn); form.appendChild(emailIn); form.appendChild(passIn); form.appendChild(msg); form.appendChild(submit);
      body.appendChild(form);
      body.appendChild(el("p", "text-xs text-stone-500 mt-3", "حسابك بيخليك تتابع طلباتك وتجمع نقاط ولاء: كل 10 ج.م من طلباتك المدفوعة = نقطة."));

      function setMode(m) {
        mode = m;
        var isSignup = m === "signup";
        nameIn.style.display = isSignup ? "" : "none";
        phoneIn.style.display = isSignup ? "" : "none";
        loginTab.className = "flex-1 py-2 rounded-xl font-bold " + (isSignup ? "bg-stone-100" : "bg-[#4a112f] text-white");
        signupTab.className = "flex-1 py-2 rounded-xl font-bold " + (isSignup ? "bg-[#4a112f] text-white" : "bg-stone-100");
        submit.textContent = isSignup ? "إنشاء الحساب" : "دخول";
        msg.textContent = "";
      }
      loginTab.onclick = function () { setMode("login"); };
      signupTab.onclick = function () { setMode("signup"); };

      submit.onclick = function () {
        msg.textContent = "";
        submit.disabled = true;
        var email = emailIn.value.trim(), password = passIn.value;
        if (!email || !password) { msg.textContent = "دخل الإيميل وكلمة المرور."; submit.disabled = false; return; }
        var req = mode === "signup"
          ? authFetch("/auth/v1/signup", { email: email, password: password })
          : authFetch("/auth/v1/token?grant_type=password", { email: email, password: password });
        req.then(function (res) {
          submit.disabled = false;
          if (!res.ok) { msg.textContent = (res.data && (res.data.msg || res.data.message)) || "حصل خطأ، جرب تاني."; return; }
          if (mode === "signup" && !res.data.access_token) {
            msg.className = "text-sm text-emerald-700";
            msg.textContent = "تم إنشاء الحساب! افتح إيميلك ودوس على رابط التأكيد وبعدين سجل دخول.";
            setMode("login");
            return;
          }
          setSession({ access_token: res.data.access_token, refresh_token: res.data.refresh_token, user: res.data.user });
          upsertProfile(nameIn.value.trim(), phoneIn.value.trim()).then(function () {
            prefillCheckout();
            overlay.remove();
            openAccountModal();
          });
        }).catch(function () { submit.disabled = false; msg.textContent = "حصل خطأ في الاتصال، جرب تاني."; });
      };
    } else {
      body.appendChild(el("p", "text-sm text-stone-600 mb-1", "مسجل دخول بـ:"));
      body.appendChild(el("p", "font-bold mb-4", sess.user && sess.user.email ? sess.user.email : ""));
      var pointsBox = el("div", "bg-[#faf6ef] border border-[#B8894A]/40 rounded-xl p-3 mb-4 text-center");
      pointsBox.appendChild(el("p", "text-sm text-stone-500", "نقاط الولاء"));
      var pointsVal = el("p", "text-2xl font-black text-[#4a112f]", "…");
      pointsBox.appendChild(pointsVal);
      body.appendChild(pointsBox);
      body.appendChild(el("h4", "font-black mb-2", "طلباتي"));
      var list = el("div", "space-y-2 mb-4");
      list.appendChild(el("p", "text-sm text-stone-500", "جاري التحميل…"));
      body.appendChild(list);
      var logout = el("button", "w-full py-2 rounded-xl font-bold bg-stone-100", "تسجيل الخروج");
      logout.onclick = function () { setSession(null); overlay.remove(); };
      body.appendChild(logout);

      fetchMyOrders().then(function (orders) {
        list.innerHTML = "";
        var pts = 0;
        orders.forEach(function (o) {
          if (["paid", "delivered", "completed"].indexOf(o.status) !== -1) pts += Math.floor(Number(o.total || 0) / 10);
        });
        pointsVal.textContent = String(pts) + " نقطة";
        if (!orders.length) { list.appendChild(el("p", "text-sm text-stone-500", "لسه مفيش طلبات على حسابك.")); return; }
        orders.forEach(function (o) {
          var row = el("div", "border rounded-xl p-3 text-sm flex items-center justify-between gap-2");
          var left = el("div");
          left.appendChild(el("p", "font-bold", Number(o.total || 0).toLocaleString("ar-EG") + " ج.م"));
          left.appendChild(el("p", "text-stone-500 text-xs", new Date(o.created_at).toLocaleDateString("ar-EG") + " — " + o.status));
          row.appendChild(left);
          if (o.tracking_number) {
            var a = el("a", "text-[#B8894A] font-bold text-xs", "تتبع الشحنة");
            a.href = "https://bosta.co/tracking/" + encodeURIComponent(o.tracking_number);
            a.target = "_blank"; a.rel = "noopener";
            row.appendChild(a);
          }
          list.appendChild(row);
        });
      });
    }
  }

  function injectAccountButton() {
    if (document.getElementById("account-btn")) return;
    var btn = el("button", "fixed bottom-24 left-4 z-[80] bg-[#4a112f] text-white font-bold px-4 py-2.5 rounded-full shadow-lg", "👤 حسابي");
    btn.id = "account-btn";
    btn.onclick = openAccountModal;
    document.body.appendChild(btn);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectAccountButton);
  else injectAccountButton();
  prefillCheckout();

})();

// Karama storefront v7 (2026-11-28): complete-your-routine upsells, recently
// viewed, you-may-also-like, product Q&A, cart reminder, product deep links,
// gift-wrap fee in saved orders. Runs after v6; never breaks the page.
(function () {
  var cfg = window.KARAMA_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
  var HEADERS = { apikey: cfg.SUPABASE_ANON_KEY, Authorization: "Bearer " + cfg.SUPABASE_ANON_KEY };
  var GIFT_FEE = 25;
  var RECENT_KEY = "karama_recent_v1";
  var CART_TS_KEY = "karama_cart_ts_v1";

  function giftChecked() {
    var g = document.getElementById("gift-wrap");
    return !!(g && g.checked);
  }
  window.karamaGiftFee = function () { return giftChecked() ? GIFT_FEE : 0; };

  function productsReady() {
    try { return typeof PRODUCTS !== "undefined" && PRODUCTS.length > 20; } catch (e) { return false; }
  }
  function byId(id) {
    try { return PRODUCTS.find(function (p) { return p.id === id; }); } catch (e) { return null; }
  }
  function fmt(n) { try { return formatEGP(n); } catch (e) { return n + " ج.م"; } }

  // ---------- Complete your routine (dynamic cart upsell) ----------
  function renderRoutineUpsell() {
    try {
      if (!productsReady() || typeof cart === "undefined") return;
      var upsell = document.getElementById("cart-upsell");
      if (!upsell) return;
      var box = document.getElementById("karama-routine-upsell");
      if (!box) {
        box = document.createElement("div");
        box.id = "karama-routine-upsell";
        box.style.cssText = "background:#faf7f2;border:1px solid rgba(184,137,74,.4);border-radius:12px;padding:12px;";
        upsell.parentNode.insertBefore(box, upsell.nextSibling);
      }
      if (!cart.length) { box.style.display = "none"; return; }
      var inCart = {};
      var cats = {};
      cart.forEach(function (i) {
        inCart[i.id] = true;
        var p = byId(i.id);
        if (p) cats[p.category] = true;
      });
      var picks = PRODUCTS.filter(function (p) {
        return !inCart[p.id] && p.id !== "sample-10ml" && p.newPrice > 0 && cats[p.category];
      }).sort(function (a, b) {
        var sa = a.oldPrice > a.newPrice ? (a.oldPrice - a.newPrice) / a.oldPrice : 0;
        var sb = b.oldPrice > b.newPrice ? (b.oldPrice - b.newPrice) / b.oldPrice : 0;
        return sb - sa;
      }).slice(0, 3);
      if (!picks.length) { box.style.display = "none"; return; }
      box.style.display = "";
      box.innerHTML = "";
      var title = document.createElement("p");
      title.style.cssText = "font-size:12px;font-weight:800;color:#8a6425;margin-bottom:8px;";
      title.textContent = "✨ أكمل روتينك:";
      box.appendChild(title);
      picks.forEach(function (p) {
        var row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;";
        var info = document.createElement("div");
        info.style.cssText = "min-width:0;";
        var nm = document.createElement("p");
        nm.style.cssText = "font-size:12px;font-weight:700;color:#1c1917;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px;";
        nm.textContent = p.name;
        var pr = document.createElement("p");
        pr.style.cssText = "font-size:11px;color:#8a6425;font-weight:800;";
        pr.textContent = fmt(p.newPrice) + (p.oldPrice > p.newPrice ? " بدل " + fmt(p.oldPrice) : "");
        info.appendChild(nm); info.appendChild(pr);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "+ أضف";
        btn.style.cssText = "background:#1c1917;color:#fff;font-size:12px;font-weight:800;padding:6px 12px;border-radius:8px;border:none;cursor:pointer;flex:none;";
        btn.onclick = function () { addToCart(p.id); };
        row.appendChild(info); row.appendChild(btn);
        box.appendChild(row);
      });
    } catch (e) { /* upsell never breaks the cart */ }
  }

  // ---------- Recently viewed ----------
  function getRecent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch (e) { return []; } }
  function pushRecent(id) {
    try {
      var r = getRecent().filter(function (x) { return x !== id; });
      r.unshift(id);
      localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 10)));
    } catch (e) {}
  }
  function renderRecentSection() {
    try {
      if (!productsReady()) return;
      var ids = getRecent();
      if (!ids.length) return;
      var items = ids.map(byId).filter(Boolean).slice(0, 10);
      if (!items.length) return;
      var wrap = document.getElementById("karama-recent-section");
      var cards = items.map(function (p) {
        return '<div style="min-width:240px;max-width:240px;flex:none;">' + window.productCardHTML(p) + '</div>';
      }).join("");
      var html = '<section class="max-w-6xl mx-auto px-4 pt-8">'
        + '<h3 class="karama-section-title text-2xl font-extrabold mb-4" style="color:#4a112f;">👀 شاهدتها مؤخراً</h3>'
        + '<div class="karama-hscroll flex gap-4 overflow-x-auto no-scrollbar pb-2">' + cards + '</div></section>';
      if (wrap) { wrap.innerHTML = html; return; }
      var catalog = document.getElementById("catalog");
      if (!catalog) return;
      wrap = document.createElement("div");
      wrap.id = "karama-recent-section";
      wrap.innerHTML = html;
      var homeSections = document.getElementById("karama-home-sections");
      if (homeSections && homeSections.parentNode) homeSections.parentNode.insertBefore(wrap, homeSections.nextSibling);
      else catalog.parentNode.insertBefore(wrap, catalog);
    } catch (e) { /* recent never breaks the page */ }
  }

  // ---------- You may also like + Q&A + share link (inside product modal) ----------
  function appendAlsoLike(body, p) {
    try {
      var picks = PRODUCTS.filter(function (x) {
        return x.id !== p.id && x.category === p.category && x.id !== "sample-10ml" && x.newPrice > 0;
      }).slice(0, 4);
      if (!picks.length) return;
      var wrap = document.createElement("div");
      wrap.style.cssText = "margin-top:16px;border-top:1px solid #f5f0ea;padding-top:12px;";
      var title = document.createElement("p");
      title.style.cssText = "font-weight:800;font-size:14px;color:#1c1917;margin-bottom:8px;";
      title.textContent = "💡 قد يعجبك أيضاً";
      wrap.appendChild(title);
      picks.forEach(function (x) {
        var row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #faf7f2;";
        var info = document.createElement("div");
        info.style.cssText = "min-width:0;cursor:pointer;";
        info.onclick = function () { openProductModal(x.id); };
        var nm = document.createElement("p");
        nm.style.cssText = "font-size:12px;font-weight:700;color:#1c1917;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px;";
        nm.textContent = x.name;
        var pr = document.createElement("p");
        pr.style.cssText = "font-size:11px;color:#8a6425;font-weight:800;";
        pr.textContent = fmt(x.newPrice);
        info.appendChild(nm); info.appendChild(pr);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "+ أضف";
        btn.style.cssText = "background:#1c1917;color:#fff;font-size:12px;font-weight:800;padding:6px 12px;border-radius:8px;border:none;cursor:pointer;flex:none;";
        btn.onclick = function () { addToCart(x.id); };
        row.appendChild(info); row.appendChild(btn);
        wrap.appendChild(row);
      });
      body.appendChild(wrap);
    } catch (e) { /* also-like never breaks the modal */ }
  }

  function fetchQuestions(sku) {
    var url = cfg.SUPABASE_URL + "/rest/v1/questions?select=customer_name,question,answer,created_at&sku=eq." + encodeURIComponent(sku) + "&order=created_at.desc&limit=50";
    return fetch(url, { headers: HEADERS }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  }

  function appendQASection(body, p) {
    try {
      var wrap = document.createElement("div");
      wrap.style.cssText = "margin-top:16px;border-top:1px solid #f5f0ea;padding-top:12px;";
      var title = document.createElement("p");
      title.style.cssText = "font-weight:800;font-size:14px;color:#1c1917;margin-bottom:6px;";
      title.textContent = "❓ أسئلة وأجوبة";
      wrap.appendChild(title);
      var list = document.createElement("div");
      wrap.appendChild(list);
      function renderList(qs) {
        list.innerHTML = "";
        if (!qs.length) {
          var e0 = document.createElement("p");
          e0.style.cssText = "font-size:12px;color:#a8a29e;";
          e0.textContent = "لسه مفيش أسئلة — اسألنا عن المنتج وهنرد عليك هنا.";
          list.appendChild(e0);
          return;
        }
        qs.forEach(function (q) {
          var item = document.createElement("div");
          item.style.cssText = "border-bottom:1px solid #f5f0ea;padding:8px 0;";
          var qn = document.createElement("p");
          qn.style.cssText = "font-size:12px;font-weight:800;color:#1c1917;";
          qn.textContent = "س: " + (q.question || "");
          item.appendChild(qn);
          var by = document.createElement("p");
          by.style.cssText = "font-size:11px;color:#a8a29e;";
          by.textContent = "— " + (q.customer_name || "عميل");
          item.appendChild(by);
          var ans = document.createElement("p");
          ans.style.cssText = "font-size:12px;line-height:1.8;margin-top:2px;color:" + (q.answer ? "#44403c" : "#a8a29e") + ";";
          ans.textContent = q.answer ? ("ج: " + q.answer) : "بانتظار الرد…";
          item.appendChild(ans);
          list.appendChild(item);
        });
      }
      fetchQuestions(p.id).then(renderList);

      var form = document.createElement("div");
      form.style.cssText = "margin-top:10px;background:#faf7f2;border:1px solid #f0e6da;border-radius:12px;padding:10px;";
      var fTitle = document.createElement("p");
      fTitle.style.cssText = "font-weight:800;font-size:12px;margin-bottom:6px;color:#4a112f;";
      fTitle.textContent = "عندك سؤال عن المنتج؟";
      form.appendChild(fTitle);
      var nameIn = document.createElement("input");
      nameIn.placeholder = "اسمك";
      nameIn.style.cssText = "width:100%;border:1px solid #e7e5e4;border-radius:8px;padding:7px 10px;font-size:12px;margin-bottom:6px;background:#fff;";
      form.appendChild(nameIn);
      var qIn = document.createElement("textarea");
      qIn.placeholder = "سؤالك…";
      qIn.rows = 2;
      qIn.style.cssText = "width:100%;border:1px solid #e7e5e4;border-radius:8px;padding:7px 10px;font-size:12px;margin-bottom:6px;background:#fff;resize:vertical;";
      form.appendChild(qIn);
      var submit = document.createElement("button");
      submit.type = "button";
      submit.textContent = "إرسال السؤال";
      submit.style.cssText = "background:#4a112f;color:#fff;font-weight:800;font-size:12px;padding:8px 16px;border-radius:10px;border:none;cursor:pointer;";
      var msg = document.createElement("p");
      msg.style.cssText = "font-size:11px;margin-top:6px;font-weight:700;";
      submit.onclick = function () {
        var nm = nameIn.value.trim(), qq = qIn.value.trim();
        if (!nm || !qq) { msg.style.color = "#be123c"; msg.textContent = "اكتب اسمك وسؤالك."; return; }
        submit.disabled = true;
        fetch(cfg.SUPABASE_URL + "/rest/v1/questions", {
          method: "POST",
          headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=minimal" }, HEADERS),
          body: JSON.stringify({ sku: p.id, customer_name: nm, question: qq })
        }).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          msg.style.color = "#047857"; msg.textContent = "سؤالك وصلنا ✅ هنرد عليك هنا قريباً.";
          nameIn.value = ""; qIn.value = "";
          return fetchQuestions(p.id);
        }).then(renderList).catch(function () {
          msg.style.color = "#be123c"; msg.textContent = "حصلت مشكلة، جرّب تاني.";
        }).finally(function () { submit.disabled = false; });
      };
      form.appendChild(submit);
      form.appendChild(msg);
      wrap.appendChild(form);
      body.appendChild(wrap);
    } catch (e) { /* Q&A never breaks the modal */ }
  }

  function appendShareLink(body, p) {
    try {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "🔗 شارك المنتج";
      btn.style.cssText = "margin-top:12px;background:#fff;border:1px solid #e7e5e4;color:#4a112f;font-weight:800;font-size:12px;padding:8px 16px;border-radius:10px;cursor:pointer;";
      btn.onclick = function () {
        var url = location.origin + "/?product=" + encodeURIComponent(p.id);
        if (navigator.share) { navigator.share({ title: p.name, url: url }).catch(function () {}); }
        else if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(function () { btn.textContent = "✅ اتنسخ الرابط"; }).catch(function () {});
        }
      };
      body.appendChild(btn);
    } catch (e) { /* share never breaks the modal */ }
  }

  var _open = window.openProductModal;
  window.openProductModal = function (id) {
    _open(id);
    pushRecent(id);
    renderRecentSection();
    var p = byId(id);
    var body = document.getElementById("product-modal-body");
    if (p && body) {
      appendAlsoLike(body, p);
      appendQASection(body, p);
      appendShareLink(body, p);
    }
  };

  // ---------- Cart reminder ----------
  function showCartReminder() {
    try {
      if (typeof cart === "undefined" || !cart.length) return;
      var ts = Number(localStorage.getItem(CART_TS_KEY) || 0);
      if (!ts || Date.now() - ts < 30 * 60 * 1000) return;
      if (document.getElementById("karama-cart-reminder")) return;
      var bar = document.createElement("div");
      bar.id = "karama-cart-reminder";
      bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:95;background:#4a112f;color:#fff;display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 14px;font-size:13px;font-weight:800;flex-wrap:wrap;";
      var txt = document.createElement("span");
      txt.textContent = "🛍️ سلتك فيها منتجات مستنياك — أكمل طلبك قبل ما تخلص!";
      var go = document.createElement("button");
      go.type = "button";
      go.textContent = "أكمل الطلب";
      go.style.cssText = "background:#f5c86b;color:#4a112f;border:none;font-weight:900;font-size:12px;padding:7px 14px;border-radius:999px;cursor:pointer;";
      go.onclick = function () { bar.remove(); try { toggleCart(true); } catch (e) {} };
      var x = document.createElement("button");
      x.type = "button";
      x.textContent = "✕";
      x.style.cssText = "background:none;border:none;color:#fff;font-size:14px;cursor:pointer;";
      x.onclick = function () { bar.remove(); };
      bar.appendChild(txt); bar.appendChild(go); bar.appendChild(x);
      document.body.appendChild(bar);
    } catch (e) { /* reminder never breaks the page */ }
  }

  // ---------- Wrap renderCart: upsell + cart timestamp ----------
  var _renderCart = window.renderCart;
  if (typeof _renderCart === "function") {
    window.renderCart = function () {
      _renderCart();
      try {
        if (typeof cart !== "undefined" && cart.length) localStorage.setItem(CART_TS_KEY, String(Date.now()));
      } catch (e) {}
      renderRoutineUpsell();
    };
  }

  // ---------- Product deep link (?product=SKU) ----------
  function openDeepLink() {
    try {
      var sku = new URLSearchParams(location.search).get("product");
      if (!sku || !productsReady()) return false;
      if (!byId(sku)) return false;
      openProductModal(sku);
      return true;
    } catch (e) { return false; }
  }

  // Wait for the catalog, then: deep link, recent section, reminder
  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    if (productsReady()) {
      clearInterval(iv);
      openDeepLink();
      renderRecentSection();
      renderRoutineUpsell();
      showCartReminder();
    } else if (tries > 40) {
      clearInterval(iv);
    }
  }, 500);
})();

/* ===== Karama v9 (2026-11-29): marquee bar, promo countdown, free-gift banner, newsletter popup ===== */
(function () {
  "use strict";
  var cfg9 = window.KARAMA_CONFIG || {};
  var GIFT_THRESHOLD = Number(cfg9.FREE_GIFT_THRESHOLD) || 1500;
  var GIFT_NAME = cfg9.FREE_GIFT_NAME || "Redrings Cotton Buds 100pcs";
  var PROMO_END = cfg9.PROMO_END || "2026-11-30T23:59:59+02:00";

  function productsReady9() {
    try { return typeof PRODUCTS !== "undefined" && PRODUCTS.length > 50; } catch (e) { return false; }
  }
  function byId9(id) {
    try { return PRODUCTS.find(function (p) { return p.id === id; }); } catch (e) { return null; }
  }
  function cartSubtotal9() {
    try {
      if (typeof cart === "undefined") return 0;
      var s = 0;
      cart.forEach(function (i) { var p = byId9(i.id); if (p) s += p.newPrice * i.qty; });
      return s;
    } catch (e) { return 0; }
  }

  // ---------- 1) Scrolling marquee bar ----------
  function renderMarquee() {
    try {
      if (document.getElementById("karama-marquee")) return;
      var style = document.createElement("style");
      style.textContent =
        "@keyframes karama-marquee-scroll{from{transform:translateX(0)}to{transform:translateX(50%)}}" +
        "#karama-marquee{overflow:hidden;background:#4a112f;color:#f5c86b;font-size:12px;font-weight:800;padding:7px 0;white-space:nowrap;}" +
        "#karama-marquee .km-track{display:inline-block;animation:karama-marquee-scroll 28s linear infinite;}" +
        "#karama-marquee .km-item{margin:0 18px;}" +
        "@media (prefers-reduced-motion: reduce){#karama-marquee .km-track{animation:none}}";
      document.head.appendChild(style);
      var items = [
        "🚚 شحن مجاني للطلبات فوق 1000 ج.م",
        "💸 خصم 5% عند الدفع كاش",
        "🎁 هدية مجانية للطلبات فوق 1500 ج.م",
        "🏷️ كود KARAMA10 خصم 10%",
        "✅ منتجات أصلية 100%"
      ];
      var html = items.map(function (t) { return '<span class="km-item">' + t + "</span>"; }).join("");
      var bar = document.createElement("div");
      bar.id = "karama-marquee";
      bar.innerHTML = '<div class="km-track">' + html + html + "</div>";
      document.body.insertBefore(bar, document.body.firstChild);
    } catch (e) { /* marquee never breaks the page */ }
  }

  // ---------- 2) Promo countdown ----------
  function renderCountdown() {
    try {
      if (document.getElementById("karama-countdown")) return;
      var end = new Date(PROMO_END).getTime();
      if (isNaN(end) || end < Date.now()) return;
      var bar = document.createElement("div");
      bar.id = "karama-countdown";
      bar.style.cssText = "background:linear-gradient(90deg,#4a112f,#7a1e4d);color:#fff;text-align:center;font-weight:800;font-size:13px;padding:8px 10px;";
      var marquee = document.getElementById("karama-marquee");
      if (marquee && marquee.nextSibling) document.body.insertBefore(bar, marquee.nextSibling);
      else document.body.insertBefore(bar, document.body.firstChild);
      function tick() {
        var diff = end - Date.now();
        if (diff <= 0) { bar.remove(); return; }
        var d = Math.floor(diff / 86400000);
        var h = Math.floor((diff % 86400000) / 3600000);
        var m = Math.floor((diff % 3600000) / 60000);
        var s = Math.floor((diff % 60000) / 1000);
        function pad(n) { return (n < 10 ? "0" : "") + n; }
        bar.textContent = "⏰ عروض نهاية نوفمبر تنتهي خلال " + (d > 0 ? d + " يوم و" : "") + pad(h) + ":" + pad(m) + ":" + pad(s);
      }
      tick();
      setInterval(tick, 1000);
    } catch (e) { /* countdown never breaks the page */ }
  }

  // ---------- 3) Free-gift banner in cart ----------
  function renderGiftBanner() {
    try {
      if (!productsReady9() || typeof cart === "undefined") return;
      var upsell = document.getElementById("cart-upsell");
      if (!upsell) return;
      var box = document.getElementById("karama-free-gift");
      if (!box) {
        box = document.createElement("div");
        box.id = "karama-free-gift";
        box.style.cssText = "border-radius:12px;padding:10px 12px;font-size:12px;font-weight:800;margin-bottom:8px;";
        upsell.parentNode.insertBefore(box, upsell);
      }
      if (!cart.length) { box.style.display = "none"; return; }
      var sub = cartSubtotal9();
      box.style.display = "";
      if (sub >= GIFT_THRESHOLD) {
        box.style.background = "#ecfdf5";
        box.style.border = "1px solid #6ee7b7";
        box.style.color = "#065f46";
        box.textContent = "🎁 مبروك! هديتك المجانية: " + GIFT_NAME + " — هتوصلك مع طلبك مجاناً.";
      } else {
        box.style.background = "#fffbeb";
        box.style.border = "1px solid #fcd34d";
        box.style.color = "#92400e";
        box.textContent = "🎁 أضف منتجات بقيمة " + Math.ceil(GIFT_THRESHOLD - sub) + " ج.م كمان واحصل على هدية مجانية (" + GIFT_NAME + ").";
      }
    } catch (e) { /* gift banner never breaks the page */ }
  }
  var _renderCart9 = window.renderCart;
  if (typeof _renderCart9 === "function") {
    window.renderCart = function () { _renderCart9(); renderGiftBanner(); };
  }

  // ---------- 4) Newsletter popup ----------
  function showNewsletter() {
    try {
      if (document.getElementById("karama-newsletter")) return;
      var overlay = document.createElement("div");
      overlay.id = "karama-newsletter";
      overlay.style.cssText = "position:fixed;inset:0;background:rgba(28,25,23,.55);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px;";
      overlay.innerHTML =
        '<div style="background:#fff;border-radius:18px;max-width:380px;width:100%;padding:24px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.3);">'
        + '<div style="font-size:34px;margin-bottom:6px;">💌</div>'
        + '<h3 style="font-weight:900;color:#4a112f;font-size:18px;margin-bottom:6px;">اشترك في نشرة كرامة بيوتي</h3>'
        + '<p style="color:#57534e;font-size:13px;margin-bottom:14px;">خد خصم 15% على أول طلب + أحدث العروض والمنتجات قبل أي حد.</p>'
        + '<input id="karama-news-email" type="email" placeholder="بريدك الإلكتروني" style="width:100%;border:1px solid #d6d3d1;border-radius:12px;padding:11px 12px;font-size:14px;margin-bottom:10px;box-sizing:border-box;">'
        + '<button id="karama-news-submit" style="width:100%;background:#4a112f;color:#f5c86b;border:none;border-radius:12px;padding:12px;font-weight:900;font-size:15px;cursor:pointer;">اشترك وخد الخصم</button>'
        + '<button id="karama-news-close" style="background:none;border:none;color:#a8a29e;font-size:12px;margin-top:10px;cursor:pointer;">لأ شكراً</button>'
        + '<p id="karama-news-msg" style="font-size:12px;margin-top:8px;min-height:16px;"></p>'
        + "</div>";
      document.body.appendChild(overlay);
      function close(v) { try { localStorage.setItem("karama_newsletter_v1", v); } catch (e) {} overlay.remove(); }
      document.getElementById("karama-news-close").onclick = function () { close("dismissed"); };
      overlay.addEventListener("click", function (e) { if (e.target === overlay) close("dismissed"); });
      document.getElementById("karama-news-submit").onclick = function () {
        var email = document.getElementById("karama-news-email").value.trim();
        var msg = document.getElementById("karama-news-msg");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.style.color = "#dc2626"; msg.textContent = "من فضلك اكتب بريد إلكتروني صحيح."; return; }
        msg.style.color = "#57534e"; msg.textContent = "جاري الاشتراك…";
        fetch(cfg9.SUPABASE_URL + "/rest/v1/newsletter", {
          method: "POST",
          headers: { apikey: cfg9.SUPABASE_ANON_KEY, Authorization: "Bearer " + cfg9.SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ email: email })
        }).then(function (r) {
          if (!r.ok) throw new Error("insert failed");
          msg.style.color = "#059669";
          msg.innerHTML = "🎉 تم الاشتراك! كود الخصم بتاعك: <strong>WELCOME15</strong> (خصم 15%)";
          try { localStorage.setItem("karama_newsletter_v1", "done"); } catch (e) {}
          setTimeout(function () { overlay.remove(); }, 3500);
        }).catch(function () { msg.style.color = "#dc2626"; msg.textContent = "حصلت مشكلة، حاول تاني بعد شوية."; });
      };
    } catch (e) { /* newsletter never breaks the page */ }
  }
  try {
    if (!localStorage.getItem("karama_newsletter_v1")) setTimeout(showNewsletter, 10000);
  } catch (e) {}

  renderMarquee();
  renderCountdown();
  var tries9 = 0;
  var iv9 = setInterval(function () {
    tries9++;
    if (productsReady9()) { clearInterval(iv9); renderGiftBanner(); }
    else if (tries9 > 40) clearInterval(iv9);
  }, 500);
})();
// ===== Karama v13 additions (2026-11-29): from user's template file =====
// 1) Brands strip "تسوق حسب الماركة"  2) Categories mega menu  3) Toast on add-to-cart
(function () {
  "use strict";
  var GOLD = "#d4af37", GOLD_D = "#aa820a", ROSE = "#9e4770", CREAM = "#faf8f5", INK = "#1c1917", PLUM = "#3d2333";
  var BRANDS = ["Golden", "Energy", "Morfose", "Ardell", "Redrings", "Oriense", "Deomania", "Souvenir", "Carroten", "KISS", "Slazenger", "Modish", "Lilien", "ZeroFrizz", "Schick", "Fashkool", "Gabrini", "Momento", "Revlon", "Cabana", "Calypso"];

  function scrollToCatalog() {
    var c = document.getElementById("catalog");
    if (c) c.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- 1) Brands strip ----------
  function renderBrandsStrip() {
    try {
      if (document.getElementById("karama-brands-strip")) return;
      var bundles = document.getElementById("bundles");
      if (!bundles || !bundles.parentNode) return;
      var sec = document.createElement("section");
      sec.id = "karama-brands-strip";
      sec.className = "max-w-6xl mx-auto px-4 pt-8";
      var chips = ['<button data-brand="" class="karama-brand-chip">الكل</button>']
        .concat(BRANDS.map(function (b) { return '<button data-brand="' + b + '" class="karama-brand-chip">' + b + '</button>'; }))
        .join("");
      sec.innerHTML =
        '<style>'
        + '.karama-brand-chip{border:1px solid rgba(212,175,55,.55);background:#fff;color:' + PLUM + ';border-radius:999px;padding:8px 16px;font-size:13px;font-weight:700;cursor:pointer;transition:all .2s;white-space:nowrap}'
        + '.karama-brand-chip:hover{border-color:' + GOLD + ';transform:translateY(-2px);box-shadow:0 6px 16px rgba(212,175,55,.25)}'
        + '.karama-brand-chip.active{background:linear-gradient(135deg,#9e4770,#c86d94);color:#fff;border-color:#9e4770}'
        + '</style>'
        + '<h3 class="karama-section-title font-extrabold mb-4">تسوق حسب الماركة</h3>'
        + '<div class="flex gap-2 overflow-x-auto no-scrollbar pb-2">' + chips + '</div>';
      bundles.parentNode.insertBefore(sec, bundles);
      sec.querySelectorAll(".karama-brand-chip").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var sel = document.getElementById("flt-brand");
          if (sel) {
            sel.value = btn.getAttribute("data-brand") || "";
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          }
          sec.querySelectorAll(".karama-brand-chip").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
          scrollToCatalog();
        });
      });
    } catch (e) { /* never break the page */ }
  }

  // ---------- 2) Categories mega menu ----------
  function renderMegaMenu() {
    try {
      if (document.getElementById("karama-mega-btn")) return;
      var header = document.querySelector("header");
      if (!header) return;
      var actions = header.querySelector(".flex.items-center.gap-2");
      if (!actions) return;
      var wrap = document.createElement("div");
      wrap.style.cssText = "position:relative";
      wrap.innerHTML =
        '<button id="karama-mega-btn" style="background:linear-gradient(135deg,#9e4770,#c86d94);color:#fff;font-weight:800;font-size:13px;padding:8px 14px;border-radius:999px;border:none;cursor:pointer">الأقسام ▾</button>'
        + '<div id="karama-mega-panel" style="display:none;position:absolute;top:calc(100% + 10px);inset-inline-start:0;background:#fff;border:1px solid rgba(212,175,55,.5);border-radius:18px;box-shadow:0 20px 45px rgba(61,35,51,.22);padding:14px;z-index:60;min-width:230px">'
        + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
        + ["الكل", "باقات التوفير", "عطور", "عناية بالبشرة", "مكياج"].map(function (c) {
            return '<button data-cat="' + c + '" class="karama-mega-item" style="background:' + CREAM + ';border:1px solid rgba(212,175,55,.35);border-radius:12px;padding:10px 8px;font-size:13px;font-weight:700;color:' + PLUM + ';cursor:pointer">' + c + '</button>';
          }).join("")
        + '</div></div>';
      actions.insertBefore(wrap, actions.firstChild);
      var btn = wrap.querySelector("#karama-mega-btn");
      var panel = wrap.querySelector("#karama-mega-panel");
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        panel.style.display = panel.style.display === "none" ? "block" : "none";
      });
      document.addEventListener("click", function () { panel.style.display = "none"; });
      panel.querySelectorAll(".karama-mega-item").forEach(function (item) {
        item.addEventListener("click", function () {
          if (typeof window.setCategory === "function") window.setCategory(item.getAttribute("data-cat"));
          panel.style.display = "none";
          scrollToCatalog();
        });
      });
    } catch (e) { /* never break the page */ }
  }

  // ---------- 3) Toast on add-to-cart ----------
  function setupToast() {
    try {
      if (window.__karamaToastReady) return;
      window.__karamaToastReady = true;
      var toast = document.createElement("div");
      toast.id = "karama-toast";
      toast.style.cssText = "position:fixed;bottom:22px;left:50%;transform:translate(-50%,80px);background:" + INK + ";color:#f3e5ab;font-weight:800;font-size:14px;padding:12px 22px;border-radius:999px;box-shadow:0 14px 34px rgba(0,0,0,.3);z-index:90;transition:transform .35s ease,opacity .35s ease;opacity:0;pointer-events:none;border:1px solid " + GOLD;
      toast.textContent = "🛍️ تمت الإضافة إلى السلة";
      document.body.appendChild(toast);
      var timer = null;
      window.karamaToast = function (msg) {
        toast.textContent = msg || "🛍️ تمت الإضافة إلى السلة";
        toast.style.transform = "translate(-50%,0)";
        toast.style.opacity = "1";
        clearTimeout(timer);
        timer = setTimeout(function () {
          toast.style.transform = "translate(-50%,80px)";
          toast.style.opacity = "0";
        }, 2200);
      };
      if (typeof window.addToCart === "function" && !window.addToCart.__karamaWrapped) {
        var orig = window.addToCart;
        window.addToCart = function (id) {
          var r = orig.apply(this, arguments);
          window.karamaToast();
          return r;
        };
        window.addToCart.__karamaWrapped = true;
      }
    } catch (e) { /* never break the page */ }
  }

  function init() { renderBrandsStrip(); renderMegaMenu(); setupToast(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
// ===== Karama v14 additions (2026-11-29): shipment tracking modal, favorites modal, offers toggle =====
(function () {
  "use strict";
  var GOLD = "#d4af37", GOLD_D = "#aa820a", ROSE = "#9e4770", ROSE_L = "#c86d94", CREAM = "#faf8f5", INK = "#1c1917", PLUM = "#3d2333";
  var FAV_KEY = "karama_favs_v1";

  function favIds() { try { return JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); } catch (e) { return []; } }
  function byId(id) { try { return PRODUCTS.find(function (p) { return p.id === id; }); } catch (e) { return null; } }
  function fmt(n) { try { return formatEGP(n); } catch (e) { return n + " ج.م"; } }
  function scrollToCatalog() { var c = document.getElementById("catalog"); if (c) c.scrollIntoView({ behavior: "smooth" }); }

  function makeModal(id, title, bodyHTML) {
    var ov = document.createElement("div");
    ov.id = id;
    ov.style.cssText = "display:none;position:fixed;inset:0;background:rgba(28,25,23,.55);z-index:80;align-items:center;justify-content:center;padding:16px";
    ov.innerHTML = '<div style="background:#fff;border-radius:22px;border:1px solid rgba(212,175,55,.5);max-width:520px;width:100%;max-height:85vh;overflow:auto;padding:22px;box-shadow:0 30px 70px rgba(42,27,36,.35)">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">'
      + '<h3 style="font-size:19px;font-weight:800;color:' + PLUM + ';margin:0">' + title + '</h3>'
      + '<button data-close style="background:' + CREAM + ';border:1px solid rgba(212,175,55,.5);width:34px;height:34px;border-radius:50%;font-size:16px;cursor:pointer;color:' + PLUM + '">✕</button></div>'
      + bodyHTML + '</div>';
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.style.display = "none"; });
    ov.querySelector("[data-close]").addEventListener("click", function () { ov.style.display = "none"; });
    document.body.appendChild(ov);
    return ov;
  }
  function openModal(ov) { ov.style.display = "flex"; }

  // ---------- Tracking modal ----------
  function setupTracking() {
    var ov = makeModal("karama-track-modal", "🚚 تتبع شحنتك",
      '<p style="font-size:13px;color:#6b625b;line-height:1.9;margin:0 0 12px">اكتب رقم التتبع اللي وصلك على واتساب بعد تأكيد طلبك، وهنفتحلك حالة الشحنة لحظة بلحظة:</p>'
      + '<input id="karama-track-input" type="text" placeholder="رقم التتبع (مثال: 123456789)" style="width:100%;box-sizing:border-box;border:1px solid rgba(212,175,55,.6);border-radius:14px;padding:12px;font-size:15px;font-family:inherit;margin-bottom:10px">'
      + '<p id="karama-track-err" style="display:none;color:#be123c;font-size:13px;font-weight:700;margin:0 0 10px">اكتب رقم التتبع الأول.</p>'
      + '<button id="karama-track-go" style="width:100%;background:linear-gradient(135deg,#d4af37,#aa820a);color:#1c1917;font-weight:800;font-size:15px;padding:13px;border-radius:999px;border:none;cursor:pointer;font-family:inherit">تتبع الشحنة</button>'
      + '<p style="font-size:13px;color:#6b625b;margin:14px 0 8px">مش معاك رقم التتبع؟ كلمنا واتساب برقم موبايلك وهنقولك حالة طلبك فوراً.</p>'
      + '<a href="https://wa.me/201064199914" target="_blank" rel="noopener" style="display:inline-block;background:#25D366;color:#fff;font-weight:800;padding:10px 20px;border-radius:999px;text-decoration:none;font-size:14px">استفسر عبر واتساب</a>');
    ov.querySelector("#karama-track-go").addEventListener("click", function () {
      var n = ov.querySelector("#karama-track-input").value.trim();
      var err = ov.querySelector("#karama-track-err");
      if (!n) { err.style.display = "block"; return; }
      err.style.display = "none";
      window.open("https://bosta.co/tracking-shipments?track=" + encodeURIComponent(n), "_blank");
    });
    return ov;
  }

  // ---------- Favorites modal ----------
  function renderFavs(ov) {
    var box = ov.querySelector("#karama-favs-list");
    var ids = favIds();
    var items = ids.map(byId).filter(Boolean);
    if (!items.length) {
      box.innerHTML = '<p style="font-size:14px;color:#6b625b;text-align:center;padding:24px 0;margin:0">لسه مفيش منتجات في المفضلة — دوس على ♡ في أي منتج عشان يتحفظ هنا.</p>';
      return;
    }
    box.innerHTML = items.map(function (p) {
      var img = p.image ? '<img src="' + p.image + '" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:12px;flex:none">' : '<div style="width:56px;height:56px;border-radius:12px;background:' + CREAM + ';flex:none"></div>';
      return '<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f0e6da">'
        + img
        + '<div style="flex:1;min-width:0"><p style="font-size:13px;font-weight:700;color:' + INK + ';margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + p.name + '</p>'
        + '<p style="font-size:13px;font-weight:800;color:' + ROSE + ';margin:2px 0 0">' + fmt(p.newPrice) + '</p></div>'
        + '<button data-add="' + p.id + '" style="background:linear-gradient(135deg,#d4af37,#aa820a);color:#1c1917;font-size:12px;font-weight:800;padding:8px 14px;border-radius:999px;border:none;cursor:pointer;flex:none">أضف للسلة</button>'
        + '<button data-unfav="' + p.id + '" title="إزالة من المفضلة" style="background:#fff;border:1px solid rgba(158,71,112,.4);color:' + ROSE + ';width:32px;height:32px;border-radius:50%;cursor:pointer;flex:none">♥</button>'
        + '</div>';
    }).join("");
    box.querySelectorAll("[data-add]").forEach(function (b) {
      b.addEventListener("click", function () { if (typeof window.addToCart === "function") window.addToCart(b.getAttribute("data-add")); });
    });
    box.querySelectorAll("[data-unfav]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (typeof window.toggleFav === "function") window.toggleFav(b.getAttribute("data-unfav"), null);
        renderFavs(ov); updateFavBadge();
      });
    });
  }
  function setupFavorites() {
    var ov = makeModal("karama-favs-modal", "❤️ قائمة المفضلة", '<div id="karama-favs-list"></div>');
    return ov;
  }
  function updateFavBadge() {
    var b = document.getElementById("karama-fav-count");
    if (b) b.textContent = favIds().length;
  }

  // ---------- Header buttons ----------
  function headerBtn(label, bg) {
    var b = document.createElement("button");
    b.style.cssText = "background:" + bg + ";color:#fff;font-weight:800;font-size:13px;padding:8px 14px;border-radius:999px;border:none;cursor:pointer;white-space:nowrap";
    b.innerHTML = label;
    return b;
  }
  function init() {
    try {
      if (document.getElementById("karama-track-btn")) return;
      var header = document.querySelector("header");
      if (!header) return;
      var actions = header.querySelector(".flex.items-center.gap-2");
      if (!actions) return;
      var cartBtn = document.getElementById("cart-badge");
      cartBtn = cartBtn ? cartBtn.closest("button") : null;

      var trackOv = setupTracking();
      var favsOv = setupFavorites();

      var trackBtn = headerBtn("🚚 تتبع شحنتك", "linear-gradient(135deg,#3d2333,#2a1b24)");
      trackBtn.id = "karama-track-btn";
      trackBtn.addEventListener("click", function () { openModal(trackOv); });

      var favBtn = headerBtn('♥ المفضلة <span id="karama-fav-count" style="background:#fff;color:' + ROSE + ';border-radius:999px;padding:0 7px;font-size:12px">0</span>', "linear-gradient(135deg,#9e4770,#c86d94)");
      favBtn.id = "karama-fav-btn";
      favBtn.addEventListener("click", function () { renderFavs(favsOv); openModal(favsOv); });

      var offersBtn = headerBtn("العروض %", "linear-gradient(135deg,#d4af37,#aa820a)");
      offersBtn.id = "karama-offers-btn";
      offersBtn.style.color = "#1c1917";
      offersBtn.addEventListener("click", function () {
        var cb = document.getElementById("flt-offers");
        if (cb) {
          cb.checked = !cb.checked;
          cb.dispatchEvent(new Event("change", { bubbles: true }));
          offersBtn.style.outline = cb.checked ? "3px solid " + ROSE : "none";
        }
        scrollToCatalog();
      });

      [trackBtn, favBtn, offersBtn].forEach(function (b) {
        if (cartBtn) actions.insertBefore(b, cartBtn);
        else actions.appendChild(b);
      });
      updateFavBadge();
      if (typeof window.toggleFav === "function" && !window.toggleFav.__karamaWrapped) {
        var orig = window.toggleFav;
        window.toggleFav = function (id, btn) { var r = orig.apply(this, arguments); updateFavBadge(); return r; };
        window.toggleFav.__karamaWrapped = true;
      }
    } catch (e) { /* never break the page */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
// ===== Karama v15 additions (2026-11-29): EN/AR UI language toggle + beauty tips section =====
(function () {
  "use strict";
  var GOLD = "#d4af37", ROSE = "#9e4770", CREAM = "#faf8f5", INK = "#1c1917", PLUM = "#3d2333";
  var LANG_KEY = "karama_lang_v1";

  var DICT = {
    "الرئيسية": "Home", "المنتجات": "Products", "باقات الروتين": "Routine Bundles",
    "تواصل سريع": "Quick Contact", "السلة": "Cart", "سلة المشتريات": "Shopping Cart",
    "تسوقي الآن": "Shop Now", "تصفح الكتالوج": "Browse Catalog", "عرض جميع المنتجات": "View All Products",
    "جمالك يبدأ من": "Your beauty starts at", "تجميل • عناية • عطور أصلية": "Beauty • Care • Original Perfumes",
    "أضف للسلة": "Add to Cart", "أضف للسلة الآن": "Add to Cart Now", "+ أضف": "+ Add", "+ للسلة": "+ Cart",
    "التفاصيل": "Details", "خصم": "OFF", "ج.م": "EGP",
    "شحن مجاني للطلبات فوق": "Free shipping on orders over", "عند الدفع كاش": "when paying cash",
    "الدفع عند الاستلام 💵": "Cash on Delivery 💵", "الدفع بالكارت 💳": "Pay by Card 💳",
    "إنستاباي / محفظة إلكترونية": "InstaPay / E-wallet",
    "الدفع عند الاستلام (كاش) — وفر 5% خصم فوري": "Cash on Delivery — save 5% instantly",
    "بيانات التوصيل السريع": "Fast Delivery Details", "طريقة الدفع:": "Payment Method:",
    "تغليف هدايا:": "Gift Wrap:", "تأكيد وإرسال الطلب عبر واتساب 💬": "Confirm & Send Order via WhatsApp 💬",
    "المجموع الفرعي:": "Subtotal:", "خصم الدفع كاش (5%):": "Cash discount (5%):", "خصم الكوبون:": "Coupon discount:",
    "الإجمالي المطلوب:": "Total Due:", "تفعيل": "Apply",
    "القاهرة والجيزة (شحن 60 ج.م)": "Cairo & Giza (shipping 60 EGP)",
    "الإسكندرية والدلتا (شحن 75 ج.م)": "Alexandria & Delta (shipping 75 EGP)",
    "الصعيد ومدن القناة (شحن 90 ج.م)": "Upper Egypt & Canal Cities (shipping 90 EGP)",
    "سلتك فارغة حالياً — أضف منتجاً أو باقة لتبدأ الطلب.": "Your cart is empty — add a product or bundle to start your order.",
    "شحن لكل المحافظات": "Shipping to all governorates", "توصيل سريع 🚚": "Fast Delivery 🚚",
    "خدمة عملاء سريعة على واتساب": "Fast WhatsApp customer service",
    "أسعار منافسة وعروض مستمرة": "Competitive prices & ongoing offers",
    "تجربة تسوق موثوقة لمنتجات التجميل والعطور الأصلية": "A trusted shopping experience for original beauty & perfumes",
    "سياسات الثقة": "Trust Policies", "سياسة الخصوصية": "Privacy Policy", "الشحن والاسترجاع": "Shipping & Returns",
    "الأسئلة الشائعة": "FAQ", "تتبع الطلب": "Track Order", "اختبار البشرة": "Skin Quiz",
    "تحدث معنا عبر واتساب": "Chat with us on WhatsApp", "دعم عبر واتساب 💬": "WhatsApp Support 💬",
    "© 2026 كرامة بيوتي — جميع الحقوق محفوظة": "© 2026 Karama Beauty — All rights reserved",
    "باقات الروتين والتجربة الأكثر طلباً": "Most-requested routine & trial bundles",
    "اشترِ الروتين الكامل بسعر أوفر واحصل على نتائج أسرع": "Buy the full routine at a better price for faster results",
    "أصلي 100% • فحص الكود التسلسلي (Batch Code)": "100% Original • Batch Code verified",
    "عينة عطر فاخر (10 مل)": "Luxury Perfume Sample (10ml)", "عينات عطور للتجربة": "Perfume samples to try",
    "جرّبي العطر في منزلك وتُخصم قيمتها من الزجاجة الكاملة.": "Try the perfume at home; its price is deducted from the full bottle.",
    "الأقسام ▾": "Categories ▾", "🚚 تتبع شحنتك": "🚚 Track Shipment", "العروض %": "Offers %",
    "تسوق حسب الماركة": "Shop by Brand", "الكل": "All", "المفضلة": "Favorites",
    "أكمل روتينك": "Complete your routine", "شاهدتها مؤخراً": "Recently Viewed", "قد يعجبك أيضاً": "You May Also Like",
    "تمت الإضافة إلى السلة": "Added to cart"
  };

  function getLang() { try { return localStorage.getItem(LANG_KEY) || "ar"; } catch (e) { return "ar"; } }
  function setLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch (e) {} }

  var originals = new Map();
  function translate(root) {
    var lang = getLang();
    var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      var t = n.nodeValue;
      if (!t || !t.trim()) return;
      if (!originals.has(n)) originals.set(n, t);
      var orig = originals.get(n);
      if (lang === "en") {
        var key = orig.trim();
        if (DICT[key]) n.nodeValue = orig.replace(key, DICT[key]);
      } else {
        n.nodeValue = orig;
      }
    });
    // placeholders
    document.querySelectorAll("input[placeholder]").forEach(function (inp) {
      if (!inp.__origPh) inp.__origPh = inp.getAttribute("placeholder");
      if (lang === "en" && inp.__origPh.indexOf("ابحث") === 0) inp.setAttribute("placeholder", "Search perfumes, serums, skin type...");
      else if (lang === "ar") inp.setAttribute("placeholder", inp.__origPh);
    });
  }

  var observer = null, debounce = null;
  function watch() {
    if (observer) return;
    observer = new MutationObserver(function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () { translate(document.body); }, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function renderLangBtn() {
    try {
      if (document.getElementById("karama-lang-btn")) return;
      var header = document.querySelector("header");
      if (!header) return;
      var actions = header.querySelector(".flex.items-center.gap-2");
      if (!actions) return;
      var btn = document.createElement("button");
      btn.id = "karama-lang-btn";
      btn.style.cssText = "background:#fff;color:" + PLUM + ";border:1px solid rgba(212,175,55,.6);font-weight:800;font-size:13px;padding:8px 14px;border-radius:999px;cursor:pointer;white-space:nowrap";
      btn.textContent = getLang() === "en" ? "عربي" : "EN";
      btn.addEventListener("click", function () {
        var next = getLang() === "en" ? "ar" : "en";
        setLang(next);
        btn.textContent = next === "en" ? "عربي" : "EN";
        translate(document.body);
      });
      actions.appendChild(btn);
    } catch (e) {}
  }

  // ---------- Beauty tips section ----------
  function renderTips() {
    try {
      if (document.getElementById("karama-tips")) return;
      var footer = document.querySelector("footer");
      if (!footer || !footer.parentNode) return;
      var tips = [
        { icon: "🧴", title: "روتين بشرة بسيط وفعّال", body: "غسول لطيف صباحاً ومساءً، ثم سيروم مناسب لنوع بشرتك، ومرطب، وواقي شمس كل صباح — أربع خطوات تكفي لنضارة ثابتة." },
        { icon: "💇‍♀️", title: "شعر صحي من أول غسلة", body: "ركّزي الشامبو على فروة الرأس فقط، والبلسم على الأطراف، واستخدمي ماسك ترطيب مرة أسبوعياً لتقليل الهيشان والتقصف." },
        { icon: "🌸", title: "عطر يدوم أطول", body: "رشّي العطر على نقاط النبض بعد الترطيب مباشرة — الجلد المرطب يحتفظ بالرائحة ساعات أطول من الجلد الجاف." },
        { icon: "💄", title: "مكياج يومي ثابت", body: "ابدئي ببرايمر خفيف، وطبقات رقيقة من كريم الأساس، وثبّتي ببودرة شفافة على منطقة الـT فقط لإطلالة طبيعية تدوم." }
      ];
      var sec = document.createElement("section");
      sec.id = "karama-tips";
      sec.className = "max-w-6xl mx-auto px-4 py-10";
      sec.innerHTML = '<h3 class="karama-section-title font-extrabold mb-5">✨ نصايح الجمال من كرامة</h3>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">'
        + tips.map(function (t) {
            return '<article style="background:linear-gradient(180deg,#ffffff,#fdf6f8);border:1px solid rgba(212,175,55,.4);border-top:4px solid ' + GOLD + ';border-radius:20px;padding:20px;box-shadow:0 8px 22px rgba(158,71,112,.08)">'
              + '<div style="font-size:30px;margin-bottom:8px">' + t.icon + '</div>'
              + '<h4 style="font-size:16px;font-weight:800;color:' + PLUM + ';margin:0 0 8px">' + t.title + '</h4>'
              + '<p style="font-size:13.5px;line-height:1.9;color:#57534e;margin:0">' + t.body + '</p></article>';
          }).join("")
        + '</div>';
      footer.parentNode.insertBefore(sec, footer);
    } catch (e) {}
  }

  function init() {
    renderLangBtn();
    renderTips();
    if (getLang() === "en") translate(document.body);
    watch();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
// ===== Karama Beauty v16 module (2026-11-29) =====
// Luxury redesign additions: stock indicator on cards, visual category cards,
// instant search suggestions, floating beauty advisor chat, mobile bottom nav.
// Appended as its own IIFE; uses globals from index.html + earlier loader modules.
(function () {
  "use strict";
  var WA = "https://wa.me/201064199914";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function egp(n) {
    try { return window.formatEGP(n); } catch (e) { return Number(n).toLocaleString("ar-EG") + " ج.م"; }
  }
  function prods() { return (typeof PRODUCTS !== "undefined" && Array.isArray(PRODUCTS)) ? PRODUCTS : []; }
  function byId(id) { return prods().find(function (p) { return p.id === id; }); }

  // ---------- 1) Stock indicator on product cards ----------
  function stockPill(p) {
    var s = Number(p.stock) || 0;
    if (s <= 0) return '<span class="karama-stock-pill karama-stock-out">نفدت الكمية</span>';
    if (s <= 3) return '<span class="karama-stock-pill karama-stock-low">آخر قطع متبقية</span>';
    return '<span class="karama-stock-pill karama-stock-ok">متوفر</span>';
  }
  function wrapCard() {
    if (typeof window.productCardHTML !== "function" || window.productCardHTML._v16) return;
    var orig = window.productCardHTML;
    var wrapped = function (p) {
      var html = orig(p);
      var anchor = '<div class="flex items-center justify-between gap-2 pt-3 border-t border-stone-100">';
      if (html.indexOf(anchor) > -1) {
        html = html.replace(anchor, '<div>' + stockPill(p) + '</div>' + anchor);
      }
      return html;
    };
    wrapped._v16 = true;
    window.productCardHTML = wrapped;
  }

  // ---------- 2) Visual category cards ----------
  var CAT_CARDS = [
    { label: "مستحضرات التجميل", db: "مكياج", sub: "فاونديشن، روج، ماسكارا وأكثر" },
    { label: "العناية بالبشرة", db: "عناية بالبشرة", sub: "سيرومات، مرطبات وواقي شمس" },
    { label: "العناية الشخصية", db: "عناية بالجسم والاستحمام", sub: "عناية يومية بالجسم والاستحمام" },
    { label: "العطور", db: "عطور وبخاخات الجسم", sub: "عطور أصلية وبخاخات جسم" }
  ];
  window.karamaFilterCategory = function (dbCat) {
    try {
      var list = prods().filter(function (p) { return p.category === dbCat; });
      var grid = document.getElementById("products-grid");
      var empty = document.getElementById("empty-state");
      var countEl = document.getElementById("catalog-count");
      if (!grid) return;
      if (countEl) countEl.textContent = list.length.toLocaleString("ar-EG") + " منتج";
      if (!list.length) { grid.innerHTML = ""; if (empty) empty.classList.remove("hidden"); }
      else { if (empty) empty.classList.add("hidden"); grid.innerHTML = list.map(window.productCardHTML).join(""); }
      var cat = document.getElementById("catalog");
      if (cat) cat.scrollIntoView({ behavior: "smooth" });
    } catch (e) {}
  };
  function renderCategoryCards() {
    try {
      if (document.getElementById("karama-cat-cards")) return;
      var bundles = document.getElementById("bundles");
      if (!bundles || !bundles.parentNode) return;
      var list = prods();
      if (!list.length) return;
      var cards = CAT_CARDS.map(function (c) {
        var inCat = list.filter(function (p) { return p.category === c.db; });
        var withImg = inCat.find(function (p) { return p.imageUrl; });
        var img = withImg ? withImg.imageUrl : "";
        return '<div class="karama-cat-card" onclick="karamaFilterCategory(\'' + esc(c.db) + '\')">'
          + (img ? '<img src="' + esc(img) + '" alt="' + esc(c.label) + '" loading="lazy">' : '<div style="height:150px;background:linear-gradient(135deg,#F5EBE8,#EFE3D8)"></div>')
          + '<div class="karama-cat-label"><b>' + esc(c.label) + '</b><span>' + esc(c.sub) + ' • ' + inCat.length.toLocaleString("ar-EG") + ' منتج</span></div></div>';
      }).join("");
      var sec = document.createElement("section");
      sec.id = "karama-cat-cards";
      sec.className = "max-w-6xl mx-auto px-4 pt-8";
      sec.innerHTML = '<h3 class="karama-section-title font-extrabold mb-5">تسوقي حسب القسم</h3>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px">' + cards + '</div>';
      bundles.parentNode.insertBefore(sec, bundles);
    } catch (e) {}
  }

  // ---------- 3) Instant search suggestions ----------
  function renderSearchSuggest() {
    try {
      var input = document.getElementById("search-input");
      if (!input || input._v16) return;
      input._v16 = true;
      var wrap = input.parentNode;
      wrap.style.position = "relative";
      var box = document.createElement("div");
      box.id = "karama-search-suggest";
      box.style.display = "none";
      wrap.appendChild(box);
      function hide() { box.style.display = "none"; }
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        if (q.length < 2) { hide(); return; }
        var hits = prods().filter(function (p) {
          return p.name.toLowerCase().indexOf(q) > -1 || (p.shortDesc || "").toLowerCase().indexOf(q) > -1;
        }).slice(0, 6);
        if (!hits.length) { hide(); return; }
        box.innerHTML = hits.map(function (p) {
          return '<button type="button" data-sku="' + esc(p.id) + '">'
            + (p.imageUrl ? '<img src="' + esc(p.imageUrl) + '" alt="" loading="lazy">' : '')
            + '<span style="flex:1"><span style="display:block;font-size:12.5px;font-weight:700;line-height:1.5">' + esc(p.name) + '</span>'
            + '<span style="font-size:12px;font-weight:800;color:#B76E79">' + egp(p.newPrice) + '</span></span></button>';
        }).join("");
        box.style.display = "block";
        Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
          b.addEventListener("mousedown", function (ev) {
            ev.preventDefault();
            hide();
            if (typeof window.openProductModal === "function") window.openProductModal(b.getAttribute("data-sku"));
          });
        });
      });
      input.addEventListener("blur", function () { setTimeout(hide, 150); });
      document.addEventListener("click", function (ev) { if (!wrap.contains(ev.target)) hide(); });
    } catch (e) {}
  }

  // ---------- 4) Floating beauty advisor ----------
  function scoreByKeywords(list, words) {
    return list.map(function (p) {
      var hay = (p.name + " " + (p.shortDesc || "") + " " + (p.tags || []).join(" ")).toLowerCase();
      var s = 0;
      words.forEach(function (w) { if (hay.indexOf(w) > -1) s++; });
      if (p.oldPrice > p.newPrice) s += 0.5;
      return { p: p, s: s };
    }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3).map(function (x) { return x.p; });
  }
  function advRecommend(catDb, words, maxPrice) {
    var list = prods().filter(function (p) { return p.category === catDb && (!maxPrice || p.newPrice <= maxPrice); });
    if (!list.length) list = prods().filter(function (p) { return p.category === catDb; });
    return scoreByKeywords(list, words || []);
  }
  function renderAdvisor() {
    try {
      if (document.getElementById("karama-advisor-fab")) return;
      var fab = document.createElement("button");
      fab.id = "karama-advisor-fab";
      fab.type = "button";
      fab.innerHTML = "✨ مساعدة كرامة بيوتي";
      var chat = document.createElement("div");
      chat.id = "karama-advisor-chat";
      chat.hidden = true;
      chat.innerHTML = '<div class="karama-adv-head"><b>✨ مساعدة كرامة بيوتي</b>'
        + '<button type="button" id="karama-adv-close" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1">✕</button></div>'
        + '<div class="karama-adv-body" id="karama-adv-body"></div>';
      document.body.appendChild(fab);
      document.body.appendChild(chat);
      var body = chat.querySelector("#karama-adv-body");

      function msg(text) {
        var d = document.createElement("div");
        d.className = "karama-adv-msg";
        d.textContent = text;
        body.appendChild(d);
        body.scrollTop = body.scrollHeight;
      }
      function opts(list, cb) {
        var w = document.createElement("div");
        w.className = "karama-adv-opts";
        list.forEach(function (o) {
          var b = document.createElement("button");
          b.type = "button";
          b.textContent = o.label;
          b.addEventListener("click", function () { w.remove(); msg("اخترتِ: " + o.label); cb(o.value); });
          w.appendChild(b);
        });
        body.appendChild(w);
        body.scrollTop = body.scrollHeight;
      }
      function showProducts(list) {
        if (!list.length) { msg("معلش، ملقيتش منتجات مطابقة دلوقتي. كلمينا واتساب وهنساعدك فوراً 💬"); return; }
        msg("دي ترشيحاتي ليكي من منتجاتنا الأصلية:");
        list.forEach(function (p) {
          var d = document.createElement("div");
          d.className = "karama-adv-prod";
          d.innerHTML = (p.imageUrl ? '<img src="' + esc(p.imageUrl) + '" alt="" loading="lazy">' : '')
            + '<div style="flex:1"><div class="nm">' + esc(p.name) + '</div><div class="pr">' + egp(p.newPrice) + '</div></div>'
            + '<button type="button">أضف للسلة</button>';
          d.querySelector("button").addEventListener("click", function () {
            if (typeof window.addToCart === "function") window.addToCart(p.id);
          });
          body.appendChild(d);
        });
        body.scrollTop = body.scrollHeight;
      }
      function finish() {
        var w = document.createElement("div");
        w.className = "karama-adv-opts";
        var again = document.createElement("button");
        again.type = "button"; again.textContent = "🔄 ابدئي من جديد";
        again.addEventListener("click", function () { body.innerHTML = ""; start(); });
        var wa = document.createElement("button");
        wa.type = "button"; wa.textContent = "💬 استشارة واتساب مجانية";
        wa.addEventListener("click", function () { window.open(WA + "?text=" + encodeURIComponent("أهلاً كرامة بيوتي، محتاجة مساعدة في اختيار منتج مناسب ليا"), "_blank"); });
        w.appendChild(again); w.appendChild(wa);
        body.appendChild(w);
        body.scrollTop = body.scrollHeight;
      }
      function start() {
        msg("أهلاً بيكي في كرامة بيوتي ✨ أنا مساعدتك للجمال. تحبي أساعدك في إيه النهاردة؟");
        opts([
          { label: "روتين بشرة", value: "skin" },
          { label: "عناية بالشعر", value: "hair" },
          { label: "عطر", value: "perfume" },
          { label: "مكياج", value: "makeup" }
        ], function (v) {
          if (v === "skin") {
            msg("تمام! نوع بشرتك إيه؟");
            opts([
              { label: "دهنية", value: ["gel", "جل", "خفيف", "مطفي", "oil control"] },
              { label: "جافة", value: ["مرطب", "كريم", "ترطيب", "cream", "moistur"] },
              { label: "مختلطة", value: ["توازن", "balance", "جل", "مرطب"] },
              { label: "حساسة", value: ["لطيف", "مهدئ", "sensitive", "gentle", "soothing"] }
            ], function (words) { showProducts(advRecommend("عناية بالبشرة", words)); finish(); });
          } else if (v === "hair") {
            msg("إيه أكتر حاجة مضايقاكي في شعرك؟");
            opts([
              { label: "هيشان", value: ["هيشان", "frizz", "تنعيم", "smooth"] },
              { label: "جفاف وتقصف", value: ["ترطيب", "ماسك", "mask", "repair", "إصلاح"] },
              { label: "تساقط", value: ["تساقط", "تقوية", "strength", "كثافة"] },
              { label: "قشرة", value: ["قشرة", "dandruff", "فروة"] }
            ], function (words) { showProducts(advRecommend("عناية بالشعر", words)); finish(); });
          } else if (v === "perfume") {
            msg("ميزانيتك للعطر في حدود كام؟");
            opts([
              { label: "أقل من 500 ج.م", value: 500 },
              { label: "من 500 لـ 1000 ج.م", value: 1000 },
              { label: "فوق 1000 ج.م", value: 0 }
            ], function (max) { showProducts(advRecommend("عطور وبخاخات الجسم", ["perfume", "عطر", "fragrance"], max || 0)); finish(); });
          } else {
            msg("بتدوري على إيه بالظبط؟");
            opts([
              { label: "فاونديشن", value: ["foundation", "فاونديشن", "كريم أساس"] },
              { label: "روج", value: ["lip", "روج", "أحمر شفاه"] },
              { label: "ماسكارا", value: ["mascara", "ماسكارا"] },
              { label: "رموش", value: ["lash", "رموش"] }
            ], function (words) {
              var list = advRecommend("مكياج", words).concat(advRecommend("رموش", words));
              showProducts(scoreByKeywords(list, words));
              finish();
            });
          }
        });
      }
      fab.addEventListener("click", function () {
        chat.hidden = !chat.hidden;
        if (!chat.hidden && !body.children.length) start();
      });
      chat.querySelector("#karama-adv-close").addEventListener("click", function () { chat.hidden = true; });
    } catch (e) {}
  }

  // ---------- 5) Mobile bottom navigation ----------
  function renderBottomNav() {
    try {
      if (document.getElementById("karama-bottom-nav")) return;
      var nav = document.createElement("nav");
      nav.id = "karama-bottom-nav";
      nav.innerHTML =
        '<button type="button" data-act="home"><span class="ic">🏠</span>الرئيسية</button>'
        + '<button type="button" data-act="cats"><span class="ic">🗂️</span>الأقسام</button>'
        + '<button type="button" data-act="cart"><span class="ic">🛍️</span>السلة<span class="bdg" id="karama-nav-cart-badge" style="display:none">0</span></button>'
        + '<a href="' + WA + '" target="_blank" rel="noopener"><span class="ic">💬</span>واتساب</a>';
      document.body.appendChild(nav);
      nav.querySelector('[data-act="home"]').addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
      nav.querySelector('[data-act="cats"]').addEventListener("click", function () {
        var t = document.getElementById("karama-cat-cards") || document.getElementById("catalog");
        if (t) t.scrollIntoView({ behavior: "smooth" });
      });
      nav.querySelector('[data-act="cart"]').addEventListener("click", function () {
        if (typeof window.toggleCart === "function") window.toggleCart(true);
      });
      function syncBadge() {
        var src = document.getElementById("cart-badge");
        var dst = document.getElementById("karama-nav-cart-badge");
        if (!src || !dst) return;
        var n = parseInt(src.textContent, 10) || 0;
        dst.textContent = n;
        dst.style.display = n > 0 ? "flex" : "none";
      }
      var srcBadge = document.getElementById("cart-badge");
      if (srcBadge && window.MutationObserver) {
        new MutationObserver(syncBadge).observe(srcBadge, { childList: true, characterData: true, subtree: true });
      }
      syncBadge();
    } catch (e) {}
  }

  // ---------- init (wait for products, then render) ----------
  function init() {
    wrapCard();
    renderSearchSuggest();
    renderAdvisor();
    renderBottomNav();
    renderCategoryCards();
  }
  function waitProducts(tries) {
    if (prods().length > 20) { init(); return; }
    if (tries > 40) { init(); return; }
    setTimeout(function () { waitProducts(tries + 1); }, 400);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { waitProducts(0); });
  else waitProducts(0);
})();
