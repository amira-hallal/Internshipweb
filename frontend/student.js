let hasCV = false;
let studentPhotoKey = "internest-student-photo-current";
let applicationCount = 0;
let toastTimer;

function showMessage(text) {
  const el = document.getElementById("app-message");
  if (!el) return;

  el.textContent = text;
  el.classList.toggle("show", Boolean(text));

  clearTimeout(toastTimer);

  toastTimer = setTimeout(function () {
    el.classList.remove("show");
  }, 4500);
}

function showCompanyDescription(companyName, description, button) {
  const oldPopup = document.getElementById("company-description-popup");

  if (oldPopup) oldPopup.remove();

  const popup = document.createElement("div");
  popup.id = "company-description-popup";

  popup.style.cssText = `
    position: fixed;
    width: min(340px, calc(100vw - 32px));
    background: white;
    padding: 20px;
    border-radius: 14px;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.16);
    border: 1px solid #e8e8ee;
    z-index: 9999;
    box-sizing: border-box;
  `;

  const heading = document.createElement("h3");
  heading.textContent = companyName || "Company";

  heading.style.cssText = `
    margin: 0 30px 10px 0;
    font-size: 17px;
    color: #29283a;
  `;

  const paragraph = document.createElement("p");
  paragraph.textContent = description.trim()
    ? description
    : "This company has not added a description yet.";

  paragraph.style.cssText = `
    margin: 0;
    line-height: 1.6;
    font-size: 14px;
    color: #666;
  `;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Close description");

  closeButton.style.cssText = `
    position: absolute;
    top: 9px;
    right: 12px;
    border: none;
    background: transparent;
    font-size: 24px;
    color: #888;
    cursor: pointer;
  `;

  popup.appendChild(closeButton);
  popup.appendChild(heading);
  popup.appendChild(paragraph);

  document.body.appendChild(popup);

  const rect = button.getBoundingClientRect();
  const popupWidth = popup.offsetWidth;
  const popupHeight = popup.offsetHeight;

  let left = rect.right + 12;

  if (left + popupWidth > window.innerWidth - 12) {
    left = rect.left - popupWidth - 12;
  }

  left = Math.max(
    12,
    Math.min(left, window.innerWidth - popupWidth - 12)
  );

  let top = rect.top;

  if (top + popupHeight > window.innerHeight - 12) {
    top = window.innerHeight - popupHeight - 12;
  }

  top = Math.max(12, top);

  popup.style.left = left + "px";
  popup.style.top = top + "px";

  function closePopup() {
    popup.remove();

    document.removeEventListener("pointerdown", handleOutsideClick);
    document.removeEventListener("keydown", handleEscape);
    window.removeEventListener("resize", closePopup);
    window.removeEventListener("scroll", closePopup, true);
  }

  function handleOutsideClick(event) {
    if (!popup.contains(event.target) && event.target !== button) {
      closePopup();
    }
  }

  function handleEscape(event) {
    if (event.key === "Escape") closePopup();
  }

  closeButton.addEventListener("click", closePopup);
  document.addEventListener("pointerdown", handleOutsideClick);
  document.addEventListener("keydown", handleEscape);
  window.addEventListener("resize", closePopup);
  window.addEventListener("scroll", closePopup, true);

  closeButton.focus();
}


