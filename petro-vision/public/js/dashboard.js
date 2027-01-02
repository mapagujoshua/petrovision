/* ============================================================
   PetroVision — js/dashboard.js
   ------------------------------------------------------------
   Fills in the welcome message, the three quick-stat tiles, and
   the feature grid on dashboard.html.
   ============================================================ */

requireAuth();

// Each feature card: title, one-line description, and the
// page it links to. Kept as one array so it's easy to add a
// feature later without touching the HTML.
const FEATURES = [
  { title: "Crowdsourced Map", desc: "Station locations and approved community prices.", href: "map.html" },
  { title: "Trip Cost Estimator", desc: "Estimate fuel cost for your next trip.", href: "trip-estimator.html" },
  { title: "Refuel & Trip History", desc: "Your past trips and refueling log.", href: "history.html" },
  { title: "Rewards", desc: "Earn points for accurate contributions.", href: "rewards.html" },
  { title: "Vehicle Garage", desc: "Manage your registered vehicles.", href: "garage.html" },
  { title: "Price Alerts", desc: "Get notified when prices hit your target.", href: "alerts.html" },
  { title: "Availability Tracker", desc: "Check which stations have stock.", href: "availability.html" },
];

document.getElementById("feature-grid").innerHTML = FEATURES.map(f => `
  <a class="feature-card" href="${f.href}">
    <h3>${f.title}</h3>
    <p>${f.desc}</p>
    <span class="feature-card-action">Open →</span>
  </a>
`).join("");

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

(async function loadDashboard() {
  try {
    const [user, account, vehicles] = await Promise.all([getCurrentUser(), getRewardAccount(), getVehicles()]);
    const badge = getBadge(account.points);
    const badgeIndex = BADGES.indexOf(badge);
    document.getElementById("welcome-heading").textContent = `Welcome back, ${user.displayName.split(" ")[0]}.`;
    document.getElementById("stat-points").textContent = account.points;
    document.getElementById("stat-badge").innerHTML = `<span class="tier-badge" data-tier="${badgeIndex}">${escapeHtml(badge.name)}</span>`;
    document.getElementById("stat-misc").textContent =
      `${plural(vehicles.length, "vehicle")} · ${plural(Number(account.contributions) || 0, "contribution")}`;

    const nextBadge = Array.isArray(BADGES) ? BADGES[badgeIndex + 1] : null;
    const progressCard = document.getElementById("badge-progress-card");
    if (nextBadge) {
      const currentMinimum = badge.min;
      const range = nextBadge.min - currentMinimum;
      const progress = range > 0 ? Math.min(100, Math.max(0, (account.points - currentMinimum) / range * 100)) : 0;
      const pointsNeeded = Math.max(0, nextBadge.min - account.points);
      document.getElementById("next-badge-name").textContent = nextBadge.name;
      document.getElementById("badge-progress").value = progress;
      document.getElementById("badge-progress-value").textContent = `${Math.floor(progress)}%`;
      document.getElementById("badge-progress-label").textContent =
        `${plural(pointsNeeded, "point")} to ${nextBadge.name}`;
      progressCard.hidden = false;
    } else {
      progressCard.hidden = true;
    }
  } catch (error) {
    document.getElementById("banner").innerHTML = `<div class="banner banner-danger">${escapeHtml(error.message)}</div>`;
  }
})();
