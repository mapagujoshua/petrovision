const PROJECT_TEAM = [
  {
    name: "Joshua Eldrick Mapagu",
    initials: "JM",
    role: "Project Leader & Backend",
    did: "Led the team by setting the project scope, dividing tasks, and tracking progress and deadlines. Designed the overall system architecture and how the web app, mobile app, and API connect. Built core backend features such as price reporting, trip cost calculation, and user data handling, coordinated the integration between the frontend and the API, handled the final deployment, and presented the project to our instructor.",
    links: { github: "https://github.com/mapagujoshua", portfolio: "joshuaeldrick-portfolio.vercel.app", linkedin: "https://www.linkedin.com/in/joshua-eldrick-mapagu-930507400/", email: "joshuaeldrick@gmail.com" }
  },
  {
    name: "John Maverick Josue",
    initials: "JJ",
    role: "Backend Developer",
    did: "Built the REST API endpoints for stations, fuel prices, users, and rewards. Set up and structured the database, including the Firestore collections and security rules, and implemented authentication and the price freshness logic. Also connected the notification and alert features to the backend.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Greta Loreine Fuentes",
    initials: "GF",
    role: "Frontend Developer",
    did: "Designed and built the user interface, including the map view, station cards, filters, and the trip cost screen. Implemented the light and dark themes, made the layouts responsive, and built the vehicle garage, history, and rewards screens. Connected the interface to the API and handled loading, empty, and error states.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Richmond Halili",
    initials: "RH",
    role: "Documentation",
    did: "Wrote and organized the project paper, including the background, objectives, scope, and system design sections. Prepared the diagrams, feature descriptions, and technical write-up, kept the team's records, meeting notes, and revisions up to date, and helped prepare the presentation materials.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Luis Gabriel Villanueva",
    initials: "LV",
    role: "QA & Testing",
    did: "Created test cases and tested every main feature across the web and mobile app. Found, logged, and retested bugs, including UI and data issues, checked the app on different screen sizes and in both themes, and verified that fixes worked before each release.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  }
];

const CONTACT_METHODS = [
  {
    key: "github",
    label: "GitHub",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 19c-4.3 1.4-4.3-2.2-6-2.5m12 5v-3.1a2.7 2.7 0 0 0-.8-2.1c2.7-.3 5.5-1.3 5.5-6A4.7 4.7 0 0 0 18.5 7a4.3 4.3 0 0 0-.1-3.2S17.4 3.5 15 5a12 12 0 0 0-6 0C6.6 3.5 5.6 3.8 5.6 3.8A4.3 4.3 0 0 0 5.5 7a4.7 4.7 0 0 0-1.2 3.3c0 4.7 2.8 5.7 5.5 6A2.7 2.7 0 0 0 9 18.4v3.1"/></svg>'
  },
  { key: "portfolio", label: "Portfolio" },
  {
    key: "linkedin",
    label: "LinkedIn",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9v9m0-12v.01M10 18v-5a3 3 0 0 1 6 0v5m-6-8v8"/></svg>'
  },
  {
    key: "email",
    label: "Email",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>'
  }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function contactHref(key, value) {
  const contact = value.trim();
  if (!contact) return "";
  if (key === "email") {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? `mailto:${contact}` : "";
  }
  try {
    const url = new URL(contact);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function renderContactLinks(member) {
  const links = CONTACT_METHODS.map(method => {
    const href = contactHref(method.key, member.links[method.key] || "");
    if (!href) return "";
    const external = method.key === "email" ? "" : ' target="_blank" rel="noopener noreferrer"';
    const label = method.key === "email"
      ? `Email ${member.name}`
      : `${method.label} profile for ${member.name}`;
    const content = method.icon
      ? `${method.icon}<span>${method.label}</span>`
      : method.label;
    return `<a class="team-contact-link" href="${escapeHtml(href)}" aria-label="${escapeHtml(label)}"${external}>${content}</a>`;
  }).join("");
  return links;
}

function renderTeamCard(member, index) {
  const isLeader = index === 0;
  return `
    <article class="card project-team-card${isLeader ? " is-project-leader" : ""}">
      <header class="team-card-heading">
        <span class="team-avatar" aria-hidden="true">${escapeHtml(member.initials)}</span>
        <div>
          <h3>${escapeHtml(member.name)}</h3>
          <p class="team-card-role">${escapeHtml(member.role)}</p>
        </div>
        ${isLeader ? '<span class="team-leader-badge">Project Leader</span>' : ""}
      </header>
      <section class="team-contributions" aria-label="Contributions by ${escapeHtml(member.name)}">
        <h4>What I did</h4>
        <p>${escapeHtml(member.did)}</p>
      </section>
      <div class="team-contact-links">${renderContactLinks(member)}</div>
    </article>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  const teamContainer = document.getElementById("project-team");
  if (!teamContainer) return;
  teamContainer.innerHTML = PROJECT_TEAM.map(renderTeamCard).join("");
});
