let companyExists = false;
let companyIsBlacklisted = false;
let toastTimer;
let internshipsData = [];
let applicantsData = [];
let applicantFilter = "pending";

function showMessage(text) {
  const el = document.getElementById("app-message");
  el.textContent = text;
  el.classList.toggle("show", Boolean(text));

  clearTimeout(toastTimer);

  toastTimer = setTimeout(function () {
    el.classList.remove("show");
  }, 4500);
}

function initialsOf(name) {
  return (name || "?")
    .split(/\s+/)
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function badgeClass(status) {
  status = String(status || "").toLowerCase();

  if (status === "internship confirmed") return "ok";
  if (status.startsWith("rejected")) return "bad";
  if (status.includes("waiting")) return "wait";

  return "info";
}

function updateStats() {
  const pending = applicantsData.filter(a => a.decision_pending).length;

  document.getElementById("stat-open").textContent =
    internshipsData.filter(i => i.status === "open").length;

  document.getElementById("stat-applicants").textContent =
    applicantsData.length;

  document.getElementById("stat-pending").textContent = pending;

  document.getElementById("stat-confirmed").textContent =
    applicantsData.filter(
      a => a.status === "internship confirmed"
    ).length;

  const tag = document.getElementById("nav-pending-count");

  tag.textContent = pending;
  tag.hidden = pending === 0;

  renderCompanyOverview();
}

function renderCompanyOverview() {
  const list = document.getElementById("company-recent-applications");

  if (!list) return;

  if (!applicantsData.length) {
    list.innerHTML = `
      <div class="company-recent-empty">
        <strong>No applications yet</strong>
        When students apply to your internships, their applications
        will appear here.
      </div>
    `;

    return;
  }

  const recentApplications = applicantsData.slice(0, 3);

  list.innerHTML = recentApplications.map(function (applicant) {
    const status = String(applicant.status || "Waiting for review")
      .replaceAll("_", " ");

    let score = Number(applicant.match_score);

    if (!Number.isFinite(score)) {
      score = 0;
    }

    score = Math.max(0, Math.min(score, 100));

    return `
      <div class="company-recent-item">

        <div class="avatar sm">
          ${esc(initialsOf(applicant.student_name))}
        </div>

        <div class="company-recent-info">
          <strong>
            ${esc(applicant.student_name || "Student")}
          </strong>

          <small>
            Applied for ${esc(applicant.internship_title || "Internship")}
          </small>

          <span class="badge company-recent-status ${badgeClass(status)}">
            ${esc(status)}
          </span>
        </div>

        <div class="company-recent-score">
          ${score.toFixed(0)}%
        </div>

      </div>
    `;
  }).join("");
}

function setCompanyLocation(city, area) {
  const citySelect = document.getElementById("company-city");
  const areaSelect = document.getElementById("company-area");

  citySelect.value = city || "";
  citySelect.dispatchEvent(new Event("change"));

  areaSelect.value = area || "";
}

function setInternshipLocation(city, area) {
  const citySelect = document.getElementById("internship-city");
  const areaSelect = document.getElementById("internship-area");

  citySelect.value = city || "";
  citySelect.dispatchEvent(new Event("change"));

  areaSelect.value = area || "";
}

async function loadCompany() {
  if (!getToken()) {
    location.href = "login.html";
    return;
  }

  const result = await api("/me");

  if (!result.ok) {
    showMessage(
      result.data.error || "Could not load your company profile."
    );
    return;
  }

  if (result.data.role !== "company") {
    location.href =
      result.data.role === "student" ? "student.html" : "login.html";

    return;
  }

  const profile = result.data.profile;

  companyExists = Boolean(profile);

  const companyName =
    profile && profile.company_name
      ? profile.company_name
      : "Company";

  document.querySelectorAll(".company-welcome-mark").forEach(el => {
    el.textContent = initialsOf(companyName);
  });

  document.getElementById("side-company-name").textContent =
    companyName;

  document.getElementById("company-welcome-title").textContent = profile
    ? "Welcome back, " + companyName + "."
    : "Find your next intern.";

  const chip = document.getElementById("company-status-chip");
  const sideStatus = document.getElementById("side-company-status");
  const reviewMessage = document.getElementById("company-review-message");

  reviewMessage.textContent = "";
  reviewMessage.className = "notice";

  if (profile) {
    document.getElementById("company-name").value =
      profile.company_name || "";

    document.getElementById("company-description").value =
      profile.description || "";

    setCompanyLocation(profile.city, profile.area);

    companyIsBlacklisted = Boolean(profile.is_blacklisted);

    let label = "Vetted by university";
    let kind = "ok";

    if (companyIsBlacklisted) {
      label = "Not approved";
      kind = "bad";

      reviewMessage.textContent =
        "Your company account is not approved, so you cannot post internships.";

      reviewMessage.className = "notice bad";

      document.getElementById("save-internship-btn").disabled = true;

    } else if (!profile.is_vetted) {
      label = "Awaiting university approval";
      kind = "wait";

      reviewMessage.textContent =
        "Your company is waiting for university approval. Students can apply, and the university will review your account. Accepted applications are confirmed once you are approved.";

      document.getElementById("save-internship-btn").disabled = false;
    }

    chip.hidden = false;
    chip.textContent = label;
    chip.className = "badge " + kind;

    sideStatus.textContent = label;

  } else {
    companyIsBlacklisted = false;

    document.getElementById("company-name").value = "";
    document.getElementById("company-description").value = "";

    chip.hidden = true;
    sideStatus.textContent = "Profile not set up";

    showMessage("Welcome! Add your company profile to get started.");
  }

  await Promise.all([
    loadInternships(),
    loadApplicants()
  ]);
}

function resetInternshipForm() {
  const form = document.getElementById("internship-form");

  form.reset();

  document.getElementById("internship-id").value = "";

  setInternshipLocation("", "");

  document.getElementById("internship-form-title").textContent =
    "Post an internship";

  document.getElementById("save-internship-btn").textContent =
    "Post internship";

  document.getElementById("cancel-edit-btn").hidden = true;
}

function renderInternships(internships) {
  internshipsData = internships;

  updateStats();

  const list = document.getElementById("internship-list");

  if (!internships.length) {
    list.innerHTML = `
      <div class="empty">
        <strong>No internships yet</strong>
        Use the form to post your first opening.
      </div>
    `;

    return;
  }

  list.innerHTML = internships.map(function (internship) {
    const place = [internship.city, internship.area]
      .filter(Boolean)
      .map(esc)
      .join(" · ");

    const isOpen = internship.status === "open";

    const skills = (internship.required_skills || "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean)
      .map(skill => `<span class="chip">${esc(skill)}</span>`)
      .join("");

    return `
      <article class="item">

        <div class="item-top">
          <div class="grow">
            <h3>${esc(internship.title)}</h3>

            <p class="sub">
              ${place} ·
              ${esc(internship.work_mode || "Work mode not listed")} ·
              ${esc(internship.duration_months)} months
            </p>
          </div>

          <span class="badge ${isOpen ? "ok" : ""}">
            ${isOpen ? "Open" : "Closed"}
          </span>
        </div>

        <div class="chips">
          ${skills || '<span class="chip">No skills listed</span>'}
        </div>

        ${isOpen ? `
          <div class="item-foot">
            <span></span>

            <div class="actions">
              <button
                type="button"
                class="btn ghost sm"
                data-edit-id="${internship.internship_id}"
              >
                Edit
              </button>

              <button
                type="button"
                class="btn danger sm"
                data-close-id="${internship.internship_id}"
              >
                Close
              </button>
            </div>
          </div>
        ` : ""}

      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-edit-id]").forEach(function (button) {
    button.addEventListener("click", function () {
      const internship = internships.find(
        item => item.internship_id === Number(button.dataset.editId)
      );

      if (!internship) return;

      document.getElementById("internship-id").value =
        internship.internship_id;

      document.getElementById("internship-title").value =
        internship.title;

      setInternshipLocation(
        internship.city,
        internship.area
      );

      document.getElementById("internship-duration").value =
        internship.duration_months;

      document.getElementById("internship-work-mode").value =
        internship.work_mode;

      document.getElementById("internship-skills").value =
        internship.required_skills || "";

      document.getElementById("internship-form-title").textContent =
        "Edit internship";

      document.getElementById("save-internship-btn").textContent =
        "Save changes";

      document.getElementById("cancel-edit-btn").hidden = false;

      document.getElementById("internship-form").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });
  });

  list.querySelectorAll("[data-close-id]").forEach(function (button) {
    button.addEventListener("click", async function () {
      if (!confirm(
        "Close this internship? Students will no longer be able to apply."
      )) {
        return;
      }

      const result = await api(
        "/internship/" + button.dataset.closeId + "/close",
        { method: "PUT" }
      );

      if (!result.ok) {
        showMessage(
          result.data.error || "Could not close the internship."
        );

        return;
      }

      showMessage("Internship closed.");

      await loadInternships();
    });
  });
}

async function loadInternships() {
  const list = document.getElementById("internship-list");

  const result = await api("/my-internships");

  if (!result.ok) {
    list.textContent =
      result.data.error || "Could not load your internships.";

    return;
  }

  renderInternships(result.data);
}

function renderApplicants() {
  const list = document.getElementById("applicant-list");

  const shown =
    applicantFilter === "pending"
      ? applicantsData.filter(a => a.decision_pending)
      : applicantsData;

  if (!shown.length) {
    list.innerHTML = applicantsData.length
      ? `
        <div class="empty">
          <strong>All caught up</strong>
          No applications are waiting for your decision.
        </div>
      `
      : `
        <div class="empty">
          <strong>No applications yet</strong>
          Applicants appear here as soon as students apply.
        </div>
      `;

    return;
  }

  list.innerHTML = shown.map(function (applicant) {
    const place = [applicant.city, applicant.area]
      .filter(Boolean)
      .map(esc)
      .join(" · ");

    const status = String(applicant.status || "")
      .replaceAll("_", " ");

    let score = Number(applicant.match_score);

    if (!Number.isFinite(score)) {
      score = 0;
    }

    score = Math.max(0, Math.min(score, 100));

    const skills = (applicant.skills || "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, 8)
      .map(skill => `<span class="chip">${esc(skill)}</span>`)
      .join("");

    return `
      <article class="item">

        <div class="item-top">

          <div class="avatar sm">
            ${esc(initialsOf(applicant.student_name))}
          </div>

          <div class="grow">
            <h3>${esc(applicant.student_name || "Student")}</h3>

            <p class="sub">
              ${esc(applicant.major || "Major not listed")} ·
              ${place || "Location not listed"}
            </p>

            <p class="sub">
              Applied for
              <strong>${esc(applicant.internship_title)}</strong>
            </p>
          </div>

          <div class="score">
            ${score.toFixed(0)}%
            <small>match</small>
          </div>

        </div>

        <div class="meter" aria-hidden="true">
          <i style="width:${score}%"></i>
        </div>

        <div class="chips">
          ${skills || '<span class="chip">No CV skills listed</span>'}
        </div>

        <div class="item-foot">

          <span class="badge ${badgeClass(status)}">
            ${esc(status)}
          </span>

          ${applicant.decision_pending ? `
            <div class="actions">

              <button
                type="button"
                class="btn sm"
                data-decision-id="${applicant.match_id}"
                data-decision="accept"
              >
                Accept
              </button>

              <button
                type="button"
                class="btn danger sm"
                data-decision-id="${applicant.match_id}"
                data-decision="reject"
              >
                Reject
              </button>

            </div>
          ` : ""}

        </div>

      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-decision-id]").forEach(function (button) {
    button.addEventListener("click", async function () {
      button.closest(".actions")
        .querySelectorAll("button")
        .forEach(b => {
          b.disabled = true;
        });

      const result = await api("/company-decision", {
        method: "POST",

        body: {
          match_id: Number(button.dataset.decisionId),
          decision: button.dataset.decision
        }
      });

      if (!result.ok) {
        showMessage(
          result.data.error || "Could not update this application."
        );

        await loadApplicants();

        return;
      }

      showMessage(
        "Application " + button.dataset.decision + "ed."
      );

      await loadApplicants();
    });
  });
}

async function loadApplicants() {
  const list = document.getElementById("applicant-list");

  const result = await api("/my-applicants");

  if (!result.ok) {
    list.innerHTML = `
      <div class="empty">
        ${esc(result.data.error || "Could not load applicants.")}
      </div>
    `;

    return;
  }

  applicantsData = result.data;

  updateStats();
  renderApplicants();
}

document.querySelectorAll("[data-filter]").forEach(function (tab) {
  tab.addEventListener("click", function () {
    applicantFilter = tab.dataset.filter;

    document.querySelectorAll("[data-filter]").forEach(t => {
      t.setAttribute("aria-pressed", String(t === tab));
    });

    renderApplicants();
  });
});

const companyPageMap = {
  overview: "home",
  applicants: "applicants",
  internships: "internships",
  "company-profile": "profile"
};

function showCompanyPage(section) {
  const main = document.querySelector(".main");

  if (!main) return;

  main.dataset.page = companyPageMap[section] || "home";

  document.querySelectorAll(".nav a").forEach(function (link) {
    link.classList.toggle(
      "active",
      link.getAttribute("href") === "#" + section
    );
  });
}

document.querySelectorAll("a[href^='#']").forEach(function (link) {
  link.addEventListener("click", function (event) {
    const section = link.getAttribute("href").substring(1);

    if (!companyPageMap[section]) return;

    event.preventDefault();

    showCompanyPage(section);

    history.pushState(null, "", "#" + section);

    if (link.hasAttribute("data-open-internship-form")) {
      document.getElementById("internship-form").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  });
});


function loadCompanyPageFromHash() {
  const section = location.hash.substring(1);

  showCompanyPage(
    companyPageMap[section] ? section : "overview"
  );
}

window.addEventListener("popstate", loadCompanyPageFromHash);

loadCompanyPageFromHash();


document.getElementById("company-profile-form")
  .addEventListener("submit", async function (event) {
    event.preventDefault();

    const profile = {
      company_name: document.getElementById("company-name").value.trim(),

      description: document.getElementById("company-description").value.trim(),

      city: document.getElementById("company-city").value,

      area: document.getElementById("company-area").value
    };

    const result = await api("/company-profile", {
      method: companyExists ? "PUT" : "POST",
      body: profile
    });

    if (!result.ok) {
      showMessage(
        result.data.error || "Could not save your company profile."
      );

      return;
    }

    companyExists = true;

    showMessage("Company profile saved.");

    await loadCompany();
  });

const companyPasswordForm =
  document.getElementById("company-password-form");

companyPasswordForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const currentPassword =
    document.getElementById("company-current-password").value;

  const newPassword =
    document.getElementById("company-new-password").value;

  const confirmPassword =
    document.getElementById("company-confirm-password").value;

  const message =
    document.getElementById("company-password-message");

  message.classList.remove("success");

  if (newPassword.length < 8) {
    message.textContent =
      "Your new password must contain at least 8 characters.";
    return;
  }

  if (newPassword !== confirmPassword) {
    message.textContent = "The new passwords do not match.";
    return;
  }

  if (currentPassword === newPassword) {
    message.textContent =
      "Your new password must be different from your current password.";
    return;
  }

  message.textContent = "Updating password...";

  const result = await api("/change-password", {
    method: "POST",
    body: {
      current_password: currentPassword,
      new_password: newPassword
    }
  });

  if (!result.ok) {
    message.textContent =
      result.data.error || "Could not update your password.";
    return;
  }

  message.textContent =
    "Your password was updated successfully.";

  message.classList.add("success");

  companyPasswordForm.reset();
});


