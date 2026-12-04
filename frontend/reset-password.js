const form = document.getElementById("reset-password-form");
const message = document.getElementById("reset-password-message");
const submitButton = document.getElementById("reset-submit");
const params = new URLSearchParams(window.location.search);
const token = params.get("token");

function showResetMessage(text, type = "error") {

  message.hidden = !text;
  message.textContent = text;
  message.className = "alert alert-" + type;

}

if (!token) {

  showResetMessage(
    "This password reset link is invalid or missing."
  );

  submitButton.disabled = true;

}

document.querySelectorAll(".toggle-password").forEach(button => {

  button.addEventListener("click", () => {

    const input = document.getElementById(button.dataset.target);

    if (input.type === "password") {

      input.type = "text";
      button.textContent = "Hide";

    } else {

      input.type = "password";
      button.textContent = "Show";

    }

  });

});

form.addEventListener("submit", async function(event) {

  event.preventDefault();

  if (!token) {
    return;
  }

  const newPassword =
    document.getElementById("reset-new-password").value;

  const confirmPassword =
    document.getElementById("reset-confirm-password").value;

  if (newPassword.length < 8) {

    showResetMessage(
      "Your new password must contain at least 8 characters."
    );

    return;

  }
  if (newPassword !== confirmPassword) {

    showResetMessage(
      "The new passwords do not match."
    );

    return;

  }
  submitButton.disabled = true;
  submitButton.textContent = "Resetting...";

  showResetMessage("");

  try {

    const { ok, data } = await api("/reset-password", {
      method: "POST",
      body: {
        token: token,
        new_password: newPassword
      }
    });


    if (!ok) {

      showResetMessage(
        data.error || "Could not reset your password."
      );

      return;

    }
    showResetMessage(
      "Your password has been reset successfully. You can now log in.",
      "success"
    );

    form.reset();

    submitButton.disabled = true;
    submitButton.textContent = "Password reset";


  } catch (error) {

    showResetMessage(
      "Something went wrong. Please try again."
    );

  } finally {

    if (!submitButton.disabled) {

      submitButton.textContent = "Reset password";

    }

  }
});