(() => {
  function escapeMarkup(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function render(user, options = {}) {
    const username = user.displayName?.trim() || user.email?.split("@")[0] || "Account";
    const initial = username.charAt(0).toUpperCase() || "U";
    const triggerId = options.triggerId || "pv-profile-toggle";
    const menuId = options.menuId || "pv-profile-menu";
    const profileClass = options.profileClass || "";
    const buttonClass = options.buttonClass || "";
    const menuClass = options.menuClass || "";
    const accountLinks = options.accountLinks || "";
    const logoutAttr = options.logoutAttr || "data-logout";
    const logoutLabel = options.logoutLabel || "Log out";
    return `
      <div class="pv-nav-dropdown pv-profile-dropdown ${profileClass}">
        <button class="pv-profile-toggle ${buttonClass}" id="${triggerId}" type="button" data-menu-trigger="${menuId}" aria-label="Open profile menu for ${escapeMarkup(username)}" aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}">
          <span class="pv-avatar" aria-hidden="true">${escapeMarkup(initial)}</span>
          <span class="pv-profile-name">${escapeMarkup(username)}</span>
          <svg class="pv-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
        </button>
        <div class="nav-menu pv-nav-menu pv-profile-menu ${menuClass}" id="${menuId}" role="menu" aria-label="Profile menu" aria-hidden="true">
          ${accountLinks}
          <button class="pv-menu-item pv-logout-item" type="button" role="menuitem" ${logoutAttr}>${escapeMarkup(logoutLabel)}</button>
        </div>
      </div>
    `;
  }

  function bind(trigger, menu, logoutCallback) {
    if (!trigger || !menu) return;
    const close = (restoreFocus = false) => {
      menu.classList.remove("is-open");
      menu.setAttribute("aria-hidden", "true");
      trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus) trigger.focus();
    };
    const open = () => {
      menu.classList.add("is-open");
      menu.setAttribute("aria-hidden", "false");
      trigger.setAttribute("aria-expanded", "true");
    };
    trigger.addEventListener("click", () => {
      if (menu.classList.contains("is-open")) close();
      else open();
    });
    trigger.addEventListener("keydown", event => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open();
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      if (items.length) items[event.key === "ArrowUp" ? items.length - 1 : 0].focus();
    });
    menu.addEventListener("keydown", event => {
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const currentIndex = items.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        items[(currentIndex + 1) % items.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        items[(currentIndex - 1 + items.length) % items.length]?.focus();
      }
    });
    document.addEventListener("pointerdown", event => {
      if (!trigger.contains(event.target) && !menu.contains(event.target)) close();
    });
    const logout = menu.querySelector("[data-public-logout], [data-logout]");
    logout?.addEventListener("click", () => logoutCallback?.());
  }

  window.PetroVisionProfile = { render, bind };
})();
