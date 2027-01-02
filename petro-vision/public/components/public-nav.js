(() => {
  const THEME_KEY = "petrovision-theme";

  function systemTheme() {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function savedTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (error) {
      console.warn("Could not read the saved PetroVision theme.", error);
    }
    return systemTheme();
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
  }

  applyTheme(savedTheme());

  function renderPublicNavigation() {
    const mount = document.getElementById("public-nav");
    if (!mount) return;
    const isHomePage = window.location.pathname.toLowerCase().endsWith("/home.html")
      || window.location.pathname.toLowerCase().endsWith("/");
    const isHome = isHomePage && window.location.hash !== "#about" && window.location.hash !== "#contact";
    const isAbout = window.location.pathname.toLowerCase().endsWith("/about-project.html")
      || window.location.hash.toLowerCase() === "#about";
    const isContact = window.location.hash.toLowerCase() === "#contact";

    mount.innerHTML = `
      <header class="home-navbar">
        <div class="home-navbar-inner container">
          <a class="logo logo--md home-logo" href="home.html" aria-label="PetroVision home">Petro<span class="logo-accent">Vision</span></a>
          <button class="nav-toggle-button" id="nav-toggle" type="button" aria-label="Open navigation menu" aria-controls="primary-nav" aria-expanded="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <nav class="nav-links" id="primary-nav" aria-label="Main navigation">
            <ul>
              <li><a class="${isHome ? "active" : ""}" href="home.html" data-section-link="home"${isHome ? ' aria-current="page"' : ""}>Home</a></li>
              <li><a class="${isAbout ? "active" : ""}" href="home.html#about" data-section-link="about"${isAbout ? ' aria-current="page"' : ""}>About</a></li>
              <li><a class="${isContact ? "active" : ""}" href="home.html#contact" data-section-link="contact"${isContact ? ' aria-current="page"' : ""}>Contact</a></li>
              <li>
                <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Switch to dark mode" aria-pressed="false">
                  <svg class="theme-icon icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
                  <svg class="theme-icon icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.5A8.5 8.5 0 0 1 8.5 3.8 8.5 8.5 0 1 0 20.2 15.5Z"/></svg>
                </button>
              </li>
              <li class="account-slot" id="account-slot" aria-live="polite"><span class="account-loading" aria-hidden="true"></span></li>
            </ul>
          </nav>
        </div>
      </header>
    `;

    const navbar = mount.querySelector(".home-navbar");
    const toggle = mount.querySelector("#nav-toggle");
    const themeToggle = mount.querySelector("#theme-toggle");

    function closeMobileNavigation() {
      navbar.classList.remove("is-menu-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation menu");
    }

    function updateThemeToggle() {
      const isDark = document.documentElement.dataset.theme === "dark";
      themeToggle.setAttribute("aria-pressed", String(isDark));
      themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    }

    themeToggle.addEventListener("click", () => {
      const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(nextTheme);
      try {
        localStorage.setItem(THEME_KEY, nextTheme);
      } catch (error) {
        console.warn("Could not save the selected theme.", error);
      }
      updateThemeToggle();
    });

    function escapeMarkup(value) {
        return String(value).replace(/[&<>"']/g, character => ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;"
        })[character]);
      }

    function profileMarkup(user) {
      if (window.PetroVisionProfile?.render) {
        return window.PetroVisionProfile.render(user, {
          triggerId: "public-profile-toggle",
          menuId: "public-profile-menu",
          profileClass: "public-profile-dropdown",
          buttonClass: "public-profile-toggle",
          menuClass: "public-profile-menu",
          accountLinks: '<a class="pv-menu-item" href="profile.html" role="menuitem">Profile</a><a class="pv-menu-item" href="garage.html" role="menuitem">Garage</a><a class="pv-menu-item" href="alerts.html" role="menuitem">Alerts</a>',
          logoutAttr: "data-public-logout"
        });
      }
      return "";
    }

    function bindProfileMenu() {
      const trigger = document.getElementById("public-profile-toggle");
      const menu = document.getElementById("public-profile-menu");
      if (!trigger || !menu) return;
      window.PetroVisionProfile?.bind(trigger, menu, async () => {
        if (typeof signOut === "function") {
          try {
            await signOut();
          } catch (error) {
            console.error("The API logout request failed.", error);
            clearSession();
          }
        } else {
          clearSession();
        }
        renderAccount(null);
        document.dispatchEvent(new CustomEvent("petrovision-auth-state", { detail: { user: null } }));
      });
    }

    function renderAccount(user) {
      const slot = document.getElementById("account-slot");
      if (!slot) return;
      if (!user) {
        slot.innerHTML = '<a class="profile-link" href="login.html" id="account-link">Login</a>';
      } else {
        slot.innerHTML = profileMarkup(user);
        bindProfileMenu();
      }
    }

    async function checkAuthState() {
      let timeoutId;
      const timeout = new Promise(resolve => {
        timeoutId = window.setTimeout(() => resolve({ timedOut: true }), 5000);
      });
      let user = null;
      try {
        const result = await Promise.race([
          typeof validateSession === "function" ? validateSession() : Promise.resolve(null),
          timeout
        ]);
        if (!result?.timedOut) user = result;
      } catch (error) {
        console.error("Could not validate the PetroVision session.", error);
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (!user && typeof clearSession === "function") clearSession();
      renderAccount(user);
      document.dispatchEvent(new CustomEvent("petrovision-auth-state", { detail: { user } }));
    }

    window.addEventListener("pageshow", checkAuthState);
    checkAuthState();
    updateThemeToggle();

    toggle.addEventListener("click", () => {
      const isOpen = navbar.classList.toggle("is-menu-open");
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    });

    mount.querySelectorAll("#primary-nav a").forEach(link => {
      link.addEventListener("click", closeMobileNavigation);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeMobileNavigation();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) closeMobileNavigation();
    });
    window.addEventListener("scroll", () => {
      navbar.classList.toggle("is-scrolled", window.scrollY > 40);
    }, { passive: true });

    updateThemeToggle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderPublicNavigation, { once: true });
  } else {
    renderPublicNavigation();
  }
})();
