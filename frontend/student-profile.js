let profileExists = false;

function showProfileMessage(text, success) {
  const message = document.getElementById("profile-message");
  message.textContent = text;
  message.classList.toggle("success", Boolean(success));
}

async function loadStudentProfile() {
  if (!getToken()) {
    location.href = "login.html";
    return;
  }

  const result = await api("/me");

  if (!result.ok) {
    showProfileMessage(
      result.data.error || "Could not load your profile.",
      false
    );
    return;
  }

  if (result.data.role !== "student") {
    location.href =
      result.data.role === "company" ? "company.html" : "login.html";
    return;
  }

  const profile = result.data.profile;
  profileExists = Boolean(profile);

  if (!profile) {
    document.getElementById("cv-status").textContent =
      "Save your profile before uploading your CV.";
    return;
  }

  document.getElementById("student-name").value = profile.fullName || "";
  document.getElementById("student-major").value = profile.major || "";

  const city = document.getElementById("student-city");
  city.value = profile.city || "";
  city.dispatchEvent(new Event("change"));

  document.getElementById("student-area").value = profile.area || "";

  document.getElementById("cv-status").textContent =
    profile.has_cv ? "Your CV is uploaded." : "";

  document.getElementById("student-skills").textContent =
    profile.skills ? "Skills found: " + profile.skills : "";
}

const profileForm = document.getElementById("profile-form");

profileForm.addEventListener("invalid", function (event) {
  event.target.classList.remove("field-missing");
  void event.target.offsetWidth;
  event.target.classList.add("field-missing");

  showProfileMessage(
    "Please fill in the highlighted required field.",
    false
  );
}, true);

profileForm.addEventListener("input", event =>
  event.target.classList.remove("field-missing")
);

profileForm.addEventListener("change", event =>
  event.target.classList.remove("field-missing")
);

profileForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const profile = {
    fullName: document.getElementById("student-name").value.trim(),
    major: document.getElementById("student-major").value.trim(),
    city: document.getElementById("student-city").value,
    area: document.getElementById("student-area").value
  };

  showProfileMessage("Saving profile...", false);

  const result = await api(
    profileExists ? "/edit-profile" : "/student-profile",
    {
      method: profileExists ? "PUT" : "POST",
      body: profile
    }
  );

  if (!result.ok) {
    showProfileMessage(
      result.data.error || "Could not save your profile.",
      false
    );
    return;
  }

  profileExists = true;
  showProfileMessage("Profile saved successfully.", true);
});

const studentPasswordForm =
  document.getElementById("student-password-form");

studentPasswordForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const currentPassword =
    document.getElementById("student-current-password").value;

  const newPassword =
    document.getElementById("student-new-password").value;

  const confirmPassword =
    document.getElementById("student-confirm-password").value;

  const message =
    document.getElementById("student-password-message");

  message.classList.remove("success");

  if (newPassword.length < 8) {
    message.textContent =
      "Your new password must be at least 8 characters.";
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

  message.textContent = "Password updated successfully.";
  message.classList.add("success");

  studentPasswordForm.reset();
});

document.getElementById("cv-form").addEventListener(
  "submit",
  async function (event) {
    event.preventDefault();

    if (!profileExists) {
      document.getElementById("cv-message").textContent =
        "Save your profile before uploading your CV.";
      return;
    }

    const file = document.getElementById("cv-file").files[0];

    if (!file) return;

    const form = new FormData();
    form.append("cv_file", file);

    document.getElementById("cv-message").textContent =
      "Checking your document...";

    const result = await api("/upload-cv", {
      method: "POST",
      form: form
    });

    if (!result.ok) {
      const invalidMessage =
        "This document does not look like a CV. Please upload a valid CV.";

      document.getElementById("cv-message").textContent =
        result.data.error || "Could not upload your CV.";

      if (result.data.error === invalidMessage) {
        document.getElementById("cv-status").textContent = "";
        document.getElementById("student-skills").textContent = "";
      }

      return;
    }
    document.getElementById("cv-message").textContent = "";

    document.getElementById("cv-status").textContent =
      "Your CV is uploaded.";

    document.getElementById("student-skills").textContent =
      result.data.extracted_skills
        ? "Skills found: " + result.data.extracted_skills
        : "No recognized skills were found in this CV.";
  }
);
loadStudentProfile();
