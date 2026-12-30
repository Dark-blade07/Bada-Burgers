/* ==========================================================================
   Bada Burgers — Billing & Checkout Script (checkout.html)
   ========================================================================== */

(function () {
  "use strict";

  const {
    initLogoFallback,
    formatINR,
    escapeHtml,
    getIngredientBreakdown,
    calculateCheckoutSummary,
    renderBurgerStackHTML,
    saveBuilderState,
    loadBuilderState,
    clearBuilderState,
    loadCart,
    saveCart,
    saveBillingDraft,
    loadBillingDraft,
    clearBillingDraft,
    generateOrderId
  } = window.BadaBurgers;

  initLogoFallback();

  const params = new URLSearchParams(window.location.search);
  const isCartMode = params.get("mode") === "cart";

  const builderState = loadBuilderState();
  const cartItems = isCartMode ? loadCart() : [];

  let activeState = builderState && builderState.stack.length > 0 ? { ...builderState } : null;
  let extraBurgers = [];

  // If arriving from Cart Drawer with multiple burgers, preview the last burger and include the rest dynamically
  if (isCartMode && cartItems.length > 0) {
    const primary = cartItems[cartItems.length - 1];
    activeState = {
      name: primary.name,
      stack: [...primary.stack],
      quantity: primary.qty || 1,
      isConfirmed: true,
      promoCode: (builderState && builderState.promoCode) || "",
      source: "cart"
    };
    extraBurgers = cartItems.slice(0, -1);
  }

  const emptyView = document.getElementById("empty-state-view");
  const checkoutView = document.getElementById("checkout-view");
  const confirmationView = document.getElementById("confirmation-view");

  function navigateSmoothly(url) {
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducedMotion) {
      document.body.classList.add("page-leaving");
      setTimeout(() => { window.location.href = url; }, 240);
    } else {
      window.location.href = url;
    }
  }

  // Guard: empty state if user navigated directly with no burger
  if (!activeState || !activeState.stack.length) {
    emptyView.classList.remove("hidden");
    document.getElementById("nav-edit-btn").addEventListener("click", () => navigateSmoothly("builder.html"));
    return;
  }

  checkoutView.classList.remove("hidden");

  // Elements
  const form = document.getElementById("checkout-form");
  const formAlert = document.getElementById("form-alert");
  const fullNameInput = document.getElementById("full-name");
  const phoneInput = document.getElementById("phone");
  const emailInput = document.getElementById("email");
  const addressInput = document.getElementById("address");
  const instructionsInput = document.getElementById("instructions");
  const upiIdInput = document.getElementById("upi-id");
  const cardNameInput = document.getElementById("card-name");
  const cardNumberInput = document.getElementById("card-number");
  const cardExpiryInput = document.getElementById("card-expiry");
  const cardCvvInput = document.getElementById("card-cvv");
  const promoInput = document.getElementById("promo-input");
  const promoFeedback = document.getElementById("promo-feedback");
  const placeOrderBtn = document.getElementById("place-order-submit");
  const placeOrderLabel = document.getElementById("place-order-label");

  let selectedMethod = "upi";
  let activePromoCode = activeState.promoCode || "";
  let latestSummary = null;
  let orderPlaced = false;

  // Restore non-sensitive billing draft if user returned from Edit Burger
  const savedDraft = loadBillingDraft();
  if (savedDraft) {
    fullNameInput.value = savedDraft.fullName || "";
    phoneInput.value = savedDraft.phone || "";
    emailInput.value = savedDraft.email || "";
    addressInput.value = savedDraft.address || "";
    instructionsInput.value = savedDraft.instructions || "";
    if (["upi", "card", "cod"].includes(savedDraft.paymentMethod)) {
      selectedMethod = savedDraft.paymentMethod;
    }
  }

  if (activePromoCode) {
    promoInput.value = activePromoCode;
  }

  function persistBillingDraft() {
    saveBillingDraft({
      fullName: fullNameInput.value,
      phone: phoneInput.value,
      email: emailInput.value,
      address: addressInput.value,
      instructions: instructionsInput.value,
      paymentMethod: selectedMethod
    });
  }

  [fullNameInput, phoneInput, emailInput, addressInput, instructionsInput].forEach((el) => {
    el.addEventListener("input", () => {
      clearFieldError(el);
      persistBillingDraft();
    });
  });

  // Return to builder without losing selections
  function goEditBurger() {
    if (orderPlaced) {
      clearBuilderState();
      navigateSmoothly("builder.html?fresh=1");
      return;
    }
    saveBuilderState({
      ...activeState,
      promoCode: activePromoCode,
      isConfirmed: false
    });
    persistBillingDraft();
    navigateSmoothly("builder.html?edit=1");
  }

  document.getElementById("edit-burger-btn").addEventListener("click", goEditBurger);
  document.getElementById("nav-edit-btn").addEventListener("click", goEditBurger);

  // Render Burger Preview + Dynamic Order Summary
  function renderOrderSummary() {
    const stack = activeState.stack;
    const qty = activeState.quantity || 1;
    const breakdown = getIngredientBreakdown(stack, qty);
    const summary = calculateCheckoutSummary({
      stack,
      quantity: qty,
      promoCode: activePromoCode,
      extraBurgers
    });
    latestSummary = summary;

    // Visual burger preview using exact selected layers + top bun
    document.getElementById("preview-burger-stack").innerHTML = renderBurgerStackHTML(stack, {
      includeTopBun: true,
      interactive: false
    });

    document.getElementById("summary-burger-name").textContent = activeState.name;
    document.getElementById("summary-burger-meta").textContent =
      `${stack.length} ${stack.length === 1 ? "layer" : "layers"} + Brioche Bun · ${summary.caloriesPerBurger * qty} cal`;

    document.getElementById("qty-val").textContent = String(qty);
    document.getElementById("qty-dec").disabled = qty <= 1;
    document.getElementById("qty-inc").disabled = qty >= 20;

    // Selected ingredient rows
    document.getElementById("summary-ingredient-list").innerHTML = breakdown
      .map(
        (row) => `
          <div class="ingredient-row">
            <div class="ing-thumb"><img src="${row.img}" alt="${escapeHtml(row.name)}" /></div>
            <div class="ing-row-info">
              <div class="ing-row-name">
                <span>${escapeHtml(row.name)}</span>
                <span class="ing-qty-pill">×${row.qty}</span>
              </div>
              <div class="ing-row-unit">${formatINR(row.unitPrice)} each${row.isBase ? " · Base bun" : ""}</div>
            </div>
            <div class="ing-row-total">${formatINR(row.lineTotal)}</div>
          </div>
        `
      )
      .join("");

    // Extra cart burgers if present
    const extraBox = document.getElementById("extra-cart-box");
    if (extraBurgers.length > 0) {
      extraBox.classList.remove("hidden");
      document.getElementById("extra-cart-list").innerHTML = extraBurgers
        .map(
          (b) => `
            <div class="extra-cart-item">
              <span><strong>${b.qty}× ${escapeHtml(b.name)}</strong></span>
              <strong>${formatINR(b.unitPrice * b.qty)}</strong>
            </div>
          `
        )
        .join("");
    } else {
      extraBox.classList.add("hidden");
    }

    // Dynamic Bill Totals
    document.getElementById("bill-subtotal").textContent = formatINR(summary.subtotal);

    const discountRow = document.getElementById("bill-discount-row");
    const discountLabelEl = document.getElementById("bill-discount-label");
    const discountEl = document.getElementById("bill-discount");

    if (summary.discount > 0) {
      discountRow.classList.add("discount-active");
      discountLabelEl.textContent = summary.discountLabel;
      discountEl.textContent = `−${formatINR(summary.discount)}`;
    } else if (summary.freeDeliveryByPromo) {
      discountRow.classList.add("discount-active");
      discountLabelEl.textContent = summary.discountLabel;
      discountEl.textContent = "Free Delivery";
    } else {
      discountRow.classList.remove("discount-active");
      discountLabelEl.textContent = "Discount";
      discountEl.textContent = "₹0";
    }

    document.getElementById("bill-tax-label").textContent = `Taxes (GST ${summary.taxRatePercent}%)`;
    document.getElementById("bill-tax").textContent = formatINR(summary.tax);

    const deliveryEl = document.getElementById("bill-delivery");
    const deliveryNoteEl = document.getElementById("bill-delivery-note");
    if (summary.deliveryFee === 0) {
      deliveryEl.innerHTML = `<span class="strike">${formatINR(summary.baseDeliveryFee)}</span><span class="free-pill">FREE</span>`;
      deliveryNoteEl.textContent = summary.freeDeliveryByPromo
        ? "Free delivery unlocked via promo code FREEDEL."
        : `Free delivery unlocked on orders ${formatINR(summary.freeDeliveryThreshold)}+!`;
    } else {
      deliveryEl.textContent = formatINR(summary.deliveryFee);
      deliveryNoteEl.textContent = `Add ${formatINR(summary.freeDeliveryShortfall)} more (or use FREEDEL) for free delivery.`;
    }

    document.getElementById("bill-grand-total").textContent = formatINR(summary.grandTotal);
    document.getElementById("cod-payable-amount").textContent = formatINR(summary.grandTotal);
    placeOrderLabel.textContent = `PLACE ORDER · ${formatINR(summary.grandTotal)}`;

    // Promo feedback
    if (activePromoCode) {
      promoFeedback.textContent = summary.promoStatus.message;
      promoFeedback.className = `promo-feedback ${summary.promoStatus.valid ? "ok" : "err"}`;
    } else {
      promoFeedback.textContent = "";
      promoFeedback.className = "promo-feedback";
    }

    // Persist updated quantity & promo code
    saveBuilderState({
      ...activeState,
      promoCode: activePromoCode
    });
  }

  // Quantity Controls
  document.getElementById("qty-dec").addEventListener("click", () => {
    if ((activeState.quantity || 1) > 1) {
      activeState.quantity = (activeState.quantity || 1) - 1;
      renderOrderSummary();
    }
  });
  document.getElementById("qty-inc").addEventListener("click", () => {
    if ((activeState.quantity || 1) < 20) {
      activeState.quantity = (activeState.quantity || 1) + 1;
      renderOrderSummary();
    }
  });

  // Promo Code Handlers
  function applyPromo(code) {
    activePromoCode = String(code || "").trim().toUpperCase();
    promoInput.value = activePromoCode;
    renderOrderSummary();
  }
  document.getElementById("apply-promo-btn").addEventListener("click", () => applyPromo(promoInput.value));
  promoInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyPromo(promoInput.value);
    }
  });
  document.querySelectorAll(".promo-chip").forEach((chip) => {
    chip.addEventListener("click", () => applyPromo(chip.dataset.code));
  });

  // Payment Option Selection
  const paymentCards = document.querySelectorAll(".payment-card");
  function selectPaymentMethod(method) {
    selectedMethod = method;
    paymentCards.forEach((card) => {
      const isMatch = card.dataset.method === method;
      card.classList.toggle("selected", isMatch);
      const radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = isMatch;
    });
    [upiIdInput, cardNameInput, cardNumberInput, cardExpiryInput, cardCvvInput].forEach(clearFieldError);
    persistBillingDraft();
  }

  paymentCards.forEach((card) => {
    const radio = card.querySelector('input[type="radio"]');
    radio.addEventListener("change", () => selectPaymentMethod(card.dataset.method));
  });
  selectPaymentMethod(selectedMethod);

  // UPI App Quick-Handle Chips
  document.querySelectorAll(".upi-app-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".upi-app-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      const handle = chip.dataset.upiHandle;
      const current = upiIdInput.value.trim();
      const prefix = current.includes("@")
        ? current.split("@")[0]
        : current || fullNameInput.value.trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "burgerlover";
      upiIdInput.value = `${prefix}${handle}`;
      clearFieldError(upiIdInput);
      upiIdInput.focus();
    });
  });

  // Input Formatting for Card Number, Expiry & CVV
  cardNumberInput.addEventListener("input", () => {
    const digits = cardNumberInput.value.replace(/\D/g, "").slice(0, 16);
    cardNumberInput.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
    clearFieldError(cardNumberInput);
  });
  cardExpiryInput.addEventListener("input", () => {
    const digits = cardExpiryInput.value.replace(/\D/g, "").slice(0, 4);
    cardExpiryInput.value = digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    clearFieldError(cardExpiryInput);
  });
  cardCvvInput.addEventListener("input", () => {
    cardCvvInput.value = cardCvvInput.value.replace(/\D/g, "").slice(0, 4);
    clearFieldError(cardCvvInput);
  });
  [upiIdInput, cardNameInput].forEach((el) => el.addEventListener("input", () => clearFieldError(el)));

  // Validation Helpers
  function setFieldError(inputEl, message) {
    inputEl.classList.add("invalid");
    inputEl.setAttribute("aria-invalid", "true");
    const errEl = document.getElementById(`err-${inputEl.id}`);
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.add("visible");
    }
  }

  function clearFieldError(inputEl) {
    inputEl.classList.remove("invalid");
    inputEl.removeAttribute("aria-invalid");
    const errEl = document.getElementById(`err-${inputEl.id}`);
    if (errEl) {
      errEl.textContent = "";
      errEl.classList.remove("visible");
    }
  }

  function validateForm() {
    const errors = [];
    formAlert.classList.remove("visible");

    const fullName = fullNameInput.value.trim();
    if (fullName.length < 2) {
      setFieldError(fullNameInput, "Please enter your full name (at least 2 characters).");
      errors.push(fullNameInput);
    } else {
      clearFieldError(fullNameInput);
    }

    const phoneDigits = phoneInput.value.replace(/\D/g, "");
    const validPhone = phoneDigits.length === 10 || (phoneDigits.length === 12 && phoneDigits.startsWith("91"));
    if (!validPhone) {
      setFieldError(phoneInput, "Please enter a valid 10-digit phone number.");
      errors.push(phoneInput);
    } else {
      clearFieldError(phoneInput);
    }

    const emailVal = emailInput.value.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(emailVal)) {
      setFieldError(emailInput, "Please enter a valid email address.");
      errors.push(emailInput);
    } else {
      clearFieldError(emailInput);
    }

    const addressVal = addressInput.value.trim();
    if (addressVal.length < 10) {
      setFieldError(addressInput, "Please enter your complete delivery address (at least 10 characters).");
      errors.push(addressInput);
    } else {
      clearFieldError(addressInput);
    }

    // Payment-specific validation
    if (selectedMethod === "upi") {
      const upiVal = upiIdInput.value.trim();
      const upiRegex = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;
      if (!upiRegex.test(upiVal)) {
        setFieldError(upiIdInput, "Please enter a valid UPI ID (e.g. name@okaxis).");
        errors.push(upiIdInput);
      } else {
        clearFieldError(upiIdInput);
      }
    } else if (selectedMethod === "card") {
      if (cardNameInput.value.trim().length < 2) {
        setFieldError(cardNameInput, "Please enter the cardholder's name.");
        errors.push(cardNameInput);
      } else {
        clearFieldError(cardNameInput);
      }

      const cardDigits = cardNumberInput.value.replace(/\D/g, "");
      if (cardDigits.length !== 16) {
        setFieldError(cardNumberInput, "Please enter a 16-digit card number.");
        errors.push(cardNumberInput);
      } else {
        clearFieldError(cardNumberInput);
      }

      const expVal = cardExpiryInput.value.trim();
      const expMatch = expVal.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
      if (!expMatch) {
        setFieldError(cardExpiryInput, "Enter expiry in MM/YY format.");
        errors.push(cardExpiryInput);
      } else {
        const expMonth = Number(expMatch[1]);
        const expYear = 2000 + Number(expMatch[2]);
        const now = new Date();
        const isPast = expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1);
        if (isPast) {
          setFieldError(cardExpiryInput, "This card expiry date is in the past.");
          errors.push(cardExpiryInput);
        } else {
          clearFieldError(cardExpiryInput);
        }
      }

      const cvvDigits = cardCvvInput.value.replace(/\D/g, "");
      if (cvvDigits.length < 3 || cvvDigits.length > 4) {
        setFieldError(cardCvvInput, "Enter a valid 3 or 4 digit CVV.");
        errors.push(cardCvvInput);
      } else {
        clearFieldError(cardCvvInput);
      }
    }

    if (errors.length > 0) {
      formAlert.textContent = `Please fix ${errors.length === 1 ? "the highlighted field" : `the ${errors.length} highlighted fields`} before placing your order.`;
      formAlert.classList.add("visible");
      errors[0].focus({ preventScroll: false });
      errors[0].scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  // Render Confirmation Screen
  function showOrderConfirmation() {
    const orderId = generateOrderId();
    const placedTime = new Date().toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short"
    });
    const stack = activeState.stack;
    const qty = activeState.quantity || 1;
    const breakdown = getIngredientBreakdown(stack, qty);
    const summary = latestSummary;

    let paymentDisplay = "Cash on Delivery";
    let mockBannerHtml =
      "<strong>Mock Checkout Completed (Cash on Delivery):</strong> Your order has been recorded locally for demonstration. No live gateway charge was processed.";

    if (selectedMethod === "upi") {
      paymentDisplay = `UPI (${upiIdInput.value.trim()}) · Mock Checkout`;
      mockBannerHtml =
        "<strong>Mock Checkout Completed (UPI):</strong> No real UPI payment was initiated or charged. This is a simulated checkout confirmation.";
    } else if (selectedMethod === "card") {
      const digits = cardNumberInput.value.replace(/\D/g, "");
      const last4 = digits.slice(-4);
      paymentDisplay = `Card ending in •••• ${last4} · Mock Checkout`;
      mockBannerHtml =
        "<strong>Mock Checkout Completed (Card):</strong> No real card payment was charged or processed. Card details were not stored.";
    }

    document.getElementById("confirm-order-id").textContent = `ORDER #${orderId}`;
    document.getElementById("confirm-timestamp").textContent = `Placed on ${placedTime}`;
    document.getElementById("confirm-mock-note").innerHTML = mockBannerHtml;

    document.getElementById("confirm-burger-stack").innerHTML = renderBurgerStackHTML(stack, {
      includeTopBun: true,
      interactive: false
    });
    document.getElementById("confirm-burger-title").textContent = `${qty}× ${activeState.name}`;
    document.getElementById("confirm-burger-sub").textContent =
      `${stack.length} selected layers · ${summary.caloriesPerBurger * qty} cal`;

    document.getElementById("confirm-ingredient-list").innerHTML = breakdown
      .map(
        (row) => `
          <div class="ingredient-row">
            <div class="ing-thumb"><img src="${row.img}" alt="${escapeHtml(row.name)}" /></div>
            <div class="ing-row-info">
              <div class="ing-row-name">
                <span>${escapeHtml(row.name)}</span>
                <span class="ing-qty-pill">×${row.qty}</span>
              </div>
              <div class="ing-row-unit">${formatINR(row.unitPrice)} each</div>
            </div>
            <div class="ing-row-total">${formatINR(row.lineTotal)}</div>
          </div>
        `
      )
      .join("");

    const instructionsText = instructionsInput.value.trim();
    document.getElementById("confirm-customer-details").innerHTML = `
      <dt>Name</dt><dd>${escapeHtml(fullNameInput.value.trim())}</dd>
      <dt>Phone</dt><dd>${escapeHtml(phoneInput.value.trim())}</dd>
      <dt>Email</dt><dd>${escapeHtml(emailInput.value.trim())}</dd>
      <dt>Address</dt><dd>${escapeHtml(addressInput.value.trim())}</dd>
      ${instructionsText ? `<dt>Instructions</dt><dd>${escapeHtml(instructionsText)}</dd>` : ""}
      <dt>Payment</dt><dd>${escapeHtml(paymentDisplay)}</dd>
    `;

    document.getElementById("confirm-bill-box").innerHTML = `
      <div class="bill-line"><span>Subtotal</span><strong>${formatINR(summary.subtotal)}</strong></div>
      <div class="bill-line ${summary.discount > 0 ? "discount-active" : ""}">
        <span>${escapeHtml(summary.discount > 0 ? summary.discountLabel : "Discount")}</span>
        <strong>${summary.discount > 0 ? `−${formatINR(summary.discount)}` : "₹0"}</strong>
      </div>
      <div class="bill-line"><span>Taxes (GST ${summary.taxRatePercent}%)</span><strong>${formatINR(summary.tax)}</strong></div>
      <div class="bill-line"><span>Delivery Charges</span><strong>${summary.deliveryFee === 0 ? "FREE" : formatINR(summary.deliveryFee)}</strong></div>
      <div class="bill-total"><span>Total Payable</span><span>${formatINR(summary.grandTotal)}</span></div>
    `;

    // Update stepper & navbar button
    orderPlaced = true;
    document.getElementById("step-checkout").className = "step-pill done";
    document.getElementById("step-checkout").textContent = "✓ 2. Checkout";
    document.getElementById("step-confirmed").className = "step-pill active";
    document.getElementById("nav-edit-btn").textContent = "← New Burger";

    // Clear sensitive inputs & completed draft state
    cardNumberInput.value = "";
    cardExpiryInput.value = "";
    cardCvvInput.value = "";
    clearBuilderState();
    clearBillingDraft();
    if (isCartMode) saveCart([]);

    checkoutView.classList.add("hidden");
    confirmationView.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Form Submission
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    placeOrderBtn.disabled = true;
    placeOrderLabel.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Confirming Order…</span>`;

    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => {
      showOrderConfirmation();
    }, reducedMotion ? 0 : 520);
  });

  document.getElementById("build-another-btn").addEventListener("click", () => {
    clearBuilderState();
    navigateSmoothly("builder.html?fresh=1");
  });
  document.getElementById("print-receipt-btn").addEventListener("click", () => window.print());
  document.getElementById("back-home-btn").addEventListener("click", (e) => {
    e.preventDefault();
    navigateSmoothly("index.html");
  });

  // Initial render
  renderOrderSummary();
})();