document.addEventListener("click", function (event) {
  const button = event.target.closest("[data-company-summary]");

  if (!button) return;

  event.preventDefault();

  let companyName = "Company";
  let description = "";

  try {
    companyName = decodeURIComponent(
      button.dataset.companyName || "Company"
    );

    description = decodeURIComponent(
      button.dataset.companyDescription || ""
    );
  } catch (error) {
    companyName = button.dataset.companyName || "Company";
    description = "";
  }

  showCompanyDescription(companyName, description, button);
});
async function loadStudentSummary() {
  if (!getToken()) {
    location.href = "login.html";
    return;
  }

  const result = await api("/me");

  if (!result.ok) {
    showMessage(result.data.error || "Could not load your profile.");
    return;
  }

  if (result.data.role !== "student") {
    location.href =
      result.data.role === "company" ? "company.html" : "login.html";
    return;
  }

  const profile = result.data.profile;

  if (!profile) {
    document.getElementById("student-stat-profile").textContent =
      "Add details";

    renderProfileProgress(null);
    showMessage("Add your profile to get started.");
    return;
  }

  const name = profile.fullName || "Student";
  const firstName = name.split(/\s+/)[0] || "Student";

  const initials = name
    .split(/\s+/)
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  document.getElementById("feed-student-name").textContent = name;

  document.getElementById("student-welcome-title").textContent =
    "Hi, " + firstName + ".";

  document.getElementById("feed-student-major").textContent =
    profile.major || "Student";

  document.getElementById("feed-student-location").textContent =
    [profile.city, profile.area].filter(Boolean).join(" · ");

  document.getElementById("student-photo-initials").textContent =
    initials || "S";

  document.getElementById("hero-initials").textContent =
    initials || "S";

  const profileReady = Boolean(
    profile.fullName && profile.major && profile.city && profile.area
  );

  document.getElementById("student-stat-profile").textContent =
    profileReady ? "Complete" : "Finish profile";

  studentPhotoKey = "internest-student-photo-" + result.data.user_id;

  const savedPhoto = localStorage.getItem(studentPhotoKey);

  if (savedPhoto) showStudentPhoto(savedPhoto);

  hasCV = Boolean(profile.has_cv);

  document.getElementById("cv-indicator").textContent =
    hasCV ? "Uploaded" : "Add CV";

  document.getElementById("student-stat-cv").textContent =
    hasCV ? "Uploaded" : "Missing";

  renderProfileProgress(profile);

  await loadMatches();
}

function showStudentPhoto(photoData) {
  const preview = document.getElementById("student-photo-preview");

  preview.src = photoData;
  preview.hidden = false;

  document.getElementById("student-photo-initials").hidden = true;
}

function renderProfileProgress(profile) {
  const details = document.getElementById("profile-progress-details");
  const number = document.getElementById("profile-progress-number");
  const fill = document.getElementById("profile-progress-fill");
  const track = document.getElementById("profile-progress-track");

  if (!details || !number || !fill || !track) return;

  const checks = [
    { label: "Full name", complete: Boolean(profile && profile.fullName) },
    { label: "Major", complete: Boolean(profile && profile.major) },
    { label: "City", complete: Boolean(profile && profile.city) },
    { label: "Area", complete: Boolean(profile && profile.area) },
    { label: "CV uploaded", complete: hasCV }
  ];

  const completed = checks.filter(item => item.complete).length;
  const percentage = Math.round((completed / checks.length) * 100);

  number.textContent = percentage + "%";
  fill.style.width = percentage + "%";
  track.setAttribute("aria-valuenow", percentage);

  details.innerHTML = checks.map(function (item) {
    return `
      <div class="progress-detail">
        <span class="check ${item.complete ? "" : "unchecked"}">
          ${item.complete ? "✓" : "–"}
        </span>
        <span>${item.label}</span>
      </div>
    `;
  }).join("");
}

function renderApplicationActivity() {
  const list = document.getElementById("activity-list");
  if (!list) return;

  const applications = matchesData.filter(
    match => match.status !== "recommended"
  );

  const latest = applications.slice(0, 3);

  if (!latest.length) {
    list.innerHTML = `
      <p class="panel-empty">
        You haven't applied to an internship yet.
        Your application activity will appear here.
      </p>
    `;
    return;
  }

  list.innerHTML = latest.map(function (application) {
    return `
      <div class="activity-item">
        <div class="activity-info">
          <strong>${esc(application.title || "Untitled internship")}</strong>
          <span>${esc(application.company_name || "Company")}</span>
        </div>
        <span class="badge ${badgeClass(application.status)}">
          ${esc(getStatusLabel(application.status))}
        </span>
      </div>
    `;
  }).join("");
}

document.getElementById("student-photo-input").addEventListener("change", function (event) {
  const file = event.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showMessage("Choose an image file for your profile photo.");
    event.target.value = "";
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showMessage("Choose a profile photo smaller than 2 MB.");
    event.target.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = function () {
    try {
      localStorage.setItem(studentPhotoKey, reader.result);
      showStudentPhoto(reader.result);
      showMessage("Profile photo saved in this browser.");
    } catch (error) {
      showMessage("This photo is too large to save. Choose a smaller image.");
    }
  };

  reader.readAsDataURL(file);
});

