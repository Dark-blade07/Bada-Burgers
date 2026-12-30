/* ==========================================================================
   Bada Burgers — Custom Drag & Drop Builder Script (builder.html)
   ========================================================================== */

(function () {
  "use strict";

  const {
    BOTTOM_BUN,
    INGREDIENTS,
    PRESETS,
    CATEGORIES,
    initLogoFallback,
    getIngredientById: byId,
    formatINR,
    calcBurgerTotals,
    renderBurgerStackHTML,
    saveBuilderState,
    loadBuilderState,
    saveCart,
    loadCart
  } = window.BadaBurgers;

  initLogoFallback();

  let activeCat = "Patties";
  let stack = [];
  let isConfirmed = false;
  let burgerQuantity = 1;
  let savedPromoCode = "";
  let cart = loadCart();
  let isRedirecting = false;

  const nameInput = document.getElementById("burger-name-input");
  const params = new URLSearchParams(window.location.search);
  const urlName = params.get("name");
  const isEditReturn = params.get("edit") === "1";
  const isFreshStart = params.get("fresh") === "1";

  // Restore saved builder state when returning from checkout (or reloading mid-build)
  const persisted = !isFreshStart ? loadBuilderState() : null;
  if (persisted && persisted.stack.length > 0 && (isEditReturn || !urlName)) {
    stack = [...persisted.stack];
    nameInput.value = persisted.name || "My Custom Bada Burger";
    burgerQuantity = persisted.quantity || 1;
    savedPromoCode = persisted.promoCode || "";
    isConfirmed = false;
  } else if (urlName) {
    nameInput.value = urlName;
  }

  function persistDraft(confirmedFlag) {
    saveBuilderState({
      name: nameInput.value.trim() || "My Custom Bada Burger",
      stack,
      quantity: burgerQuantity,
      isConfirmed: Boolean(confirmedFlag),
      promoCode: savedPromoCode,
      source: "builder"
    });
  }

  nameInput.addEventListener("input", () => persistDraft(isConfirmed));

  function navigateSmoothly(url, delayMs) {
    if (isRedirecting) return;
    isRedirecting = true;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = reducedMotion ? 0 : (delayMs || 0);
    setTimeout(() => {
      if (!reducedMotion) {
        document.body.classList.add("page-leaving");
        setTimeout(() => { window.location.href = url; }, 260);
      } else {
        window.location.href = url;
      }
    }, wait);
  }

  function renderTabs() {
    const tabsEl = document.getElementById("cat-tabs");
    tabsEl.innerHTML = CATEGORIES.map(
      (c) => `<button type="button" class="cat-tab ${c === activeCat ? "active" : ""}" data-cat="${c}">${c}</button>`
    ).join("");
    tabsEl.querySelectorAll(".cat-tab").forEach((b) =>
      b.addEventListener("click", () => {
        activeCat = b.dataset.cat;
        renderTabs();
        renderPantry();
      })
    );
  }

  function renderPantry() {
    const list = document.getElementById("pantry-list");
    list.innerHTML = INGREDIENTS.filter((i) => i.cat === activeCat).map(
      (item) => `
        <div class="ing-card" draggable="true" data-id="${item.id}">
          <div class="ing-icon"><img src="${item.img}" alt="${item.name}" /></div>
          <div class="ing-info">
            <div class="ing-name">${item.name}</div>
            <div class="ing-meta">${formatINR(item.price)} · ${item.cal} cal</div>
          </div>
          <button type="button" class="ing-add-btn" data-add="${item.id}" aria-label="Add ${item.name}">+</button>
        </div>
      `
    ).join("");

    list.querySelectorAll(".ing-card").forEach((card) => {
      card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", card.dataset.id));
      card.addEventListener("click", (e) => {
        if (!e.target.closest(".ing-add-btn")) addIngredient(card.dataset.id);
      });
    });
    list.querySelectorAll(".ing-add-btn").forEach((b) =>
      b.addEventListener("click", () => addIngredient(b.dataset.add))
    );
  }

  function addIngredient(id) {
    if (!byId(id) || isRedirecting) return;
    isConfirmed = false;
    stack.push(id);
    renderBuilder();
  }

  function calcTotals() {
    return calcBurgerTotals(stack);
  }

  function renderBuilder() {
    document.getElementById("empty-hint").style.display = stack.length === 0 ? "block" : "none";

    document.getElementById("burger-stack").innerHTML = renderBurgerStackHTML(stack, {
      includeTopBun: isConfirmed,
      interactive: !isConfirmed
    });

    document.querySelectorAll("#burger-stack [data-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        if (!isConfirmed && !isRedirecting) {
          stack.splice(Number(el.dataset.idx), 1);
          renderBuilder();
        }
      });
    });

    const listEl = document.getElementById("layer-list");
    listEl.innerHTML =
      stack
        .map((id, idx) => {
          const item = byId(id);
          return `<div class="layer-row"><span>${item.name}</span><div><button class="mini-btn" data-up="${idx}" aria-label="Move ${item.name} up">↑</button> <button class="mini-btn" data-down="${idx}" aria-label="Move ${item.name} down">↓</button> <button class="mini-btn remove" data-del="${idx}" aria-label="Remove ${item.name}">×</button></div></div>`;
        })
        .join("") || `<div class="layer-empty-msg">Bottom bun is empty. Add ingredients!</div>`;

    listEl.querySelectorAll("[data-up]").forEach((b) => {
      b.onclick = () => {
        const i = +b.dataset.up;
        if (i < stack.length - 1) {
          [stack[i], stack[i + 1]] = [stack[i + 1], stack[i]];
          renderBuilder();
        }
      };
    });
    listEl.querySelectorAll("[data-down]").forEach((b) => {
      b.onclick = () => {
        const i = +b.dataset.down;
        if (i > 0) {
          [stack[i], stack[i - 1]] = [stack[i - 1], stack[i]];
          renderBuilder();
        }
      };
    });
    listEl.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => {
        isConfirmed = false;
        stack.splice(+b.dataset.del, 1);
        renderBuilder();
      };
    });

    const t = calcTotals();
    document.getElementById("summary-cal").textContent = `${t.cal} cal`;
    document.getElementById("summary-price").textContent = formatINR(t.price);

    const confirmBtn = document.getElementById("confirm-build-btn");
    const editBtn = document.getElementById("edit-again-btn");
    const cartBtn = document.getElementById("add-to-cart-btn");

    confirmBtn.disabled = stack.length === 0 || isConfirmed || isRedirecting;
    confirmBtn.style.display = isConfirmed ? "none" : "inline-flex";
    editBtn.classList.toggle("is-hidden", !(isConfirmed && !isRedirecting));
    cartBtn.disabled = stack.length === 0 || isRedirecting;
    cartBtn.textContent = stack.length > 0 ? "Add to Cart" : "Add Ingredients First";

    persistDraft(isConfirmed);
  }

  const dropZone = document.getElementById("drop-zone");
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    const id = e.dataTransfer.getData("text/plain");
    if (id) addIngredient(id);
  });

  document.getElementById("confirm-build-btn").onclick = () => {
    if (stack.length === 0 || isRedirecting) return;
    isConfirmed = true;
    renderBuilder();
    persistDraft(true);
    const toast = document.getElementById("redirect-toast");
    if (toast) toast.classList.add("show");
    navigateSmoothly("checkout.html", 620);
  };

  document.getElementById("edit-again-btn").onclick = () => {
    isConfirmed = false;
    renderBuilder();
  };
  document.getElementById("undo-btn").onclick = () => {
    isConfirmed = false;
    stack.pop();
    renderBuilder();
  };
  document.getElementById("reset-btn").onclick = () => {
    isConfirmed = false;
    stack = [];
    burgerQuantity = 1;
    renderBuilder();
  };
  document.getElementById("random-btn").onclick = () => {
    const pick = (c) => {
      const arr = INGREDIENTS.filter((i) => i.cat === c);
      return arr[Math.floor(Math.random() * arr.length)].id;
    };
    stack = [pick("Sauces"), pick("Patties"), pick("Cheese"), pick("Veggies")];
    isConfirmed = false;
    renderBuilder();
  };

  document.getElementById("presets-grid").innerHTML = PRESETS.map(
    (p, i) => `<button class="preset-card" data-p="${i}"><strong>${p.name}</strong><span>${p.desc}</span></button>`
  ).join("");
  document.querySelectorAll("[data-p]").forEach((b) => {
    b.onclick = () => {
      const p = PRESETS[+b.dataset.p];
      stack = [...p.layers];
      isConfirmed = false;
      nameInput.value = p.name;
      renderBuilder();
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  });

  function updateCartUI() {
    cart = saveCart(cart);
    const count = cart.reduce((s, x) => s + x.qty, 0);
    const sub = cart.reduce((s, x) => s + x.unitPrice * x.qty, 0);
    const tax = Math.round(sub * 0.05);
    const grand = sub + tax;
    document.getElementById("nav-cart-count").textContent = count;
    document.getElementById("nav-cart-total").textContent = formatINR(grand);
    document.getElementById("cart-subtotal").textContent = formatINR(sub);
    document.getElementById("cart-tax").textContent = formatINR(tax);
    document.getElementById("cart-grand-total").textContent = formatINR(grand);
    document.getElementById("cart-items").innerHTML =
      cart
        .map(
          (x) => `
        <div class="cart-item-card">
          <div class="cart-item-head"><span>${x.qty}x ${x.name}</span><span>${formatINR(x.unitPrice * x.qty)}</span></div>
          <div class="cart-item-stack">${x.stackText}</div>
        </div>
      `
        )
        .join("") || `<p class="cart-empty-msg">Your cart is empty.</p>`;
  }

  document.getElementById("add-to-cart-btn").onclick = () => {
    if (stack.length === 0) return;
    const t = calcTotals();
    const name = nameInput.value.trim() || "Custom Bada Burger";
    const stackText = [BOTTOM_BUN.name, ...stack.map((id) => byId(id).name)].join(", ");
    cart.push({ name, stack: [...stack], unitPrice: t.price, stackText, qty: 1 });
    updateCartUI();
    document.getElementById("cart-backdrop").classList.add("open");
  };

  document.getElementById("open-cart-btn").onclick = () => document.getElementById("cart-backdrop").classList.add("open");
  document.getElementById("close-cart-btn").onclick = () => document.getElementById("cart-backdrop").classList.remove("open");
  document.getElementById("place-order-btn").onclick = () => {
    if (!cart.length) return;
    const primary = cart[cart.length - 1];
    saveBuilderState({
      name: primary.name,
      stack: primary.stack,
      quantity: primary.qty,
      isConfirmed: true,
      promoCode: savedPromoCode,
      source: "cart"
    });
    document.getElementById("cart-backdrop").classList.remove("open");
    navigateSmoothly("checkout.html?mode=cart", 60);
  };
  document.getElementById("close-ticket-btn").onclick = () => {
    cart = [];
    stack = [];
    isConfirmed = false;
    updateCartUI();
    renderBuilder();
    document.getElementById("ticket-backdrop").classList.remove("open");
  };

  renderTabs();
  renderPantry();
  renderBuilder();
  updateCartUI();
})();
