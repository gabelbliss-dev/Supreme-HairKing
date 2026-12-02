const client = window.createSupabaseClient?.();
const form = document.querySelector("#account-form");
const loginTab = document.querySelector("#login-tab");
const signupTab = document.querySelector("#signup-tab");
const message = document.querySelector("#form-message");
const tabs = document.querySelector(".account-tabs");
const statusPanel = document.querySelector("#account-status");
let mode = "login";
let recoveryMode = false;

function setMode(nextMode) {
  mode = nextMode;
  const signingUp = mode === "signup";
  const resetting = mode === "reset";
  document.querySelector("#form-title").textContent = signingUp ? "Create your account" : resetting ? "Choose a new password" : "Welcome back";
  document.querySelector("#form-intro").textContent = signingUp
    ? "Join the Supreme HairKing community."
    : resetting
      ? "Choose a new password to secure your account."
      : "Sign in to manage your account and shop with Supreme HairKing.";
  document.querySelector("#submit-label").textContent = signingUp ? "CREATE ACCOUNT" : resetting ? "UPDATE PASSWORD" : "LOG IN";
  document.querySelector("#password-label").textContent = resetting ? "New password" : "Password";
  document.querySelector("#password").autocomplete = signingUp || resetting ? "new-password" : "current-password";
  document.querySelector("#password").placeholder = resetting ? "Choose a new password" : "Enter your password";
  document.querySelectorAll(".signup-only").forEach((field) => {
    field.hidden = !signingUp;
    if (field.id === "full-name" || field.id === "phone") field.required = signingUp;
  });
  document.querySelectorAll(".login-only").forEach((field) => { field.hidden = signingUp || resetting; });
  document.querySelector("#terms").required = signingUp;
  tabs.hidden = resetting;
  document.querySelector("#reset-cancel").hidden = !resetting;
  loginTab.classList.toggle("active", !signingUp && !resetting);
  signupTab.classList.toggle("active", signingUp);
  loginTab.setAttribute("aria-selected", String(!signingUp && !resetting));
  signupTab.setAttribute("aria-selected", String(signingUp));
  message.textContent = "";
}

function showSignedIn(user) {
  mode = "signed-in";
  tabs.hidden = true;
  form.hidden = true;
  statusPanel.hidden = false;
  document.querySelector("#form-title").textContent = "Your account";
  document.querySelector("#form-intro").textContent = "You’re signed in to Supreme HairKing.";
  document.querySelector("#signed-in-email").textContent = user.email || "";
}

function goToHomepage() {
  location.replace("/");
}

function showSignedOut() {
  form.hidden = false;
  statusPanel.hidden = true;
  tabs.hidden = false;
  setMode("login");
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));
document.querySelector("#reset-cancel").addEventListener("click", (event) => { event.preventDefault(); setMode("login"); });

document.querySelector("#toggle-password").addEventListener("click", (event) => {
  const password = document.querySelector("#password");
  const showing = password.type === "text";
  password.type = showing ? "password" : "text";
  event.currentTarget.textContent = showing ? "Show" : "Hide";
  event.currentTarget.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

document.querySelector("#forgot-link").addEventListener("click", async (event) => {
  event.preventDefault();
  if (!client) return showMessage("Account services are not configured yet.", true);
  const email = document.querySelector("#email").value.trim();
  if (!email) return showMessage("Enter your email address first.", true);
  showMessage("Sending password reset email…");
  try {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}${location.pathname}` });
    if (error) return showMessage(authErrorMessage(error), true);
    showMessage("If an account exists for that email, a password reset link is on its way. Check your inbox.");
  } catch {
    showMessage("Could not connect to account services. Please try again.", true);
  }
});

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "#a54838" : "#41482d";
}

function authErrorMessage(error) {
  const detail = error?.message || "";
  if (/invalid login credentials/i.test(detail)) {
    return "Email or password is incorrect. If you just signed up, confirm your email first, then try again.";
  }
  if (/email not confirmed/i.test(detail)) {
    return "Please confirm your email from the link we sent before signing in.";
  }
  if (/invalid api key/i.test(detail)) {
    return "Supabase rejected the publishable key. Copy the project's publishable key into supabase-config.js.";
  }
  if (/failed to fetch|networkerror|load failed/i.test(detail)) {
    return "Could not reach Supabase. Check the project URL and key, and open the site over HTTPS.";
  }
  return detail || "Sign-in failed. Please try again.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return showMessage("Account services are not configured yet. Add the Supabase project details and try again.", true);

  const submit = document.querySelector("#submit-label");
  const originalText = submit.textContent;
  submit.disabled = true;
  submit.textContent = mode === "signup" ? "CREATING ACCOUNT…" : mode === "reset" ? "UPDATING…" : "SIGNING IN…";
  let error;

  try {
    if (mode === "signup") {
      const result = await client.auth.signUp({
        email: document.querySelector("#email").value.trim(),
        password: document.querySelector("#password").value,
        options: {
          data: {
            full_name: document.querySelector("#full-name").value.trim(),
            phone: document.querySelector("#phone").value.trim(),
          },
          emailRedirectTo: `${location.origin}${location.pathname}`,
        },
      });
      error = result.error;
      if (!error) {
        if (result.data.session) goToHomepage();
        else showMessage("Account created. Check your email for a confirmation link before signing in.");
      }
    } else if (mode === "reset") {
      const result = await client.auth.updateUser({ password: document.querySelector("#password").value });
      error = result.error;
      if (!error) {
        showMessage("Your password has been updated.");
        showSignedIn(result.data.user);
      }
    } else {
      const result = await client.auth.signInWithPassword({
        email: document.querySelector("#email").value.trim(),
        password: document.querySelector("#password").value,
      });
      error = result.error;
      if (!error) goToHomepage();
    }

    if (error) showMessage(authErrorMessage(error), true);
  } catch {
    showMessage("Could not connect to account services. Please try again.", true);
  }
  submit.disabled = false;
  submit.textContent = originalText;
});

document.querySelector("#sign-out-account").addEventListener("click", async () => {
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) return showMessage(error.message, true);
  document.querySelector("#password").value = "";
  showSignedOut();
  showMessage("You have signed out.");
});

if (!client) {
  showMessage(window.SUPABASE_CONFIG_ERROR || "Account services are not configured yet. Add the Supabase project details to enable sign in and sign up.", true);
} else {
  client.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      form.hidden = false;
      statusPanel.hidden = true;
      setMode("reset");
    } else if (event === "SIGNED_IN" && session?.user && mode !== "reset") {
      goToHomepage();
    } else if (event === "SIGNED_OUT") {
      showSignedOut();
    }
  });
  client.auth.getSession().then(({ data }) => {
    if (data.session?.user && !recoveryMode) showSignedIn(data.session.user);
  }).catch(() => showMessage("Could not check your account session. Please refresh the page.", true));
}

setMode("login");