function getStatusLabel(status) {
  const labels = {
    recommended: "Recommended",
    applied: "Applied",
    applied_waiting_university: "Waiting for university approval",
    accepted_waiting_university: "Accepted, waiting for university approval",
    internship_confirmed: "Internship confirmed",
    rejected_by_company: "Not selected",
    rejected_by_university: "Company not approved"
  };

  return labels[status] || status;
}


function badgeClass(status) {
  if (status === "internship_confirmed") return "ok";
  if (status.startsWith("rejected")) return "bad";
  if (status.includes("waiting")) return "wait";
  if (status === "applied") return "info";
  return "";
}


function stepperHtml(status) {
  const withUni = status.includes("university");

  const labels = withUni
    ? ["Applied", "Company", "University", "Confirmed"]
    : ["Applied", "Company", "Confirmed"];

  const positions = {
    applied: 1,
    applied_waiting_university: 1,
    accepted_waiting_university: 2,
    internship_confirmed: labels.length,
    rejected_by_company: 1,
    rejected_by_university: 2
  };

  const at = positions[status] ?? 0;
  const failed = status.startsWith("rejected");

  return '<ol class="steps">' +
    labels.map(function (label, i) {
      const state =
        i < at
          ? "done"
          : i === at
            ? (failed ? "fail" : "current")
            : "todo";

      return `<li class="${state}"><span></span>${label}</li>`;
    }).join("") +
    "</ol>";
}

