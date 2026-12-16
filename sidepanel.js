const sheetUrlInput = document.getElementById("sheetUrl");
const openaiKeyInput = document.getElementById("openaiKey");
const openaiModelInput = document.getElementById("openaiModel");
const batchLimitInput = document.getElementById("batchLimit");
const pauseAfterFillInput = document.getElementById("pauseAfterFill");
const btnSave = document.getElementById("btnSave");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");
const statusBox = document.getElementById("statusBox");

function cleanAscii(val) {
  return String(val || "").replace(/[^\x21-\x7E]/g, "").trim();
}

function setRunningUI(isRunning) {
  btnStart.disabled = isRunning;
  btnStop.disabled = !isRunning;
}

chrome.storage.local.get(
  ["sheetUrl", "openaiKey", "openaiModel", "batchLimit", "pauseAfterFill", "statusText", "isRunning"],
  (data) => {
    if (data.sheetUrl) sheetUrlInput.value = cleanAscii(data.sheetUrl);
    if (data.openaiKey) openaiKeyInput.value = cleanAscii(data.openaiKey);
    openaiModelInput.value = cleanAscii(data.openaiModel) || "gpt-6-luna";
    if (data.batchLimit) batchLimitInput.value = data.batchLimit;
    if (typeof data.pauseAfterFill === "boolean") {
      pauseAfterFillInput.checked = data.pauseAfterFill;
    }
    if (data.statusText) {
      statusBox.textContent = data.statusText;
    }
    setRunningUI(Boolean(data.isRunning));
  }
);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.statusText) {
    statusBox.textContent = changes.statusText.newValue;
  }
  if (changes.isRunning) {
    setRunningUI(Boolean(changes.isRunning.newValue));
  }
});

btnSave.addEventListener("click", () => {
  const cleanSheetUrl = cleanAscii(sheetUrlInput.value);
  const cleanOpenaiKey = cleanAscii(openaiKeyInput.value);
  const cleanOpenaiModel = cleanAscii(openaiModelInput.value) || "gpt-6-luna";

  sheetUrlInput.value = cleanSheetUrl;
  openaiKeyInput.value = cleanOpenaiKey;
  openaiModelInput.value = cleanOpenaiModel;

  chrome.storage.local.set(
    {
      sheetUrl: cleanSheetUrl,
      openaiKey: cleanOpenaiKey,
      openaiModel: cleanOpenaiModel,
      batchLimit: parseInt(batchLimitInput.value, 10) || 3,
      pauseAfterFill: pauseAfterFillInput.checked
    },
    () => {
      statusBox.textContent = `✅ Configuración guardada (Modelo: ${cleanOpenaiModel}).`;
    }
  );
});

btnStart.addEventListener("click", () => {
  const sheetUrl = cleanAscii(sheetUrlInput.value);
  const openaiKey = cleanAscii(openaiKeyInput.value);
  const openaiModel = cleanAscii(openaiModelInput.value) || "gpt-6-luna";
  const batchLimit = parseInt(batchLimitInput.value, 10) || 3;
  const pauseAfterFill = pauseAfterFillInput.checked;

  sheetUrlInput.value = sheetUrl;
  openaiKeyInput.value = openaiKey;
  openaiModelInput.value = openaiModel;

  if (!sheetUrl || !openaiKey) {
    statusBox.textContent = "⚠️ Por favor ingresa la URL de Google Sheets y tu OpenAI API Key.";
    return;
  }

  chrome.storage.local.set(
    {
      sheetUrl,
      openaiKey,
      openaiModel,
      batchLimit,
      pauseAfterFill,
      isRunning: true,
      statusText: `⏳ Iniciando lote (${batchLimit} candidatos) con ${openaiModel}...`
    },
    () => {
      chrome.runtime.sendMessage({
        action: "START_BATCH",
        config: { sheetUrl, openaiKey, openaiModel, batchLimit, pauseAfterFill }
      });
    }
  );
});

btnStop.addEventListener("click", () => {
  chrome.runtime.sendMessage({ action: "STOP_BATCH" });
  statusBox.textContent = "⏹ Deteniendo proceso...";
  setRunningUI(false);
});