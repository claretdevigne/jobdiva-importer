(function injectAddToJDButton() {
  if (document.getElementById("jd-quick-import-btn")) return;

  const btn = document.createElement("button");
  btn.id = "jd-quick-import-btn";
  btn.type = "button";
  btn.innerHTML = `<span style="color:#f59819;font-weight:800;">J</span><span style="color:#33a7db;font-weight:800;">D</span> &nbsp;Agregar a JD`;

  Object.assign(btn.style, {
    position: "fixed",
    bottom: "80px",
    right: "24px",
    zIndex: "999999",
    padding: "10px 16px",
    borderRadius: "999px",
    border: "2px solid #33a7db",
    background: "#0f172a",
    color: "#f8fafc",
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
    boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
    transition: "transform 0.15s ease, opacity 0.15s ease"
  });

  btn.addEventListener("mouseenter", () => {
    btn.style.transform = "translateY(-2px)";
  });
  btn.addEventListener("mouseleave", () => {
    btn.style.transform = "translateY(0)";
  });

  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.style.opacity = "0.75";
    btn.textContent = "⏳ Enviando a JobDiva...";

    chrome.runtime.sendMessage(
      {
        action: "IMPORT_SINGLE_PROFILE",
        url: window.location.href
      },
      (resp) => {
        if (resp && resp.started) {
          btn.textContent = "✅ En proceso (ver panel JD)";
        } else {
          btn.textContent = "⚠️ Configura la extensión primero";
        }
        setTimeout(() => {
          btn.disabled = false;
          btn.style.opacity = "1";
          btn.innerHTML = `<span style="color:#f59819;font-weight:800;">J</span><span style="color:#33a7db;font-weight:800;">D</span> &nbsp;Agregar a JD`;
        }, 4000);
      }
    );
  });

  document.body.appendChild(btn);
})();