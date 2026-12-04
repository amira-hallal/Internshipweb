function renderLandingInternships(internships) {
  const list = document.getElementById("landing-internships");
  if (!internships.length) {
    list.innerHTML = '<article class="listing-placeholder"><span class="placeholder-mark">I</span><p>New internship opportunities will appear here soon.</p></article>';
    return;
  }

  list.innerHTML = internships.slice(0, 3).map(function (internship, index) {
    const initials = (internship.company_name || "Company").split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase();
    const location = [internship.city, internship.area].filter(Boolean).join(" · ");
    return `<article class="landing-listing">
      <div class="listing-banner listing-banner-${index + 1}"><span class="listing-company-mark">${esc(initials)}</span><span class="listing-type">INTERNSHIP</span></div>
      <div class="listing-content"><p class="listing-company">${esc(internship.company_name)}</p><h3>${esc(internship.title)}</h3><p class="listing-location">${esc(location || "Location to be announced")} · ${esc(internship.work_mode || "Flexible")}</p><div class="listing-tags"><span>${esc(internship.duration_months || "Flexible")} months</span><span>${esc(internship.required_skills || "Skills listed in post")}</span></div><a href="login.html#register" class="listing-link">View opportunity <span aria-hidden="true">↗</span></a></div>
    </article>`;
  }).join("");
}

async function loadLandingInternships() {
  const result = await api("/internships");
  if (!result.ok) {
    renderLandingInternships([]);
    return;
  }
  renderLandingInternships(result.data);
}

loadLandingInternships();