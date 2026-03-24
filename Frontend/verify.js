let currentUser = null;
let attachedFiles = [];
let imagePreview = null; // 🔥 FIX: Declare globally

firebase.auth().onAuthStateChanged((user) => {
  currentUser = user;
  if (user) {
    loadHistory(user.uid);
  }
});

// ───────── FETCH HISTORY ─────────
async function loadHistory(userId) {
  const chatArea = document.getElementById("chat-area");
  const emptyState = document.getElementById("empty-state");
  const resultsContainer = document.querySelector(".results-container");

  console.log("Loading history for user:", userId);

  try {
    const res = await fetch(`http://localhost:5000/history/${userId}`);
    const data = await res.json();

    console.log("History data received:", data);

    if (data.chats && data.chats.length > 0) {
      if (emptyState) emptyState.remove();

      // Clear existing UI
      chatArea.innerHTML = "";

      // History is fetched desc (newest first)
      data.chats.forEach(chat => {
        renderChatPair(chat.input, chat.result);
      });

      // Scroll to top of results
      if (resultsContainer) resultsContainer.scrollTop = 0;
    } else {
      console.log("No history found for this user.");
    }
  } catch (error) {
    console.error("Error loading history:", error);
  }
}

function renderChatPair(userInput, claims) {
  const chatArea = document.getElementById("chat-area");

  // USER MESSAGE
  const bubble = document.createElement("div");
  bubble.className = "user-bubble slide-up mb-4";
  bubble.textContent = userInput;
  chatArea.appendChild(bubble);

  // AI RESPONSE
  const responseEl = document.createElement("div");
  responseEl.className = "slide-up mb-8"; // more space between pairs

  const mainVerdict = getFinalVerdict(claims);

  responseEl.innerHTML = `
    <div class="flex items-center justify-between mb-2">
      <div class="flex items-center gap-2">
        <div class="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border border-green-400/40 bg-black">
  <img src="assets/AIImage.png" 
       alt="AI Avatar" 
       class="w-5 h-5 object-contain">
</div>
        <span class="font-semibold text-sm text-white">AI Response</span>
      </div>

      <span class="badge ${getBadgeClass(mainVerdict)}">
        ${getBadgeLabel(mainVerdict)}
      </span>
    </div>

    <div class="claim-card relative">
      <p class="claim-summary text-white text-base">
        ${claims.map(c => {
  return (c.summary || "").slice(0, 200);
}).join(" ")}
      </p>

      <button class="download-btn absolute bottom-3 right-4 flex items-center gap-1 text-green-400 hover:text-green-300 text-xs transition">
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width="16" 
    height="16" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    stroke-width="2" 
    stroke-linecap="round" 
    stroke-linejoin="round"
  >
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/>
    <line x1="12" y1="15" x2="12" y2="3"/>
    </svg>
    </button>
    </div>
  `;

  chatArea.appendChild(responseEl);

  // attach data safely
  const downloadBtn = responseEl.querySelector(".download-btn");
  if (downloadBtn) {
    downloadBtn.dataset.claims = JSON.stringify(claims);
  }
}

function renderImageResult(claims, summary) {
  const chatArea = document.getElementById("chat-area");
  const imagePreview = document.getElementById("image-preview");

  // CLEAR PREVIEW
  if (imagePreview) {
    imagePreview.innerHTML = "";
    imagePreview.style.display = "none";
  }

  // AI RESPONSE
  const responseEl = document.createElement("div");
  responseEl.className = "slide-up mb-8";

  const mainVerdict = getFinalVerdict(claims);

  responseEl.innerHTML = `
    <div class="flex items-center justify-between mb-2">
      <div class="flex items-center gap-2">
        <div class="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border border-green-400/40 bg-black">
  <img src="assets/AIImage.png" 
       alt="AI Avatar" 
       class="w-5 h-5 object-contain">
</div>
        <span class="font-semibold text-sm text-white">Image Analysis</span>
      </div>

      <span class="badge ${getBadgeClass(mainVerdict)}">
        ${getBadgeLabel(mainVerdict)}
      </span>
    </div>

    <div class="claim-card relative">
      <p class="text-xs text-gray-400 mb-2 italic">Detected: ${summary}</p>
      <p class="claim-summary text-white text-base">
        ${claims.map(c => c.summary || "").join(" ")}
      </p>

      <button class="download-btn absolute bottom-3 right-4 flex items-center gap-1 text-green-400 hover:text-green-300 text-xs transition">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </button>
    </div>
  `;

  chatArea.insertBefore(responseEl, chatArea.firstChild);

  const downloadBtn = responseEl.querySelector(".download-btn");
  if (downloadBtn) {
    downloadBtn.dataset.claims = JSON.stringify(claims);
  }
}