function initialsOf(name) {
  return (name || "?")
    .split(/\s+/)
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

let matchesData = [];
let matchFilter = "all";

function companyNameButtonHtml(companyName, description) {
  return `
    <button
      type="button"
      data-company-summary
      data-company-name="${encodeURIComponent(companyName || "Company")}"
      data-company-description="${encodeURIComponent(description || "")}"
      style="
        border: none;
        background: none;
        padding: 0;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        text-decoration: underline;
        text-decoration-style: dotted;
        text-underline-offset: 3px;
      "
      title="Click to read about this company"
    >${esc(companyName || "Company")}</button>
  `;
}
function matchRowHtml(match) {
  const score = Math.min(
    Number(match.match_score) || 0,
    100
  ).toFixed(0);

  const status =
    match.status === "recommended"
      ? `<button type="button" class="btn sm" data-apply-id="${match.internship_id}">Apply</button>`
      : `<span class="badge ${badgeClass(match.status)}">${esc(getStatusLabel(match.status))}</span>${stepperHtml(match.status)}`;

  const companyButton = companyNameButtonHtml(
    match.company_name,
    match.company_description || match.description || ""
  );

  return `<article class="row">
    <div class="avatar sm">${esc(initialsOf(match.company_name))}</div>

    <div class="row-main">
      <strong>${esc(match.title || "Untitled internship")}</strong>
      <span>${companyButton}</span>
    </div>

    <div class="ring" style="--v:${score}" title="${score}% match">
      <span>${score}%</span>
    </div>

    <div class="row-status">${status}</div>
  </article>`;
}


function renderMatches() {
  const list = document.getElementById("matches-list");
  const empty = document.getElementById("matches-empty");

  const shown = matchesData.filter(function (m) {
    if (matchFilter === "recommended") {
      return m.status === "recommended";
    }

    if (matchFilter === "applied") {
      return m.status !== "recommended";
    }

    return true;
  });

  if (shown.length) {
    empty.textContent = "";
  } else if (!matchesData.length) {
    empty.textContent = hasCV
      ? "No matches yet. Try refreshing after adding skills to your CV."
      : "Upload your CV to get personalized matches.";
  } else {
    empty.textContent =
      matchFilter === "applied"
        ? "You have not applied to an internship yet."
        : "No recommendations waiting. You have applied to all your matches.";
  }

  list.innerHTML = shown.map(matchRowHtml).join("");

  list.querySelectorAll("[data-apply-id]").forEach(function (button) {
    button.addEventListener("click", function () {
      applyToInternship(button.dataset.applyId, button);
    });
  });
}


async function loadMatches() {
  const result = await api("/my-matches");

  if (!result.ok) {
    document.getElementById("matches-empty").textContent =
      result.data.error || "Could not load your matches.";
    return;
  }

  matchesData = result.data;

  renderApplicationActivity();

  const applied = matchesData.filter(
    m => m.status !== "recommended"
  ).length;

  const recommended = matchesData.length - applied;

  applicationCount = applied;

  document.getElementById("student-stat-matches").textContent =
    matchesData.length;

  document.getElementById("student-stat-applications").textContent =
    applied;

  document.querySelector('[data-count="all"]').textContent =
    matchesData.length;

  document.querySelector('[data-count="recommended"]').textContent =
    recommended;

  document.querySelector('[data-count="applied"]').textContent =
    applied;

  renderMatches();
}
document.querySelectorAll("[data-match-filter]").forEach(function (tab) {
  tab.addEventListener("click", function () {
    matchFilter = tab.dataset.matchFilter;

    document.querySelectorAll("[data-match-filter]").forEach(t => {
      t.setAttribute("aria-pressed", String(t === tab));
    });

    renderMatches();
  });
});
async function refreshMatches() {
  if (!hasCV) {
    showMessage("Add your CV from your profile to get matches.");
    return;
  }

  const result = await api("/generate-matches", {
    method: "POST"
  });

  if (!result.ok) {
    showMessage(result.data.error || "Could not refresh your matches.");
    return;
  }

  await loadMatches();
  showMessage("Matches refreshed.");
}

async function applyToInternship(internshipId, button) {
  const result = await api("/apply", {
    method: "POST",
    body: {
      internship_id: Number(internshipId)
    }
  });

  if (!result.ok) {
    showMessage(result.data.error || "Could not apply.");
    return;
  }

  if (button) {
    button.textContent = "Applied";
    button.disabled = true;
  }

  showMessage(result.data.message || "Application sent.");

  await loadMatches();

  await loadInternships(
    new FormData(document.getElementById("filter-form"))
  );
}
async function loadInternships(formData) {
  const list = document.getElementById("internship-list");
  const params = new URLSearchParams();

  if (formData) {
    for (const [key, value] of formData.entries()) {
      if (value) params.append(key, value);
    }
  }

  if (!params.toString()) {
    list.innerHTML =
      '<div class="empty" style="grid-column:1/-1"><strong>Find your fit</strong>Search above to see open internships.</div>';
    return;
  }

  document.getElementById("results-title").textContent =
    "Search results";

  list.innerHTML =
    '<div class="empty" style="grid-column:1/-1">Loading internships…</div>';

  const result = await api("/internships?" + params.toString());

  if (!result.ok) {
    list.textContent =
      result.data.error || "Could not load internships.";
    return;
  }

  const internships = result.data;

  if (!internships.length) {
    list.innerHTML =
      '<div class="empty" style="grid-column:1/-1"><strong>No internships found</strong>Try changing your search filters.</div>';
    return;
  }
  const selectedCity = (params.get("city") || "").trim().toLowerCase();
  const selectedArea = (params.get("area") || "").trim().toLowerCase();

  function renderCard(internship) {
    const place = [internship.city, internship.area]
      .filter(Boolean)
      .map(esc)
      .join(" · ");

    const skills = (internship.required_skills || "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);

    const hits = (internship.matched_skills || [])
      .map(x => x.toLowerCase());

    const chips = skills
      .map(skill =>
        `<span class="chip ${hits.includes(skill.toLowerCase()) ? "hit" : ""}">${esc(skill)}</span>`
      )
      .join("");

    const score =
      internship.match_score == null
        ? ""
        : `<div class="score">${Number(internship.match_score).toFixed(0)}%<small>match</small></div>`;

    const action = internship.has_applied
      ? '<span class="badge info">Applied</span>'
      : `<button type="button" class="btn sm" data-apply-id="${internship.internship_id}">Apply</button>`;

    const companyButton = companyNameButtonHtml(
      internship.company_name,
      internship.company_description || internship.description || ""
    );

    return `<article class="item">
      <div class="item-top">
        <div class="avatar sm">${esc(initialsOf(internship.company_name))}</div>

        <div class="grow">
          <h3>${esc(internship.title)}</h3>
          <p class="sub">${companyButton}${place ? " · " + place : ""}</p>
        </div>

        ${score}
      </div>

      <div class="chips">
        <span class="chip">${esc(internship.work_mode || "Work mode not listed")}</span>
        <span class="chip">${esc(internship.duration_months || "Flexible")} months</span>
      </div>

      ${chips ? `<div class="chips">${chips}</div>` : ""}

      <div class="item-foot">
        <span class="note">
          ${internship.match_score == null
            ? "Upload your CV for match insights"
            : internship.matches_cv
              ? "Matches your CV"
              : "Explore this opportunity"}
        </span>

        ${action}
      </div>
    </article>`;
  }

  let matching = [];
  let others = [];

  if (hasCV) {
    if (selectedArea) {
      matching = internships.filter(function (item) {
        return (
          (item.area || "").trim().toLowerCase() === selectedArea &&
          item.matches_cv
        );
      });
      others = internships.filter(function (item) {
        const itemCity = (item.city || "").trim().toLowerCase();
        const itemArea = (item.area || "").trim().toLowerCase();

        return (
          (!selectedCity || itemCity === selectedCity) &&
          itemArea !== selectedArea
        );
      });

    } else {
      matching = internships.filter(item => item.matches_cv);
      others = internships.filter(item => !item.matches_cv);
    }

    let html = "";

    if (matching.length) {
      html += `
        <h3 class="group-title" style="grid-column:1/-1">
          Matches your CV${selectedArea ? " in " + esc(params.get("area")) : ""}
        </h3>
      `;

      html += matching.map(renderCard).join("");
    } else {
      html += `
        <div class="empty" style="grid-column:1/-1">
          <strong>No CV matches found${selectedArea ? " in " + esc(params.get("area")) : ""}</strong>
          Try another area or review your CV skills.
        </div>
      `;
    }

    if (selectedArea) {
      html += `
        <h3 class="group-title" style="grid-column:1/-1">
          Other internships in ${esc(params.get("city") || "your selected city")}
        </h3>
      `;
    } else {
      html += `
        <h3 class="group-title" style="grid-column:1/-1">
          Other internships
        </h3>
      `;
    }

    if (others.length) {
      html += others.map(renderCard).join("");
    } else {
      html += `
        <div class="empty" style="grid-column:1/-1">
          No internships available in other areas right now.
        </div>
      `;
    }

    list.innerHTML = html;

  } else {
    list.innerHTML = internships.map(renderCard).join("");
  }

  list.querySelectorAll("[data-apply-id]").forEach(function (button) {
    button.addEventListener("click", function () {
      applyToInternship(button.dataset.applyId, button);
    });
  });
}

document.getElementById("filter-form").addEventListener("submit", function (event) {
  event.preventDefault();
  loadInternships(new FormData(event.currentTarget));
});


document.getElementById("clear-filters-btn").addEventListener("click", function () {
  document.getElementById("filter-form").reset();

  document.getElementById("results-title").textContent =
    "Browse internships";

  loadInternships();
});


document.getElementById("refresh-matches-btn").addEventListener("click", refreshMatches);
document.getElementById("logout-btn").addEventListener("click", function () {
  clearToken();
  location.href = "login.html";
});

const studentPageMap = {
  overview: "home",
  "my-internships": "internships",
  browse: "browse"
};

function showStudentPage(section) {
  const main = document.querySelector(".main");
  if (!main) return;

  main.dataset.page = studentPageMap[section] || "home";

  document.querySelectorAll(".nav a").forEach(function (link) {
    link.classList.toggle(
      "active",
      link.getAttribute("href") === "#" + section
    );
  });
}

function loadStudentPageFromHash() {
  const section = location.hash.substring(1);

  showStudentPage(
    studentPageMap[section] ? section : "overview"
  );
}

document.addEventListener("click", function (event) {
  const link = event.target.closest('a[href^="#"]');

  if (!link) return;

  const section = link.getAttribute("href").substring(1);

  if (!studentPageMap[section]) return;

  event.preventDefault();

  if (location.hash !== "#" + section) {
    history.pushState(null, "", "#" + section);
  }

  showStudentPage(section);
});


window.addEventListener("popstate", loadStudentPageFromHash);

loadStudentPageFromHash();


loadInternships();
loadStudentSummary();
