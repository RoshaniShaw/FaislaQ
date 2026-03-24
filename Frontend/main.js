// ================= NAV ACTIVE =================
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll('nav a').forEach(link => {
    link.addEventListener('click', function () {
      document.querySelectorAll('nav a').forEach(l => l.classList.remove('active'));
      this.classList.add('active');
    });
  });
});

// ================= MODAL LOGIC =================
let isLogin = true;

function openModal() {
  document.getElementById("authModal").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("authModal").classList.add("hidden");
}

function toggleMode() {
  isLogin = !isLogin;

  const title = document.getElementById("modalTitle");
  const switchText = document.querySelector(".switch-text");
  const btn = document.getElementById("primaryBtn");

  if (isLogin) {
    title.innerText = "Login to FaislaQ";
    btn.innerText = "Login";
    switchText.innerHTML = `Don't have an account? <span onclick="toggleMode()">Create Account</span>`;
  } else {
    title.innerText = "Create your account";
    btn.innerText = "Sign Up";
    switchText.innerHTML = `Already have an account? <span onclick="toggleMode()">Login</span>`;
  }
}

// ================= FIREBASE CONFIG =================
const firebaseConfig = {
  apiKey: "AIzaSyC7VISeKHVpp-ETOvw29SzsNHbYdcTuw20",
  authDomain: "faislaq-c1732.firebaseapp.com",
  projectId: "faislaq-c1732",
  appId: "1:950554122410:web:cacecb5a34946b17f918d3"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();

// ================= AUTH HANDLER =================
document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("primaryBtn");

  if (btn) {
    btn.addEventListener("click", async () => {
      const email = document.getElementById("email").value;
      const password = document.getElementById("password").value;

      try {
        if (isLogin) {
          await auth.signInWithEmailAndPassword(email, password);
          alert("Login Successful!");
        } else {
          await auth.createUserWithEmailAndPassword(email, password);
        }

        closeModal();
      } catch (error) {
        alert(error.message);
      }
    });
  }
});

function googleLogin() {
  const provider = new firebase.auth.GoogleAuthProvider();

  auth.signInWithPopup(provider)
    .then(() => {
      closeModal();
    })
    .catch((error) => {
      alert(error.message);
    });
}

// ================= AUTH STATE =================
auth.onAuthStateChanged((user) => {
  const authContainer = document.querySelector(".login-btn")?.parentElement;

  if (!authContainer) return;

  if (user) {
    authContainer.innerHTML = `
<div class="relative">

  <!-- Avatar -->
  <div class="flex items-center gap-2 cursor-pointer" onclick="toggleDropdown(event)">
    <div class="profile-image-wrapper flex-shrink-0">
      <img 
        src="${user.photoURL || 'https://ui-avatars.com/api/?name=' + user.email}" 
        class="profile-image rounded-full object-cover border border-emerald-400">
    </div>

    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  </div>

  <!-- Dropdown -->
  <div id="profileDropdown" 
       class="hidden absolute right-0 top-full mt-9 translate-y-1 w-64 bg-[#0f172a]/95 backdrop-blur-md rounded-xl shadow-[0_12px_45px_rgba(0,0,0,0.65)] border border-white/10 overflow-hidden z-[9999]" style="margin-top: 8px;">

    <div class="px-4 py-3 border-b border-white/10 space-y-1">
      <p class="text-white font-semibold text-sm">${user.displayName || "User"}</p>
      <p class="text-xs text-gray-400">${user.email}</p>
    </div>

    <div class="py-2 flex flex-col gap-2">

  <div class="mx-3 px-4 py-3 text-sm text-gray-300 rounded-lg cursor-pointer transition-all duration-200" onclick="openSettingsModal()" style="cursor: pointer; user-select: none;">
    ⚙️ Settings
  </div>

  <div class="mx-3 px-4 py-3 text-sm text-red-400 rounded-lg cursor-pointer transition-all duration-200 hover:bg-red-900 hover:text-white flex items-center gap-2" onclick="logout()" style="cursor: pointer; user-select: none;">
    <!-- Door Icon -->
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M3 21h18"/>
      <path d="M16 21V3H8v18"/>
      <path d="M12 12h.01"/>
    </svg>
    Logout
  </div>

    </div>

</div>

  </div>

</div>
`;
  }
});

function logout() {
  auth.signOut().then(() => {
    location.reload();
  });
}

function openSettingsModal() {
  let modal = document.getElementById("settingsModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "settingsModal";
    modal.className = "modal";
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 420px; width: min(90vw,420px);">
        <button style="position:absolute;top:10px;right:10px;background:none;border:none;color:#9ca3af;font-size:20px;cursor:pointer;" onclick="closeSettingsModal()">✕</button>
        <h2 style="margin-bottom:12px;color:#d1fae5;">Settings</h2>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="icon-btn" style="width:100%;">Profile preferences</button>
          <button class="icon-btn" style="width:100%;">Notification settings</button>
          <button class="icon-btn" style="width:100%;">Privacy & security</button>
        </div>
      </div>
    `;
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeSettingsModal();
    });
    document.body.appendChild(modal);
  }
  modal.classList.remove("hidden");
}

function closeSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.add("hidden");
}

function toggleDropdown(e) {
  e.stopPropagation();

  const dropdown = document.getElementById("profileDropdown");
  if (!dropdown) return;

  dropdown.classList.toggle("hidden");
}

document.addEventListener("click", function () {
  const dropdown = document.getElementById("profileDropdown");
  if (dropdown) dropdown.classList.add("hidden");
});

function handleGetStarted() {
  const btn = document.querySelector(".cta-btn");
  btn.innerText = "Checking...";
  btn.disabled = true;

  firebase.auth().onAuthStateChanged((user) => {
    if (user) {
      window.location.href = "verify.html";
    } else {
      btn.innerText = "Get Started with FaislaQ";
      btn.disabled = false;
      openModal();
    }
  });
}