// ───────── MODE TOGGLE ─────────
function setMode(mode) {
  document.documentElement.setAttribute('data-mode', mode);

  document.getElementById('btn-normal').classList.toggle('active', mode === 'normal');
  document.getElementById('btn-specialised').classList.toggle('active', mode === 'specialised');

  const heading = document.getElementById('verify-heading');
  const specActions = document.getElementById('spec-actions');

  if (mode === 'specialised') {
    heading.textContent = "You are in Specialized mode: Verify your image";
    specActions.classList.remove("hidden");   // ✅ SHOW BUTTONS
  } else {
    heading.textContent = "What you want to verify today?";
    specActions.classList.add("hidden");      // ❌ HIDE BUTTONS
  }
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest(".spec-btn");
  if (!btn) return;

  // remove active from all
  document.querySelectorAll(".spec-btn").forEach(b => b.classList.remove("active"));

  // set active
  btn.classList.add("active");

  const type = btn.dataset.type;

  showTopToast(type === "news" ? "News Check selected" : "Content Check selected");

  // 👉 future: use this type in API
});

// ───────── KEYBOARD HANDLER ─────────
function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

// ───────── MOCK DATA ─────────
const mockResponses = {
  default: [
    {
      claim: "The claim you submitted",
      verdict: "partial",
      pro: 2,
      contra: 2,
      confidence: 58,
      summary: "Mixed evidence found. Some sources partially support this claim while others present contradicting information."
    }
  ]
};

const knownFacts = [
  {
    keywords: ["elon", "twitter", "ceo"],
    claims: [
      {
        claim: "The CEO of Twitter (now X) is Elon Musk",
        verdict: "true",
        pro: 6,
        contra: 0,
        confidence: 99,
        summary: "Confidence 99% — Elon Musk acquired Twitter in 2022 and became CEO."
      }
    ]
  }
];

// ───────── HELPERS ─────────
function getBadgeClass(verdict) {
  if (verdict === "true") return "badge-true";
  if (verdict === "false") return "badge-false";
  return "badge-partial";
}

function getBadgeLabel(verdict) {
  if (verdict === "true") return "Verified True";
  if (verdict === "false") return "False";
  return "Partially True";
}

function getBarClass(verdict) {
  if (verdict === "true") return "bar-true";
  if (verdict === "false") return "bar-false";
  return "bar-partial";
}

// ───────── BUILD CARD ─────────
function buildClaimCard(c, index) {
  const barStyle =
    c.verdict === "partial"
      ? "background:linear-gradient(90deg,#f59e0b,#fbbf24)"
      : "";

  return `
    <div class="claim-card ${index > 0 ? "mt-3" : ""} slide-up">
      <div class="flex items-start justify-between gap-3 mb-3">
        <span class="claim-title">Claim ${index + 1}: ${c.claim}</span>
        <span class="badge ${getBadgeClass(c.verdict)}">${getBadgeLabel(c.verdict)}</span>
      </div>

      <div class="flex gap-2 flex-wrap mb-1">
        <span class="pill-pro">Pro: ${c.pro} sources confirm</span>
        <span class="pill-contra">Contra: ${c.contra} contradictions</span>
      </div>

      <div class="confidence-bar">
        <div class="confidence-bar-fill ${getBarClass(c.verdict)}"
          style="width:${c.confidence}%;${barStyle}">
        </div>
      </div>

      <p class="claim-summary">${c.summary}</p>
    </div>
  `;
}

// ───────── ANALYSIS ─────────
function getAnalysis(text) {
  const lower = text.toLowerCase();

  for (const fact of knownFacts) {
    if (fact.keywords.every(k => lower.includes(k))) {
      return fact.claims;
    }
  }

  return mockResponses.default;
}

// ───────── FINAL VERDICT ─────────
function getFinalVerdict(claims) {
  let trueCount = 0;
  let falseCount = 0;
  let partialCount = 0;
  let unverifiableCount = 0;

  claims.forEach(c => {
    const v = (c.verdict || "").toLowerCase();

    if (v === "true") trueCount++;
    else if (v === "false") falseCount++;
    else if (v === "partial" || v === "partially true") partialCount++;
    else unverifiableCount++;
  });

  // ✅ MAJORITY DECISION (MOST IMPORTANT FIX)
  if (trueCount > falseCount && trueCount > partialCount) return "true";
  if (falseCount > trueCount && falseCount > partialCount) return "false";
  if (partialCount > trueCount && partialCount > falseCount) return "partial";

  // ✅ MIXED CASES
  if (trueCount > 0 && falseCount > 0) return "partial";

  // fallback
  return "unverifiable";
}

