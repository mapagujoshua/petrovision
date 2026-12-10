const PROJECT_TEAM = [
  {
    name: "Joshua Eldrick Mapagu",
    initials: "JM",
    photo: "",
    role: "Project Leader & Backend",
    did: "Led the team by defining the project scope, assigning tasks, and tracking deadlines. Designed the system architecture for the web app, mobile app, and API. Built core features including price reports, trip cost calculation, and user data handling. Coordinated integration, deployment, and the final project presentation.",
    links: { github: "https://github.com/mapagujoshua", portfolio: "https://joshuaeldrick-portfolio.vercel.app", linkedin: "https://www.linkedin.com/in/joshua-eldrick-mapagu-930507400/", email: "joshuaeldrick@gmail.com" }
  },
  {
    name: "John Maverick Josue",
    initials: "JJ",
    photo: "",
    role: "Backend Developer",
    did: "Built REST API endpoints for stations, fuel prices, users, and rewards. Structured the database collections and security rules for project data. Implemented authentication and price freshness logic. Connected notification and alert features to the backend.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Greta Loreine Fuentes",
    initials: "GF",
    photo: "",
    role: "Frontend Developer",
    did: "Designed and built interfaces for the map, station cards, filters, and trip cost screen. Implemented responsive layouts and light and dark themes. Built the vehicle garage, history, and rewards screens. Connected the interface to the API and handled loading and error states.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Richmond Halili",
    initials: "RH",
    photo: "",
    role: "Documentation",
    did: "Wrote and organized the project paper, including the background and objectives. Prepared system diagrams, feature descriptions, and technical documentation. Maintained meeting records and revisions throughout development. Helped prepare the final presentation materials.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  },
  {
    name: "Luis Gabriel Villanueva",
    initials: "LV",
    photo: "",
    role: "QA & Testing",
    did: "Created test cases and checked the main features across the web and mobile experience. Logged interface and data bugs for the team to fix. Tested layouts across screen sizes and both themes. Verified bug fixes before each project release.",
    links: { github: "", portfolio: "", linkedin: "", email: "" }
  }
];

const CONTACT_METHODS = [
  {
    key: "github",
    label: "GitHub",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 19c-4.3 1.4-4.3-2.2-6-2.5m12 5v-3.1a2.7 2.7 0 0 0-.8-2.1c2.7-.3 5.5-1.3 5.5-6A4.7 4.7 0 0 0 18.5 7a4.3 4.3 0 0 0-.1-3.2S17.4 3.5 15 5a12 12 0 0 0-6 0C6.6 3.5 5.6 3.8 5.6 3.8A4.3 4.3 0 0 0 5.5 7a4.7 4.7 0 0 0-1.2 3.3c0 4.7 2.8 5.7 5.5 6A2.7 2.7 0 0 0 9 18.4v3.1"/></svg>'
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9v9m0-12v.01M10 18v-5a3 3 0 0 1 6 0v5m-6-8v8"/></svg>'
  },
  {
    key: "email",
    label: "Email",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>'
  },
  { key: "portfolio", label: "Portfolio" }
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
  const photo = member.photo
    ? `<img class="team-photo" src="${escapeHtml(member.photo)}" alt="Portrait of ${escapeHtml(member.name)}" loading="lazy">`
    : `<span class="team-photo team-photo-placeholder" role="img" aria-label="Placeholder portrait for ${escapeHtml(member.name)}">${escapeHtml(member.initials)}</span>`;
  return `
    <article class="card project-team-card${isLeader ? " is-project-leader" : ""}">
      <div class="team-card-photo">
        ${photo}
        ${isLeader ? '<span class="team-leader-badge">Project Leader</span>' : ""}
      </div>
      <div class="card-body team-card-body">
        <header class="team-card-heading">
          <h3>${escapeHtml(member.name)}</h3>
          <p class="team-card-role">${escapeHtml(member.role)}</p>
        </header>
        <section class="team-contributions" aria-label="Contributions by ${escapeHtml(member.name)}">
          <h4>What I did</h4>
          <p>${escapeHtml(member.did)}</p>
        </section>
        <div class="team-contact-links">${renderContactLinks(member)}</div>
      </div>
    </article>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  const teamContainer = document.getElementById("project-team");
  if (!teamContainer) return;
  teamContainer.innerHTML = PROJECT_TEAM.map(renderTeamCard).join("");
});
