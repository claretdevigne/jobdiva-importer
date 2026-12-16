const sheetUrlInput = document.getElementById("sheetUrl");
const openaiKeyInput = document.getElementById("openaiKey");
const batchLimitInput = document.getElementById("batchLimit");
const pauseAfterFillInput = document.getElementById("pauseAfterFill");
const btnSave = document.getElementById("btnSave");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");
const statusBox = document.getElementById("statusBox");

chrome.storage.local.get(
  ["sheetUrl", "openaiKey", "batchLimit", "pauseAfterFill", "isRunning", "statusText"],
  (res) => {
    if (res.sheetUrl) sheetUrlInput.value = res.sheetUrl;
    if (res.openaiKey) openaiKeyInput.value = res.openaiKey;
    if (res.batchLimit) batchLimitInput.value = res.batchLimit;
    if (typeof res.pauseAfterFill === "boolean") pauseAfterFillInput.checked = res.pauseAfterFill;
    if (res.statusText) statusBox.textContent = res.statusText;
    updateButtons(Boolean(res.isRunning));
  }
);

function updateButtons(running) {
  btnStart.disabled = running;
  btnStop.disabled = !running;
}

function saveConfig(showFeedback = false) {
  const config = {
    sheetUrl: sheetUrlInput.value.trim(),
    openaiKey: openaiKeyInput.value.trim(),
    batchLimit: parseInt(batchLimitInput.value, 10) || 20,
    pauseAfterFill: pauseAfterFillInput.checked
  };

  chrome.storage.local.set(config, () => {
    if (showFeedback) {
      statusBox.textContent = "✅ Configuración guardada correctamente.";
    }
  });

  return config;
}

sheetUrlInput.addEventListener("input", () => saveConfig(false));
openaiKeyInput.addEventListener("input", () => saveConfig(false));
batchLimitInput.addEventListener("input", () => saveConfig(false));
pauseAfterFillInput.addEventListener("change", () => saveConfig(false));

btnSave.addEventListener("click", () => saveConfig(true));

btnStart.addEventListener("click", () => {
  const config = saveConfig(false);

  if (!config.sheetUrl || !config.openaiKey) {
    statusBox.textContent = "❌ Error: Debes ingresar la URL del Script y tu OpenAI API Key.";
    return;
  }

  chrome.runtime.sendMessage({
    action: "START_BATCH",
    config
  });
  updateButtons(true);
});

btnStop.addEventListener("click", () => {
  chrome.runtime.sendMessage({ action: "STOP_BATCH" });
  updateButtons(false);
  statusBox.textContent = "⏹ Proceso detenido por el usuario.";
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.statusText) {
    statusBox.textContent = changes.statusText.newValue;
  }
  if (changes.isRunning) {
    updateButtons(changes.isRunning.newValue);
  }
});