// ───────── SEND MESSAGE ─────────
async function sendMessage() {
  if (!currentUser) {
    showToast("You have to login first for verification");
    return;
  }

const input = document.getElementById("user-input");
  const text = input.value.trim();
  
  const isSpecial = document.documentElement.getAttribute("data-mode") === "specialised";

  // 🔥 FIX: Allow sending if there is text OR if an image is attached
  if (!text && !(isSpecial && attachedFiles.length > 0)) return;

  input.value = "";

  const chatArea = document.getElementById("chat-area");
  const emptyState = document.getElementById("empty-state");
  const resultsContainer = document.querySelector(".results-container");

  if (emptyState) emptyState.remove();

  // USER MESSAGE
  const bubble = document.createElement("div");
  bubble.className = "user-bubble slide-up mb-4";
  bubble.textContent = text;

  chatArea.prepend(bubble);
  if (resultsContainer) resultsContainer.scrollTop = 0;

  // LOADER
  const loader = document.createElement("div");
  loader.className = "slide-up";
  loader.innerHTML = `
    <div class="claim-card loading">
      <div class="dot"></div>
      <div class="dot"></div>
      <div class="dot"></div>
    </div>
  `;

  chatArea.insertBefore(loader, bubble.nextSibling);

  try {

   const isSpecial = document.documentElement.getAttribute("data-mode") === "specialised";

// ✅ FIRST HANDLE IMAGE MODE
if (isSpecial && attachedFiles.length > 0) {

  const formData = new FormData();
  formData.append("image", attachedFiles[0]);
  formData.append("userId", currentUser.uid);

  const selectedType = document.querySelector(".spec-btn.active").dataset.type;
  formData.append("type", selectedType);

  const res = await fetch("http://localhost:5000/verify-image", {
    method: "POST",
    body: formData,
  });

  const data = await res.json();
  loader.remove();

  console.log("IMAGE RESPONSE:", data);

  let claims = [];

  if (data.type === "poster") {
    claims = [{
      verdict: "unverifiable",
      summary: data.message
    }];
  }

  else if (data.type === "news") {
    claims = data.claims;
  }

  else if (data.type === "content") {
    // 🔥 FIX: Ensure structure matches what renderImageResult expects
    claims = [{
      verdict: data.result.verdict,
      summary: data.result.summary + 
        (data.result.ai_generated ? " (AI Generated)" : "")
    }];
  }

  attachedFiles = [];
  
  // 🔥 FIX: Clear the UI image preview on success
  if (imagePreview) {
    imagePreview.innerHTML = "";
    imagePreview.style.display = "none";
  }

  renderImageResult(claims, data.summary);
  return; // 🛑 VERY IMPORTANT
}

    const res = await fetch("http://localhost:5000/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        userId: currentUser.uid
      }),
    });

    const data = await res.json();
    console.log("API RESPONSE:", data);

    loader.remove();

    let claims = data?.claims || [];

   if (!claims.length) {
    showToast("⚠️ Backend failed. Check server logs.");
    return;
    }

    if (!claims.length) {
      const errorEl = document.createElement("div");
      errorEl.className = "slide-up";
      errorEl.innerHTML = `
        <div class="claim-card border-red-500/50 bg-red-500/5">
          <p class="claim-summary text-red-400">⚠️ No claims could be extracted or verified. Please try a more specific factual statement.</p>
        </div>
      `;
      chatArea.prepend(errorEl);
      return;
    }
    
    const mainVerdict = getFinalVerdict(claims);

    const responseEl = document.createElement("div");
    responseEl.className = "slide-up mb-6";

    responseEl.innerHTML = `
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border border-green-400/40 bg-black">
  <img src="assets/AIImage.png" 
       alt="AI Avatar" 
       class="w-5 h-5 object-contain">
</div>
          <span class="font-semibold text-sm text-white">AI Response</span>
        </div>

        <span class="badge ${getBadgeClass(mainVerdict)}">
          ${getBadgeLabel(mainVerdict)}
        </span>
      </div>

      <div class="claim-card relative">
        <p class="claim-summary text-white">
          ${claims.map(c => {
         return (c.summary || "").slice(0, 200);
         }).join(" ")}
        </p>

        <button class="download-btn absolute bottom-3 right-4 flex items-center gap-1 text-green-400 hover:text-green-300 text-xs transition">
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              width="16" 
              height="16" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              stroke-width="2" 
              stroke-linecap="round" 
              stroke-linejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
          </button>
      </div>
    `;

    chatArea.insertBefore(responseEl, bubble.nextSibling);

    // attach data safely
    const downloadBtn = responseEl.querySelector(".download-btn");
    downloadBtn.dataset.claims = JSON.stringify(claims);

  } catch (error) {
    loader.remove();
    console.error("Verification Request Failed:", error);

    const isSpecial = document.documentElement.getAttribute("data-mode") === "specialised";

    // 🔥 FIX: If it was an image request, show a specific image error instead of text mocks
if (isSpecial && attachedFiles.length > 0) {
      showToast("Error processing image. Check backend logs.");
      renderImageResult([{
        verdict: "unverifiable",
        summary: "Our AI servers are currently experiencing issues analyzing this image. Please try again."
      }], "Image Analysis Failed");
      
      attachedFiles = []; // Clear the file so the user can try again
      
      // 🔥 FIX: Clear the UI image preview on failure
      const imagePreviewError = document.getElementById("image-preview");
      if (imagePreviewError) {
        imagePreviewError.innerHTML = "";
        imagePreviewError.style.display = "none";
      }
      return;
    }

    // 🔥 NORMAL TEXT OFFLINE MOCKS (Only triggers if it was a text request)
    let claims = getAnalysis(text);

    if (!claims.length) {
      showToast("Error connecting to server");
      return;
    }

    const responseEl = document.createElement("div");
    responseEl.className = "slide-up mb-6";

    const mainVerdict = getFinalVerdict(claims);

    responseEl.innerHTML = `
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border border-green-400/40 bg-black">
  <img src="assets/AIImage.png" 
       alt="AI Avatar" 
       class="w-5 h-5 object-contain">
</div>
          <span class="font-semibold text-sm text-white">AI Response (Offline)</span>
        </div>

        <span class="badge ${getBadgeClass(mainVerdict)}">
          ${getBadgeLabel(mainVerdict)}
        </span>
      </div>

      <div class="claim-card relative">
        <p class="claim-summary text-white">
          ${claims.map(c => {
        return (c.summary || "").slice(0, 200);
        }).join(" ")}
        </p>
      </div>
    `;

    // Ensure it inserts correctly whether there was a user text bubble or just an image upload
    const bubble = document.querySelector(".user-bubble:first-child");
    chatArea.insertBefore(responseEl, bubble ? bubble.nextSibling : chatArea.firstChild);
  }
}


