const PROJECT_TEAM = [
  {
    name: "Joshua Eldrick Mapagu",
    role: "Project Leader & Backend",
    isLeader: true,
    photo: "",
    contributions: [
      "Led the team: set the project scope, divided tasks, and tracked progress and deadlines",
      "Designed the overall system architecture and how the web app, mobile app, and API connect",
      "Built core backend features such as price reporting, the trip cost calculation, and user data handling",
      "Coordinated integration between the frontend and the API and handled the final deployment",
      "Presented and represented the project to our instructor"
    ],
    contacts: { email: "", linkedin: "", github: "", portfolio: "" }
  },
  {
    name: "John Maverick Josue",
    role: "Backend Developer",
    photo: "",
    contributions: [
      "Built REST API endpoints for stations, fuel prices, users, and rewards",
      "Set up and structured the database, including Firestore collections and security rules",
      "Implemented authentication and the price freshness logic",
      "Connected notification and alert features to the backend"
    ],
    contacts: { email: "", linkedin: "", github: "", portfolio: "" }
  },
  {
    name: "Greta Loreine Fuentes",
    role: "Frontend Developer",
    photo: "",
    contributions: [
      "Designed and built the user interface, including the map view, station cards, filters, and the trip cost screen",
      "Implemented the light and dark themes and made the layouts responsive",
      "Connected the interface to the API and handled loading, empty, and error states",
      "Built the vehicle garage, history, and rewards screens"
    ],
    contacts: { email: "", linkedin: "", github: "", portfolio: "" }
  },
  {
    name: "Richmond Halili",
    role: "Documentation",
    photo: "",
    contributions: [
      "Wrote and organized the project paper, including the background, objectives, scope, and system design sections",
      "Prepared diagrams, feature descriptions, and the technical write-up",
      "Kept the team's records, meeting notes, and revisions up to date",
      "Helped prepare the presentation materials"
    ],
    contacts: { email: "", linkedin: "", github: "", portfolio: "" }
  },
  {
    name: "Luis Gabriel Villanueva",
    role: "QA & Testing",
    photo: "",
    contributions: [
      "Created test cases and tested every main feature across the web and mobile app",
      "Found, logged, and retested bugs, including UI and data issues",
      "Checked the app on different screen sizes and in both themes",
      "Verified that fixes worked before each release"
    ],
    contacts: { email: "", linkedin: "", github: "", portfolio: "" }
  }
];

const CONTACT_METHODS = [
  {
    key: "email",
    label: "Email",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>'
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 10v7m0-10v.01M12 17v-4a3 3 0 0 1 6 0v4m-6-4v4"/></svg>'
  },
  {
    key: "github",
    label: "GitHub",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 19c-4.3 1.4-4.3-2.2-6-2.5m12 5v-3.1a2.7 2.7 0 0 0-.8-2.1c2.7-.3 5.5-1.3 5.5-6A4.7 4.7 0 0 0 18.5 7a4.3 4.3 0 0 0-.1-3.2S17.4 3.5 15 5a12 12 0 0 0-6 0C6.6 3.5 5.6 3.8 5.6 3.8A4.3 4.3 0 0 0 5.5 7a4.7 4.7 0 0 0-1.2 3.3c0 4.7 2.8 5.7 5.5 6A2.7 2.7 0 0 0 9 18.4v3.1"/></svg>'
  },
  {
    key: "portfolio",
    label: "Portfolio",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5V3h8v2M3 10h18m-12 0v2h6v-2"/></svg>'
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

function teamInitials(name) {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] || ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toLocaleUpperCase();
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
    const href = contactHref(method.key, member.contacts[method.key] || "");
    if (!href) return "";
    const external = method.key === "email" ? "" : ' target="_blank" rel="noopener noreferrer"';
    return `<a class="team-contact-link" href="${escapeHtml(href)}" aria-label="${method.label} ${escapeHtml(member.name)}"${external}>${method.icon}</a>`;
  }).join("");
  return links ? `<nav class="team-contact-links" aria-label="Contact ${escapeHtml(member.name)}">${links}</nav>` : "";
}

function renderTeamCard(member) {
  const avatar = member.photo
    ? `<img class="team-photo" src="${escapeHtml(member.photo)}" alt="${escapeHtml(member.name)}">`
    : `<span class="team-avatar" aria-hidden="true">${escapeHtml(teamInitials(member.name))}</span>`;
  const contributions = member.contributions.length
    ? member.contributions.map(item => `<li>${escapeHtml(item)}</li>`).join("")
    : "<li>Contribution details coming soon.</li>";

  return `
    <article class="card project-team-card${member.isLeader ? " is-project-leader" : ""}">
      <header class="team-card-heading">
        ${avatar}
        <div>
          <h3>${escapeHtml(member.name)}</h3>
          <p class="team-card-role">${escapeHtml(member.role)}</p>
        </div>
        ${member.isLeader ? '<span class="team-leader-badge">Project Leader</span>' : ""}
      </header>
      <section class="team-contributions" aria-label="Contributions by ${escapeHtml(member.name)}">
        <h4>What I did</h4>
        <ul>${contributions}</ul>
      </section>
      ${renderContactLinks(member)}
    </article>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  const teamContainer = document.getElementById("project-team");
  if (!teamContainer) return;
  teamContainer.innerHTML = PROJECT_TEAM.map(renderTeamCard).join("");
});
