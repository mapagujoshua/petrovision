(() => {
  const THEME_KEY = "petrovision-theme";
  const PRIMARY_LINKS = [
    { href: "map.html", label: "Map" },
    { href: "trip-estimator.html", label: "Trip Cost" },
    { href: "history.html", label: "History" },
    { href: "rewards.html", label: "Rewards" }
  ];
  const BASE_MORE_LINKS = [
    { href: "garage.html", label: "Garage" },
    { href: "alerts.html", label: "Alerts" },
    { href: "availability.html", label: "Availability" },
    { href: "about-project.html", label: "About this project" },
    { href: "home.html#about", label: "About" },
    { href: "home.html#contact", label: "Contact" }
  ];
  const ADMIN_LINKS = [
    { href: "admin-dashboard.html", label: "Admin audit" },
    { href: "admin-management.html", label: "Admin stations" }
  ];
  const ACCOUNT_LINKS = [{ href: "profile.html", label: "Profile" }];

  function escapeMarkup(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function systemTheme() {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function savedThemePreference() {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") return savedTheme;
    } catch (error) {
      console.warn("Could not read the saved PetroVision theme.", error);
    }
    return "system";
  }

  function updateThemeToggle() {
    const toggle = document.getElementById("pv-theme-toggle");
    const authToggle = document.getElementById("auth-theme-toggle");
    if (!toggle && !authToggle) return;
    const isDark = document.documentElement.dataset.theme === "dark";
    [toggle, authToggle].filter(Boolean).forEach(button => {
      button.setAttribute("aria-pressed", String(isDark));
      button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    });
  }

  function applyThemePreference(preference, persist = true) {
    const nextPreference = ["light", "dark", "system"].includes(preference) ? preference : "system";
    document.documentElement.dataset.theme = nextPreference === "system" ? systemTheme() : nextPreference;
    updateThemeToggle();
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, nextPreference);
      } catch (error) {
        console.warn("Could not save the selected PetroVision theme.", error);
      }
    }
  }

  function setTheme(theme) {
    applyThemePreference(theme, true);
  }

  function initialTheme() {
    const preference = savedThemePreference();
    return preference === "system" ? systemTheme() : preference;
  }

  document.documentElement.dataset.theme = initialTheme();
  window.PetroVisionTheme = {
    getPreference: savedThemePreference,
    setPreference: applyThemePreference
  };

  const systemThemeMedia = window.matchMedia?.("(prefers-color-scheme: dark)");
  systemThemeMedia?.addEventListener?.("change", () => {
    if (savedThemePreference() === "system") applyThemePreference("system", false);
  });

  function activeHref(href) {
    const target = new URL(href, window.location.href);
    return target.pathname.toLowerCase() === window.location.pathname.toLowerCase()
      && (!target.hash || target.hash === window.location.hash);
  }

  function getMoreLinks(isAdmin) {
    return [
      ...BASE_MORE_LINKS.slice(0, 3),
      ...(isAdmin ? ADMIN_LINKS : []),
      ...BASE_MORE_LINKS.slice(3)
    ];
  }

  function isMoreActive(moreLinks) {
    return moreLinks.some(item => activeHref(item.href));
  }

  function renderLink(item, className = "pv-nav-link", role = "") {
    const active = activeHref(item.href);
    const current = active ? ' aria-current="page"' : "";
    const menuRole = role ? ` role="${role}"` : "";
    const activeClass = active ? " is-active" : "";
    return `<a class="${className}${activeClass}" href="${item.href}"${current}${menuRole}>${item.label}</a>`;
  }

  function menuItems(items) {
    return items.map(item => renderLink(item, "pv-menu-item", "menuitem")).join("");
  }

  function renderNavigation(session) {
    if (!session?.user) {
      const onHome = window.location.pathname.toLowerCase().endsWith("/home.html");
      const onMap = window.location.pathname.toLowerCase().endsWith("/map.html");
      const onAbout = window.location.pathname.toLowerCase().endsWith("/about-project.html");
      const onContact = window.location.hash.toLowerCase() === "#contact";
      return `
      <header class="pv-nav-shell">
        <div class="pv-nav-inner">
          <a class="logo logo--md pv-nav-logo" href="home.html" aria-label="PetroVision home">
            Petro<span class="logo-accent">Vision</span>
          </a>
          <nav class="pv-nav-primary pv-guest-primary" aria-label="Main navigation">
            <a class="pv-nav-link${onHome ? " is-active" : ""}" href="home.html"${onHome ? ' aria-current="page"' : ""}>Home</a>
            <a class="pv-nav-link${onMap ? " is-active" : ""}" href="map.html"${onMap ? ' aria-current="page"' : ""}>Map</a>
            <a class="pv-nav-link${onAbout ? " is-active" : ""}" href="about-project.html"${onAbout ? ' aria-current="page"' : ""}>About</a>
            <a class="pv-nav-link${onContact ? " is-active" : ""}" href="home.html#contact"${onContact ? ' aria-current="page"' : ""}>Contact</a>
          </nav>
          <div class="pv-nav-actions pv-guest-actions">
            <button class="pv-icon-button pv-theme-toggle" id="pv-theme-toggle" type="button" aria-label="Switch to dark mode" aria-pressed="false">
              <svg class="pv-icon pv-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
              <svg class="pv-icon pv-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.5A8.5 8.5 0 0 1 8.5 3.8 8.5 8.5 0 1 0 20.2 15.5Z"/></svg>
            </button>
            <a class="pv-guest-login" href="login.html">Log in</a>
            <a class="pv-guest-signup" href="login.html#signup">Sign up</a>
          </div>
          <button class="pv-mobile-toggle" id="pv-mobile-toggle" type="button" aria-label="Open navigation menu" aria-controls="pv-mobile-drawer" aria-expanded="false">
            <svg class="pv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
        </div>
        <div class="pv-nav-drawer" id="pv-mobile-drawer" role="region" aria-label="Mobile navigation" hidden>
          <div class="pv-nav-drawer-inner">
            <nav class="pv-drawer-group pv-guest-drawer-primary" aria-label="Mobile main navigation">
              <a class="pv-drawer-link${onHome ? " is-active" : ""}" href="home.html"${onHome ? ' aria-current="page"' : ""}>Home</a>
              <a class="pv-drawer-link${onMap ? " is-active" : ""}" href="map.html"${onMap ? ' aria-current="page"' : ""}>Map</a>
              <a class="pv-drawer-link${onAbout ? " is-active" : ""}" href="about-project.html"${onAbout ? ' aria-current="page"' : ""}>About</a>
              <a class="pv-drawer-link${onContact ? " is-active" : ""}" href="home.html#contact"${onContact ? ' aria-current="page"' : ""}>Contact</a>
            </nav>
            <div class="pv-drawer-group pv-guest-drawer-actions">
              <button class="pv-drawer-link" id="auth-theme-toggle" type="button" aria-label="Switch to dark mode" aria-pressed="false">Theme</button>
              <a class="pv-guest-login" href="login.html">Log in</a>
              <a class="pv-guest-signup" href="login.html#signup">Sign up</a>
            </div>
          </div>
        </div>
      </header>
    `;
    }

    const username = session?.user?.displayName?.trim()
      || session?.user?.email?.split("@")[0]
      || "Account";
    const moreLinksData = getMoreLinks(session?.user?.role === "admin");
    const currentMore = isMoreActive(moreLinksData);
    const initial = username.charAt(0).toUpperCase() || "U";
    const primaryLinks = PRIMARY_LINKS.map(item => renderLink(item)).join("");
    const moreLinks = menuItems(moreLinksData);
    const accountLinks = menuItems(ACCOUNT_LINKS);
    const mobilePrimaryLinks = PRIMARY_LINKS.map(item => renderLink(item, "pv-drawer-link")).join("");
    const mobileMoreLinks = moreLinksData.map(item => renderLink(item, "pv-drawer-link")).join("");
    const mobileAccountLinks = ACCOUNT_LINKS.map(item => renderLink(item, "pv-drawer-link")).join("");

    return `
      <header class="pv-nav-shell">
        <div class="pv-nav-inner">
          <a class="logo logo--md pv-nav-logo" href="map.html" aria-label="PetroVision home">
            Petro<span class="logo-accent">Vision</span>
          </a>
          <nav class="pv-nav-primary" aria-label="Main navigation">
            ${primaryLinks}
            <div class="pv-nav-dropdown">
              <button class="pv-nav-link pv-nav-dropdown-toggle${currentMore ? " is-active" : ""}" id="pv-more-toggle" type="button" data-menu-trigger="pv-more-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="pv-more-menu">
                More
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
              </button>
              <div class="nav-menu pv-nav-menu" id="pv-more-menu" role="menu" aria-label="More pages" aria-hidden="true">
                ${moreLinks}
              </div>
            </div>
          </nav>
          <div class="pv-nav-actions">
            <button class="pv-icon-button pv-theme-toggle" id="pv-theme-toggle" type="button" aria-label="Switch to dark mode" aria-pressed="false">
              <svg class="pv-icon pv-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
              <svg class="pv-icon pv-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.5A8.5 8.5 0 0 1 8.5 3.8 8.5 8.5 0 1 0 20.2 15.5Z"/></svg>
            </button>
            <a class="pv-icon-button pv-alert-link" href="alerts.html" aria-label="Alerts">
              <svg class="pv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
              <span class="pv-alert-dot" data-alert-dot hidden aria-hidden="true"></span>
            </a>
            <div class="pv-nav-dropdown pv-profile-dropdown">
              <button class="pv-profile-toggle" id="pv-profile-toggle" type="button" data-menu-trigger="pv-profile-menu" aria-label="Open profile menu for ${escapeMarkup(username)}" aria-haspopup="menu" aria-expanded="false" aria-controls="pv-profile-menu">
                <span class="pv-avatar" aria-hidden="true">${initial}</span>
                <span class="pv-profile-name">${escapeMarkup(username)}</span>
                <svg class="pv-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
              </button>
              <div class="nav-menu pv-nav-menu pv-profile-menu" id="pv-profile-menu" role="menu" aria-label="Profile menu" aria-hidden="true">
                ${accountLinks}
                <button class="pv-menu-item pv-logout-item" type="button" role="menuitem" data-logout>Log out</button>
              </div>
            </div>
          </div>
          <button class="pv-mobile-toggle" id="pv-mobile-toggle" type="button" aria-label="Open navigation menu" aria-controls="pv-mobile-drawer" aria-expanded="false">
            <svg class="pv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
        </div>
        <div class="pv-nav-drawer" id="pv-mobile-drawer" role="region" aria-label="Mobile navigation" hidden>
          <div class="pv-nav-drawer-inner">
            <section class="pv-drawer-group" aria-labelledby="pv-drawer-main-title">
              <h2 id="pv-drawer-main-title">Main</h2>
              ${mobilePrimaryLinks}
            </section>
            <section class="pv-drawer-group" aria-labelledby="pv-drawer-account-title">
              <h2 id="pv-drawer-account-title">Account</h2>
              ${mobileAccountLinks}
              ${mobileMoreLinks}
              <button class="pv-drawer-link pv-drawer-logout" type="button" data-logout>Log out</button>
            </section>
          </div>
        </div>
      </header>
    `;
  }

  function initializeNavigation() {
    const mount = document.getElementById("app-nav");
    if (!mount) return;

    const session = typeof getSession === "function" ? getSession() : null;
    mount.innerHTML = renderNavigation(session);

    const menuPairs = [...mount.querySelectorAll("[data-menu-trigger]")].map(trigger => [
      trigger,
      document.getElementById(trigger.dataset.menuTrigger)
    ]).filter(([, menu]) => Boolean(menu));
    const mobileToggle = document.getElementById("pv-mobile-toggle");
    const drawer = document.getElementById("pv-mobile-drawer");

    function closeMenu(trigger, menu, restoreFocus = false) {
      if (!menu.classList.contains("is-open")) return;
      menu.classList.remove("is-open");
      menu.setAttribute("aria-hidden", "true");
      trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus) trigger.focus();
    }

    function closeMenus(restoreFocus = false) {
      let focusTarget = null;
      menuPairs.forEach(([trigger, menu]) => {
        if (menu.classList.contains("is-open")) focusTarget = trigger;
        closeMenu(trigger, menu);
      });
      if (restoreFocus) focusTarget?.focus();
    }

    function openMenu(trigger, menu) {
      closeMenus();
      menu.classList.add("is-open");
      menu.setAttribute("aria-hidden", "false");
      trigger.setAttribute("aria-expanded", "true");
    }

    function toggleMenu(trigger, menu) {
      if (!menu.classList.contains("is-open")) openMenu(trigger, menu);
      else closeMenu(trigger, menu);
    }

    function focusMenuItem(menu, index) {
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      if (items.length) items[(index + items.length) % items.length].focus();
    }

    menuPairs.forEach(([trigger, menu]) => {
      trigger.addEventListener("click", () => toggleMenu(trigger, menu));
      trigger.addEventListener("keydown", event => {
        if (event.key === "Tab" && menu.classList.contains("is-open")) {
          closeMenus();
          return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        openMenu(trigger, menu);
        focusMenuItem(menu, event.key === "ArrowUp" ? -1 : 0);
      });
      menu.addEventListener("keydown", event => {
        const items = [...menu.querySelectorAll('[role="menuitem"]')];
        const currentIndex = items.indexOf(document.activeElement);
        if (event.key === "Escape") {
          event.preventDefault();
          closeMenus(true);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          focusMenuItem(menu, currentIndex + 1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          focusMenuItem(menu, currentIndex - 1);
        } else if (event.key === "Home") {
          event.preventDefault();
          focusMenuItem(menu, 0);
        } else if (event.key === "End") {
          event.preventDefault();
          focusMenuItem(menu, items.length - 1);
        } else if (event.key === "Tab") {
          closeMenus();
        }
      });
      menu.addEventListener("click", event => {
        if (event.target.closest('[role="menuitem"]')) closeMenus();
      });
    });

    function closeDrawer(restoreFocus = false) {
      if (drawer.hidden) return;
      drawer.hidden = true;
      mobileToggle.setAttribute("aria-expanded", "false");
      mobileToggle.setAttribute("aria-label", "Open navigation menu");
      if (restoreFocus) mobileToggle.focus();
    }

    mobileToggle.addEventListener("click", () => {
      const shouldOpen = drawer.hidden;
      closeMenus();
      drawer.hidden = !shouldOpen;
      mobileToggle.setAttribute("aria-expanded", String(shouldOpen));
      mobileToggle.setAttribute("aria-label", shouldOpen ? "Close navigation menu" : "Open navigation menu");
    });
    drawer.addEventListener("click", event => {
      if (event.target.closest("a")) closeDrawer();
    });

    document.addEventListener("pointerdown", event => {
      menuPairs.forEach(([trigger, menu]) => {
        if (!trigger.contains(event.target) && !menu.contains(event.target)) closeMenu(trigger, menu);
      });
      if (!drawer.hidden && !drawer.contains(event.target) && !mobileToggle.contains(event.target)) closeDrawer();
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      if (menuPairs.some(([, menu]) => menu.classList.contains("is-open"))) closeMenus(true);
      else closeDrawer(true);
    });
    let wasDesktop = window.innerWidth > 900;
    window.addEventListener("resize", () => {
      const isDesktop = window.innerWidth > 900;
      if (isDesktop !== wasDesktop) {
        closeMenus();
        closeDrawer();
        wasDesktop = isDesktop;
      }
    });
    window.addEventListener("scroll", () => {
      mount.querySelector(".pv-nav-shell")?.classList.toggle("is-scrolled", window.scrollY > 0);
    }, { passive: true });

    mount.querySelectorAll(".pv-theme-toggle, #auth-theme-toggle").forEach(toggle => {
      toggle.addEventListener("click", () => {
        setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
      });
    });

    mount.querySelectorAll("[data-logout]").forEach(button => {
      button.addEventListener("click", async () => {
        closeMenus();
        closeDrawer();
        if (typeof signOut !== "function") {
          console.error("The PetroVision sign-out helper is unavailable.");
          return;
        }
        try {
          await signOut();
        } catch (error) {
          console.error("The API logout request failed.", error);
        } finally {
          window.location.href = "login.html";
        }
      });
    });

    const alertDots = mount.querySelectorAll("[data-alert-dot]");
    function setAlertsExist(exists) {
      alertDots.forEach(dot => { dot.hidden = !exists; });
    }

    const alertList = document.getElementById("alert-list");
    if (alertList && "MutationObserver" in window) {
      const observer = new MutationObserver(() => {
        setAlertsExist(Boolean(alertList.querySelector(".card")));
      });
      observer.observe(alertList, { childList: true, subtree: true });
    }
    if (typeof getAlerts === "function") {
      getAlerts().then(alerts => {
        if (!Array.isArray(alerts)) {
          console.error("The alerts endpoint returned an unexpected response.");
          return;
        }
        setAlertsExist(alerts.length > 0);
      }).catch(error => {
        console.warn("Could not load alert status for the navigation.", error);
      });
    }

    updateThemeToggle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeNavigation, { once: true });
  } else {
    initializeNavigation();
  }
})();