document.addEventListener("click", function (e) {
  const btn = e.target.closest(".download-btn");
  if (!btn) return;

  try {
    const claims = JSON.parse(btn.dataset.claims);
    downloadReport(claims);
  } catch (err) {
    console.error("DOWNLOAD ERROR:", err);
    showToast("Invalid report data");
  }
});

// ───────── TOAST ─────────
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");

  setTimeout(() => {
    toast.classList.add("hidden");
  }, 3000);
}

function showTopToast(message) {
  const toast = document.getElementById("toast-top");

  toast.textContent = message;
  toast.classList.remove("hidden");

  setTimeout(() => {
    toast.classList.add("hidden");
  }, 2000);
}

// ───────── DOWNLOAD REPORT ─────────
async function downloadReport(claims) {
  try {
    const res = await fetch("http://localhost:5000/generate-pdf", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ claims }),
    });

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "FaislaQ_Report.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    window.URL.revokeObjectURL(url);

  } catch (err) {
    showToast("Failed to download report");
  }
}

function downloadReportHandler(btn) {
  const claims = JSON.parse(decodeURIComponent(btn.dataset.claims));
  downloadReport(claims);
}

// ───────── VOICE INPUT (Web Speech API) ─────────
document.addEventListener("DOMContentLoaded", () => {
  // 🔥 FIX: Initialize global variable after DOM is loaded
  imagePreview = document.getElementById("image-preview");

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    console.warn("Speech Recognition not supported");

    const voiceBtn = document.getElementById("voice-btn");
    if (voiceBtn) {
      voiceBtn.disabled = true;
      voiceBtn.title = "Voice not supported";
    }
    return;
  }

  const recognition = new SpeechRecognition();
  let isListening = false;
  let finalTranscript = "";

  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  const voiceBtn = document.getElementById("voice-btn");
  const input = document.getElementById("user-input");

  if (!voiceBtn || !input) {
    console.error("Voice elements not found");
    return;
  }

  // 🎤 CLICK
  voiceBtn.addEventListener("click", () => {
  if (!isListening) {
    finalTranscript = input.value || ""; // preserve old text
    recognition.start();
  } else {
    isListening = false;   // 🔥 IMPORTANT
    recognition.stop();
    showToast("Stopped listening");
  }
});

  // 🎧 START
  recognition.onstart = () => {
  isListening = true;

  voiceBtn.classList.add("bg-green-500/20");
  voiceBtn.innerHTML = "🎙️";

  showToast("Listening...");
};

  // 📝 RESULT
  recognition.onresult = (event) => {
    let transcript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    recognition.onresult = (event) => {
  let interimTranscript = "";

  for (let i = event.resultIndex; i < event.results.length; i++) {
    const transcript = event.results[i][0].transcript;

    if (event.results[i].isFinal) {
      finalTranscript += transcript + " ";
    } else {
      interimTranscript += transcript;
    }
  }

  input.value = finalTranscript + interimTranscript;
};
  };

  // 🛑 END
  recognition.onend = () => {
  if (isListening) {
    recognition.start(); // continue listening
  } else {
    // fully stopped
    voiceBtn.classList.remove("bg-green-500/20");

    voiceBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="9" y="2" width="6" height="12" rx="3"/>
        <path d="M5 10a7 7 0 0014 0M12 19v3M8 22h8"/>
      </svg>
    `;
  }
};

  // ❌ ERROR
  recognition.onerror = (event) => {
    isListening = false;

    console.error("Speech error:", event.error);
    showToast("Mic error: " + event.error);

    voiceBtn.classList.remove("bg-green-500/20");
  };

  // ───────── IMAGE UPLOAD MODE CONTROL ─────────

const attachBtn = document.getElementById("attach-btn");
const fileInput = document.getElementById("image-upload");
const inputBox = document.getElementById("user-input");
// imagePreview is now global and initialized on DOMContentLoaded

// attachedFiles is now global at the top of the file

// 🎯 DISPLAY PREVIEW
function displayImagePreview(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const previewItem = document.createElement("div");
    previewItem.className = "preview-item slide-up";
    previewItem.innerHTML = `
      <img src="${e.target.result}" alt="Preview">
      <button class="remove-preview" title="Remove image">✕</button>
    `;

    // REMOVE ACTION
    previewItem.querySelector(".remove-preview").onclick = () => {
      attachedFiles = attachedFiles.filter(f => f !== file);
      previewItem.remove();
      if (attachedFiles.length === 0) {
        imagePreview.style.display = "none";
      }
    };

    imagePreview.appendChild(previewItem);
    imagePreview.style.display = "flex";
  };
  reader.readAsDataURL(file);
}

// 🎯 CHECK MODE
function isSpecialisedMode() {
  return document.documentElement.getAttribute("data-mode") === "specialised";
}

// 🎯 CUSTOM PRO TOAST
function showProToast() {
  const toast = document.getElementById("toast");

  toast.textContent = "⚠️ Switch to Specialized Mode to use this PRO feature";
  toast.style.background = "linear-gradient(135deg,#7f1d1d,#dc2626)";
  toast.style.color = "#fff";

  toast.classList.remove("hidden");

  setTimeout(() => {
    toast.classList.add("hidden");

    // reset back to normal toast style
    toast.style.background = "#111827";
    toast.style.color = "#34d399";
  }, 3000);
}

// 📎 ATTACH BUTTON CLICK
attachBtn.addEventListener("click", () => {
  if (!isSpecialisedMode()) {
    showProToast();
    return;
  }

  fileInput.click(); // open file picker
});

// 🖼 FILE SELECTED
fileInput.addEventListener("change", (e) => {
  if (!isSpecialisedMode()) return;

  const file = e.target.files[0];
  if (!file) return;

  attachedFiles.push(file);
  displayImagePreview(file);
  showToast("Image attached: " + file.name);

  // Clear input so same file can be selected again
  fileInput.value = "";
});

// 📋 PASTE IMAGE CONTROL
inputBox.addEventListener("paste", (e) => {
  const items = e.clipboardData.items;

  for (let item of items) {
    if (item.type.startsWith("image")) {

      if (!isSpecialisedMode()) {
        e.preventDefault();
        showProToast();
        return;
      }

      const file = item.getAsFile();
      attachedFiles.push(file);
      displayImagePreview(file);
      showToast("Image pasted successfully");
    }
  }
});

});

function speakText(text) {
  if (!window.speechSynthesis) {
    showToast("Speech not supported");
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang = "en-US";
  utterance.rate = 1;
  utterance.pitch = 1;

  speechSynthesis.cancel(); // stop previous
  speechSynthesis.speak(utterance);
}

document.addEventListener("DOMContentLoaded", () => {
  setMode("normal"); // 👈 ensures correct initial UI
});