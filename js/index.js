/* ==========================================================================
   Bada Burgers — Landing Page Script (index.html)
   ========================================================================== */

(function () {
  "use strict";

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

  const form = document.getElementById("quick-start-form");
  if (!form) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = form.querySelector(".hero-search-input");
    const name = (input && input.value.trim()) || "Classic Custom Stack";
    window.location.href = `builder.html?name=${encodeURIComponent(name)}`;
  });
})();
