(() => {
  const mount = document.getElementById("app-footer");
  if (!mount) return;

  const signedIn = typeof getSession === "function" && Boolean(getSession()?.user);
  const accountLinks = signedIn
    ? `
      <a href="profile.html">Profile</a>
      <a href="garage.html">Garage</a>
      <a href="alerts.html">Alerts</a>
    `
    : `
      <a href="login.html" id="footer-account-link">Login</a>
      <a href="login.html?tab=signup" id="footer-signup-link">Sign up</a>
    `;

  mount.innerHTML = `
    <footer class="home-footer">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="logo logo--sm footer-logo home-logo" href="home.html" aria-label="PetroVision home">Petro<span class="logo-accent">Vision</span></a>
          <p>Community-powered fuel prices for drivers across the Philippines.</p>
        </div>
        <nav aria-labelledby="footer-explore">
          <h2 class="footer-heading" id="footer-explore">Explore</h2>
          <a href="home.html#home">Home</a>
          <a href="home.html#station-map">Map</a>
          <a href="home.html#about">About</a>
        </nav>
        <nav aria-labelledby="footer-project">
          <h2 class="footer-heading" id="footer-project">Project</h2>
          <a href="about-project.html">About this project</a>
          <a href="about-project.html#meet-the-team">The team</a>
          <a href="home.html#contact">Contact</a>
          <a href="privacy.html">Privacy Policy</a>
          <a href="terms.html">Terms</a>
        </nav>
        <nav aria-labelledby="footer-account">
          <h2 class="footer-heading" id="footer-account">Account</h2>
          ${accountLinks}
        </nav>
      </div>
      <div class="footer-copyright container">
        <p>&copy; 2026 PetroVision. All rights reserved.</p>
        <p>Prices are community-reported and may not match current pump prices.</p>
        <p>Map data © OpenStreetMap contributors</p>
      </div>
    </footer>
  `;
})();
