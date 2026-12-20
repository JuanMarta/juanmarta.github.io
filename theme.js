(() => {
  const storageKey = "portfolio-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  let preference;
  let toggle;

  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (savedTheme === "light" || savedTheme === "dark") {
      preference = savedTheme;
    }
  } catch {
    // The theme still works when browser storage is unavailable.
  }

  function applyTheme() {
    const theme = preference ?? (systemTheme.matches ? "dark" : "light");
    root.dataset.theme = theme;
    themeColor.content = theme === "dark" ? "#191c19" : "#faf9f6";

    if (toggle) {
      const nextTheme = theme === "dark" ? "light" : "dark";
      toggle.querySelector(".theme-icon").textContent =
        nextTheme === "dark" ? "☾" : "☀";
      toggle.querySelector(".theme-label").textContent =
        nextTheme === "dark" ? "Dark mode" : "Light mode";
      toggle.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    }
  }

  applyTheme();
  systemTheme.addEventListener("change", applyTheme);

  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.querySelector(".theme-toggle");
    applyTheme();
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      preference = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(storageKey, preference);
      } catch {
        // Keep the selected theme for the current page.
      }
      applyTheme();
    });
  });
})();
