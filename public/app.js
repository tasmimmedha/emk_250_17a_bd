// BloodConnect BD chat client.
// Plain vanilla JS on purpose — no build step, easy to read and deploy.

const state = {
  lang: "bn",
  busy: false,
  lastMessage: "",
  lastDistrict: "",
};

const i18n = {
  bn: {
    tagline: "রক্ত, হাসপাতাল ও চিকিৎসা পথনির্দেশনা — এক জায়গায়",
    districtTitle: "জেলা নির্বাচন করুন",
    districtPlaceholder: "জেলা নির্বাচন করুন",
    inputPlaceholder: "আপনার পরিস্থিতি লিখুন…",
    send: "পাঠান",
    typing: "লিখছে…",
    error: "দুঃখিত, কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
    greeting:
      "আসসালামু আলাইকুম! আমি BloodConnect BD-এর সহায়ক 🩸\nআপনার জেলা নির্বাচন করুন এবং আপনার পরিস্থিতি লিখুন — আমি সঠিক হাসপাতাল, রক্তের ব্যাংক ও পরবর্তী ধাপ খুঁজে দেব।",
  },
  en: {
    tagline: "Blood, hospitals & treatment guidance — in one place",
    districtTitle: "Select district",
    districtPlaceholder: "Select district",
    inputPlaceholder: "Describe your situation…",
    send: "Send",
    typing: "Typing…",
    error: "Sorry, something went wrong. Please try again.",
    greeting:
      "Hello! I'm the BloodConnect BD assistant 🩸\nSelect your district and describe your situation — I'll find the right hospital, blood bank, and next step.",
  },
};

const chatEl = document.getElementById("chat");
const inputEl = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const langBtn = document.getElementById("lang-toggle");
const districtEl = document.getElementById("district-select");

// ---------- Helpers ----------

function t(key) {
  return i18n[state.lang][key];
}

function scrollToBottom() {
  chatEl.scrollTop = chatEl.scrollHeight;
}

function addBubble(text, kind) {
  const el = document.createElement("div");
  el.className = `msg ${kind}`;
  el.textContent = text;
  chatEl.appendChild(el);
  scrollToBottom();
  return el;
}

function addTyping() {
  const el = document.createElement("div");
  el.className = "msg agent typing";
  el.innerHTML = "<span></span><span></span><span></span>";
  chatEl.appendChild(el);
  scrollToBottom();
  return el;
}

function applyLanguage() {
  document.documentElement.lang = state.lang === "bn" ? "bn" : "en";
  for (const el of document.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }
  for (const el of document.querySelectorAll("[data-i18n-title]")) {
    el.title = t(el.dataset.i18nTitle);
  }
  if (districtEl.options[0]) districtEl.options[0].textContent = t("districtPlaceholder");
  langBtn.textContent = state.lang === "bn" ? "EN" : "বাং";
}

// ---------- District list (64 districts) ----------

async function loadDistricts() {
  const res = await fetch("/data/districts.json");
  const data = await res.json();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = t("districtPlaceholder");
  districtEl.appendChild(placeholder);
  for (const d of data.districts) {
    const opt = document.createElement("option");
    opt.value = d.name;
    opt.textContent = state.lang === "bn" ? d.name_bn : d.name;
    districtEl.appendChild(opt);
  }
}

// ---------- Chat ----------

async function send() {
  const message = inputEl.value.trim();
  if (!message || state.busy) return;

  state.busy = true;
  state.lastMessage = message;
  state.lastDistrict = districtEl.value;
  inputEl.value = "";
  sendBtn.disabled = true;

  addBubble(message, "user");
  const typing = addTyping();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        district: state.lastDistrict,
        language: state.lang,
      }),
    });
    const data = await res.json();

    typing.remove();
    if (res.ok && data.reply) {
      addBubble(data.reply, "agent");
    } else {
      const errorBubble = addBubble(data.error || t("error"), "error");
      const retryBtn = document.createElement("button");
      retryBtn.className = "retry";
      retryBtn.textContent = t("send");
      retryBtn.addEventListener("click", () => {
        errorBubble.remove();
        inputEl.value = state.lastMessage;
        districtEl.value = state.lastDistrict;
        send();
      });
      errorBubble.appendChild(retryBtn);
    }
  } catch (err) {
    typing.remove();
    const errorBubble = addBubble(t("error"), "error");
    const retryBtn = document.createElement("button");
    retryBtn.className = "retry";
    retryBtn.textContent = t("send");
    retryBtn.addEventListener("click", () => {
      errorBubble.remove();
      inputEl.value = state.lastMessage;
      districtEl.value = state.lastDistrict;
      send();
    });
    errorBubble.appendChild(retryBtn);
  } finally {
    state.busy = false;
    sendBtn.disabled = false;
    inputEl.focus();
  }
}

// ---------- Wire up ----------

sendBtn.addEventListener("click", send);
inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") send();
});

langBtn.addEventListener("click", () => {
  state.lang = state.lang === "bn" ? "en" : "bn";
  applyLanguage();
  // Re-render district names in the new language.
  const current = districtEl.value;
  districtEl.innerHTML = "";
  loadDistricts().then(() => {
    districtEl.value = current;
  });
});

// Start.
addBubble(t("greeting"), "agent");
applyLanguage();
loadDistricts().catch(() => {
  /* district list is optional — the model can still ask for it */
});
inputEl.focus();
