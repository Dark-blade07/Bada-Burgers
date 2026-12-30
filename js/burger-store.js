/* ==========================================================================
   Bada Burgers — Shared Catalog, Dynamic Pricing, Stack Preview & State Store
   Reused across builder.html and checkout.html to keep pricing & state in sync.
   ========================================================================== */

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    BUILDER_STATE: "badaBurgers_builderState_v1",
    CART: "badaBurgers_cart_v1",
    BILLING_DRAFT: "badaBurgers_billingDraft_v1",
    LAST_ORDER: "badaBurgers_lastOrder_v1"
  };

  // Pricing in Indian Rupees (INR)
  const BOTTOM_BUN = {
    id: "bun-bottom",
    name: "Toasted Brioche Bun",
    price: 49,
    cal: 150,
    img: "bootmbun.png"
  };

  const TOP_BUN_IMG = "topbun.png";

  const INGREDIENTS = [
    { id: "patty-beef", cat: "Patties", name: "Beef Smash Patty", price: 129, cal: 290, img: "beefsmashpatty.png", cls: "" },
    { id: "patty-chicken", cat: "Patties", name: "Fried Chicken Fillet", price: 149, cal: 320, img: "friedchickenfillet.png", cls: "" },
    { id: "cheese-cheddar", cat: "Cheese", name: "Melted Cheddar", price: 35, cal: 110, img: "orangecheddarcheese.png", cls: "cheese-layer" },
    { id: "veg-lettuce", cat: "Veggies", name: "Green Leaf Lettuce", price: 20, cal: 10, img: "greenleaflettuce.png", cls: "" },
    { id: "veg-tomato", cat: "Veggies", name: "Tomato Slices", price: 25, cal: 15, img: "tomatoslices.png", cls: "" },
    { id: "veg-pickles", cat: "Veggies", name: "Pickles & Jalapeños", price: 25, cal: 15, img: "pickles.png", cls: "" },
    { id: "sauce-orange", cat: "Sauces", name: "House Burger Sauce", price: 20, cal: 90, img: "orangeburgersauce.png", cls: "sauce-layer" }
  ];

  const PRESETS = [
    {
      name: "Classic Smash",
      layers: ["sauce-orange", "patty-beef", "cheese-cheddar", "veg-tomato", "veg-lettuce"],
      desc: "House sauce, beef smash patty, melted cheddar, tomato slices, crisp lettuce."
    },
    {
      name: "Double Bada Tower",
      layers: ["sauce-orange", "patty-beef", "cheese-cheddar", "patty-beef", "cheese-cheddar", "veg-pickles", "veg-lettuce"],
      desc: "Double beef smash, double melted cheddar, pickles & jalapeños, house sauce."
    },
    {
      name: "Spicy Crispy Chicken",
      layers: ["sauce-orange", "patty-chicken", "cheese-cheddar", "veg-pickles", "veg-tomato", "veg-lettuce"],
      desc: "Fried chicken fillet, melted cheddar, pickles & jalapeños, tomato, lettuce."
    }
  ];

  const CATEGORIES = ["Patties", "Cheese", "Veggies", "Sauces"];

  const PRICING_CONFIG = {
    gstRate: 0.05,
    deliveryFee: 39,
    freeDeliveryThreshold: 299,
    autoDiscountThreshold: 400,
    autoDiscountRate: 0.1
  };

  const PROMO_CODES = {
    BADA10: {
      code: "BADA10",
      type: "percent",
      value: 0.1,
      minSubtotal: 150,
      label: "10% off (BADA10)"
    },
    BADA50: {
      code: "BADA50",
      type: "flat",
      value: 50,
      minSubtotal: 250,
      label: "₹50 off (BADA50)"
    },
    FREEDEL: {
      code: "FREEDEL",
      type: "free_delivery",
      value: 0,
      minSubtotal: 0,
      label: "Free Delivery (FREEDEL)"
    }
  };

  function initLogoFallback() {
    document.querySelectorAll(".brand-logo-img").forEach((img) => {
      const showFallback = () => {
        img.style.display = "none";
        if (img.nextElementSibling) {
          img.nextElementSibling.style.display = "inline-block";
        }
      };
      img.addEventListener("error", showFallback);
      if (img.complete && img.naturalWidth === 0) {
        showFallback();
      }
    });
  }

  function getIngredientById(id) {
    return INGREDIENTS.find((item) => item.id === id) || null;
  }

  function sanitizeStack(stack) {
    if (!Array.isArray(stack)) return [];
    return stack.filter((id) => Boolean(getIngredientById(id)));
  }

  function formatINR(amount) {
    const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
    return `₹${safe.toLocaleString("en-IN")}`;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function calcBurgerTotals(stack) {
    const clean = sanitizeStack(stack);
    let price = BOTTOM_BUN.price;
    let cal = BOTTOM_BUN.cal;
    clean.forEach((id) => {
      const item = getIngredientById(id);
      if (item) {
        price += item.price;
        cal += item.cal;
      }
    });
    return { price, cal, layerCount: clean.length };
  }

  /**
   * Groups the burger's base bun + selected layers into billable ingredient rows
   * preserving first-appearance order while tracking quantities and line totals.
   */
  function getIngredientBreakdown(stack, burgerQty) {
    const qtyMultiplier = Math.max(1, Number(burgerQty) || 1);
    const clean = sanitizeStack(stack);
    const rows = [
      {
        id: BOTTOM_BUN.id,
        name: BOTTOM_BUN.name,
        img: BOTTOM_BUN.img,
        unitPrice: BOTTOM_BUN.price,
        qtyPerBurger: 1,
        qty: qtyMultiplier,
        lineTotal: BOTTOM_BUN.price * qtyMultiplier,
        cal: BOTTOM_BUN.cal * qtyMultiplier,
        isBase: true
      }
    ];

    const map = new Map();
    clean.forEach((id) => {
      const item = getIngredientById(id);
      if (!item) return;
      if (!map.has(id)) {
        const entry = {
          id: item.id,
          name: item.name,
          img: item.img,
          unitPrice: item.price,
          qtyPerBurger: 1,
          qty: qtyMultiplier,
          lineTotal: item.price * qtyMultiplier,
          cal: item.cal * qtyMultiplier,
          isBase: false
        };
        map.set(id, entry);
        rows.push(entry);
      } else {
        const entry = map.get(id);
        entry.qtyPerBurger += 1;
        entry.qty = entry.qtyPerBurger * qtyMultiplier;
        entry.lineTotal = entry.unitPrice * entry.qty;
        entry.cal = item.cal * entry.qty;
      }
    });

    return rows;
  }

  /**
   * Dynamically calculates subtotal, discounts, GST, delivery fee, and grand total.
   */
  function calculateCheckoutSummary({ stack, quantity = 1, promoCode = "", extraBurgers = [] }) {
    const safeQty = Math.max(1, Math.min(20, Number(quantity) || 1));
    const cleanStack = sanitizeStack(stack);
    const primaryTotals = calcBurgerTotals(cleanStack);
    const primarySubtotal = cleanStack.length > 0 ? primaryTotals.price * safeQty : 0;

    let extraSubtotal = 0;
    const validExtras = Array.isArray(extraBurgers) ? extraBurgers : [];
    validExtras.forEach((entry) => {
      const entryStack = sanitizeStack(entry.stack);
      if (entryStack.length > 0) {
        const entryTotals = calcBurgerTotals(entryStack);
        const entryQty = Math.max(1, Number(entry.qty) || 1);
        extraSubtotal += entryTotals.price * entryQty;
      }
    });

    const subtotal = primarySubtotal + extraSubtotal;
    const normalizedCode = String(promoCode || "").trim().toUpperCase();
    const promo = normalizedCode ? PROMO_CODES[normalizedCode] || null : null;

    let discount = 0;
    let discountLabel = "No discount applied";
    let promoStatus = { valid: false, message: "" };
    let freeDeliveryByPromo = false;

    if (normalizedCode) {
      if (!promo) {
        promoStatus = { valid: false, message: `Code "${normalizedCode}" is not recognized.` };
      } else if (subtotal < promo.minSubtotal) {
        promoStatus = {
          valid: false,
          message: `Add ${formatINR(promo.minSubtotal - subtotal)} more to use ${promo.code}.`
        };
      } else {
        promoStatus = { valid: true, message: `${promo.label} applied!` };
        if (promo.type === "percent") {
          discount = Math.round(subtotal * promo.value);
          discountLabel = promo.label;
        } else if (promo.type === "flat") {
          discount = Math.min(subtotal, promo.value);
          discountLabel = promo.label;
        } else if (promo.type === "free_delivery") {
          freeDeliveryByPromo = true;
          discountLabel = promo.label;
        }
      }
    }

    // Automatic Big Stack Saver (10% off on subtotals >= ₹400) if no monetary promo discount is active
    if (discount === 0 && subtotal >= PRICING_CONFIG.autoDiscountThreshold) {
      discount = Math.round(subtotal * PRICING_CONFIG.autoDiscountRate);
      discountLabel = `Big Stack Offer (10% off ≥ ${formatINR(PRICING_CONFIG.autoDiscountThreshold)})`;
    }

    const discountedSubtotal = Math.max(0, subtotal - discount);
    const tax = Math.round(discountedSubtotal * PRICING_CONFIG.gstRate);

    const qualifiesForFreeDelivery =
      subtotal === 0 ||
      subtotal >= PRICING_CONFIG.freeDeliveryThreshold ||
      freeDeliveryByPromo;

    const deliveryFee = qualifiesForFreeDelivery ? 0 : PRICING_CONFIG.deliveryFee;
    const freeDeliveryShortfall = qualifiesForFreeDelivery
      ? 0
      : Math.max(0, PRICING_CONFIG.freeDeliveryThreshold - subtotal);

    const grandTotal = discountedSubtotal + tax + deliveryFee;

    return {
      unitPrice: primaryTotals.price,
      caloriesPerBurger: primaryTotals.cal,
      quantity: safeQty,
      subtotal,
      discount,
      discountLabel,
      discountedSubtotal,
      taxRatePercent: Math.round(PRICING_CONFIG.gstRate * 100),
      tax,
      deliveryFee,
      baseDeliveryFee: PRICING_CONFIG.deliveryFee,
      freeDeliveryThreshold: PRICING_CONFIG.freeDeliveryThreshold,
      qualifiesForFreeDelivery,
      freeDeliveryShortfall,
      freeDeliveryByPromo,
      grandTotal,
      promoStatus
    };
  }

  /**
   * Reusable visual stack renderer shared between builder.html and checkout.html.
   */
  function renderBurgerStackHTML(stack, options) {
    const opts = Object.assign({ includeTopBun: false, interactive: false }, options);
    const clean = sanitizeStack(stack);
    let html = `<div class="stack-layer bottom-bun-layer" style="z-index:1;" title="${escapeHtml(BOTTOM_BUN.name)}"><img src="${BOTTOM_BUN.img}" alt="Bottom Bun" /></div>`;

    clean.forEach((id, idx) => {
      const item = getIngredientById(id);
      if (!item) return;
      const idxAttr = opts.interactive ? ` data-idx="${idx}"` : "";
      const titleText = opts.interactive
        ? `Click to remove ${item.name}`
        : `${item.name} (${formatINR(item.price)})`;
      html += `<div class="stack-layer ${item.cls}"${idxAttr} style="z-index:${idx + 2};" title="${escapeHtml(titleText)}"><img src="${item.img}" alt="${escapeHtml(item.name)}" /></div>`;
    });

    if (opts.includeTopBun) {
      html += `<div class="stack-layer top-bun-drop" style="z-index:${clean.length + 3};" title="Toasted Brioche Top Bun"><img src="${TOP_BUN_IMG}" alt="Top Bun" /></div>`;
    }
    return html;
  }

  function safeStorageGet(key) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeStorageRemove(key) {
    try {
      global.localStorage.removeItem(key);
    } catch (_) {
      // ignore storage errors
    }
  }

  function saveBuilderState(state) {
    const payload = {
      name: String(state.name || "My Custom Bada Burger").trim() || "My Custom Bada Burger",
      stack: sanitizeStack(state.stack),
      quantity: Math.max(1, Math.min(20, Number(state.quantity) || 1)),
      isConfirmed: Boolean(state.isConfirmed),
      promoCode: String(state.promoCode || "").trim().toUpperCase(),
      source: state.source || "builder",
      updatedAt: Date.now()
    };
    safeStorageSet(STORAGE_KEYS.BUILDER_STATE, payload);
    return payload;
  }

  function loadBuilderState() {
    const data = safeStorageGet(STORAGE_KEYS.BUILDER_STATE);
    if (!data || typeof data !== "object") return null;
    return {
      name: String(data.name || "My Custom Bada Burger"),
      stack: sanitizeStack(data.stack),
      quantity: Math.max(1, Math.min(20, Number(data.quantity) || 1)),
      isConfirmed: Boolean(data.isConfirmed),
      promoCode: String(data.promoCode || ""),
      source: data.source || "builder",
      updatedAt: data.updatedAt || Date.now()
    };
  }

  function clearBuilderState() {
    safeStorageRemove(STORAGE_KEYS.BUILDER_STATE);
  }

  function saveCart(cartItems) {
    const cleanCart = Array.isArray(cartItems)
      ? cartItems
          .map((item) => {
            const cleanStack = sanitizeStack(item.stack);
            const totals = calcBurgerTotals(cleanStack);
            return {
              name: String(item.name || "Custom Bada Burger"),
              stack: cleanStack,
              unitPrice: totals.price,
              cal: totals.cal,
              stackText: [BOTTOM_BUN.name, ...cleanStack.map((id) => getIngredientById(id).name)].join(", "),
              qty: Math.max(1, Number(item.qty) || 1)
            };
          })
          .filter((item) => item.stack.length > 0)
      : [];
    safeStorageSet(STORAGE_KEYS.CART, cleanCart);
    return cleanCart;
  }

  function loadCart() {
    const raw = safeStorageGet(STORAGE_KEYS.CART);
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        const cleanStack = sanitizeStack(item.stack);
        if (!cleanStack.length) return null;
        const totals = calcBurgerTotals(cleanStack);
        return {
          name: String(item.name || "Custom Bada Burger"),
          stack: cleanStack,
          unitPrice: totals.price,
          cal: totals.cal,
          stackText: [BOTTOM_BUN.name, ...cleanStack.map((id) => getIngredientById(id).name)].join(", "),
          qty: Math.max(1, Number(item.qty) || 1)
        };
      })
      .filter(Boolean);
  }

  function saveBillingDraft(draft) {
    // Only persist non-sensitive billing/delivery fields (never store card numbers or CVV)
    const safeDraft = {
      fullName: String(draft.fullName || ""),
      phone: String(draft.phone || ""),
      email: String(draft.email || ""),
      address: String(draft.address || ""),
      instructions: String(draft.instructions || ""),
      paymentMethod: draft.paymentMethod || "upi"
    };
    safeStorageSet(STORAGE_KEYS.BILLING_DRAFT, safeDraft);
  }

  function loadBillingDraft() {
    const data = safeStorageGet(STORAGE_KEYS.BILLING_DRAFT);
    if (!data || typeof data !== "object") return null;
    return data;
  }

  function clearBillingDraft() {
    safeStorageRemove(STORAGE_KEYS.BILLING_DRAFT);
  }

  function generateOrderId() {
    const now = new Date();
    const year = now.getFullYear();
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `BB-${year}-${rand}`;
  }

  global.BadaBurgers = {
    STORAGE_KEYS,
    BOTTOM_BUN,
    TOP_BUN_IMG,
    INGREDIENTS,
    PRESETS,
    CATEGORIES,
    PRICING_CONFIG,
    PROMO_CODES,
    initLogoFallback,
    getIngredientById,
    sanitizeStack,
    formatINR,
    escapeHtml,
    calcBurgerTotals,
    getIngredientBreakdown,
    calculateCheckoutSummary,
    renderBurgerStackHTML,
    saveBuilderState,
    loadBuilderState,
    clearBuilderState,
    saveCart,
    loadCart,
    saveBillingDraft,
    loadBillingDraft,
    clearBillingDraft,
    generateOrderId
  };
})(window);