document.getElementById("internship-form")
  .addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!companyExists) {
      showMessage(
        "Save your company profile before posting an internship."
      );

      return;
    }

    if (companyIsBlacklisted) {
      showMessage(
        "Your company account is not approved to post internships."
      );

      return;
    }

    const internshipId =
      document.getElementById("internship-id").value;

    const internship = {
      title: document.getElementById("internship-title").value.trim(),
      city: document.getElementById("internship-city").value,
      area: document.getElementById("internship-area").value,

      duration_months: Number(
        document.getElementById("internship-duration").value
      ),

      work_mode: document.getElementById("internship-work-mode").value,

      required_skills: document.getElementById("internship-skills").value.trim()
    };

    const result = await api(
      internshipId
        ? "/internship/" + internshipId
        : "/internship",

      {
        method: internshipId ? "PUT" : "POST",
        body: internship
      }
    );

    if (!result.ok) {
      showMessage(
        result.data.error || "Could not save the internship."
      );

      return;
    }

    showMessage(
      internshipId ? "Internship updated." : "Internship posted."
    );

    resetInternshipForm();

    await loadInternships();
  });

document.getElementById("cancel-edit-btn")
  .addEventListener("click", resetInternshipForm);

document.getElementById("logout-btn")
  .addEventListener("click", function () {
    clearToken();
    location.href = "login.html";
  });

loadCompany();
