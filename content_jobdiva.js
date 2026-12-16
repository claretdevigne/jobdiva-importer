window.__openNewCandidatePage = function () {
  const iconBoxes = Array.from(document.querySelectorAll("li.iconBox"));
  const newCandBox = iconBoxes.find(
    (li) => (li.innerText || "").trim().toLowerCase() === "new candidate"
  );

  if (newCandBox) {
    newCandBox.click();
    return { clicked: true };
  }
  return { clicked: false };
};

window.__fillJobDivaForm = async function (candidate) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function simulateFullClick(el, shouldScroll = true) {
    if (!el) return;
    if (shouldScroll) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
    }
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    ["pointerdown", "mousedown", "mouseup", "click"].forEach((evt) => {
      el.dispatchEvent(
        new MouseEvent(evt, {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: x,
          clientY: y
        })
      );
    });
  }

  function clickActionButtonWithCoords(btn) {
    if (!btn) return false;
    const rect = btn.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hitTarget = document.elementFromPoint(x, y) || btn.querySelector("p, span") || btn;

    btn.focus();
    ["pointerdown", "mousedown", "mouseup", "click"].forEach((evt) => {
      hitTarget.dispatchEvent(
        new MouseEvent(evt, {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: x,
          clientY: y
        })
      );
    });
    btn.click();
    return true;
  }

  function setJDInputValue(el, value) {
    if (!el || value === undefined || value === null || String(value).trim() === "") return false;
    const cleanVal = String(value).trim();
    el.focus();
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) {
      setter.call(el, cleanVal);
    } else {
      el.value = cleanVal;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
    el.blur();
    return true;
  }

  function findJDLabel(labelText, requireAsterisk = false) {
    const target = labelText.toLowerCase().trim();
    const labels = Array.from(document.querySelectorAll("label.JD-label"));

    return labels.find((lbl) => {
      const hasAsterisk = lbl.innerText.includes("*");
      if (requireAsterisk && !hasAsterisk) return false;
      const clean = lbl.innerText.replace(/\*/g, "").replace(/:/g, "").trim().toLowerCase();
      return clean === target;
    });
  }

  function getFieldByLabel(labelText, requireAsterisk = false) {
    const lbl = findJDLabel(labelText, requireAsterisk);
    const container = lbl?.parentElement?.nextElementSibling;
    return container?.querySelector("input.JD-baseinput, textarea.JD-textarea");
  }

  function getDropdownButtonByLabel(labelText, requireAsterisk = false) {
    const lbl = findJDLabel(labelText, requireAsterisk);
    return lbl?.parentElement?.nextElementSibling?.querySelector(".JD-select button");
  }

  function setTextByLabel(labelText, value, requireAsterisk = true) {
    const field = getFieldByLabel(labelText, requireAsterisk);
    return setJDInputValue(field, value);
  }

  async function selectIgsYes() {
    const btn = getDropdownButtonByLabel("IGS Candidate?", false);
    if (!btn) return false;

    if ((btn.innerText || "").trim().toLowerCase().includes("yes")) {
      return true;
    }

    btn.focus();
    simulateFullClick(btn, true);
    await sleep(600);

    const activeTarget = document.activeElement || btn;
    activeTarget.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", keyCode: 40, which: 40, bubbles: true })
    );
    await sleep(200);
    activeTarget.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
    );
    await sleep(350);

    if ((btn.innerText || "").trim().toLowerCase().includes("yes")) {
      return true;
    }

    const poppers = Array.from(document.querySelectorAll(".MuiPopper-root")).filter(
      (p) => p.offsetParent !== null && p.innerText.trim().length > 0
    );
    const popper = poppers[poppers.length - 1];
    if (popper) {
      const yesEl = Array.from(popper.querySelectorAll("*")).find(
        (el) => el.children.length === 0 && el.innerText.trim().toLowerCase() === "yes"
      );
      if (yesEl) {
        simulateFullClick(yesEl.parentElement || yesEl, false);
        await sleep(350);
      }
    }

    return (btn.innerText || "").trim().toLowerCase().includes("yes");
  }

  async function selectFromButton(btn, optionText, exactOnly = false) {
    if (!btn || !optionText) return false;

    const target = optionText.toLowerCase().trim();
    if ((btn.innerText || "").trim().toLowerCase() === target) {
      return true;
    }

    simulateFullClick(btn, true);
    await sleep(750);

    const poppers = Array.from(document.querySelectorAll(".MuiPopper-root")).filter(
      (p) => p.offsetParent !== null && p.innerText.trim().length > 0
    );
    const popper = poppers[poppers.length - 1];

    if (!popper) {
      return false;
    }

    let items = Array.from(popper.querySelectorAll("li, [role='option'], button")).filter((el) => {
      const txt = (el.innerText || "").trim();
      return txt.length > 0 && txt.length < 80 && txt !== "-------------";
    });

    if (items.length === 0) {
      items = Array.from(popper.querySelectorAll("div, span, p")).filter((el) => {
        if (el.children.length > 2) return false;
        const txt = (el.innerText || "").trim();
        return txt.length > 0 && txt.length < 80 && txt !== "-------------";
      });
    }

    let match = items.find((el) => el.innerText.trim().toLowerCase() === target);
    if (!match && !exactOnly) {
      match = items.find((el) => {
        const txt = el.innerText.trim().toLowerCase();
        return txt.includes(target) || target.includes(txt);
      });
    }

    if (match) {
      simulateFullClick(match, false);
      await sleep(400);
      return (btn.innerText || "").trim().toLowerCase().includes(target);
    }

    simulateFullClick(btn, false);
    return false;
  }

  async function pickMuiDropdown(labelText, optionText, requireAsterisk = true, exactOnly = false) {
    const btn = getDropdownButtonByLabel(labelText, requireAsterisk);
    return await selectFromButton(btn, optionText, exactOnly);
  }

  async function pickStateWithFallback(stateText) {
    const btn = getDropdownButtonByLabel("State", true);
    if (!btn) return false;

    if (stateText) {
      const matched = await selectFromButton(btn, stateText, false);
      if (matched && (btn.innerText || "").trim().length > 0) return true;
    }

    btn.focus();
    simulateFullClick(btn, true);
    await sleep(750);

    const poppers = Array.from(document.querySelectorAll(".MuiPopper-root")).filter(
      (p) => p.offsetParent !== null && p.innerText.trim().length > 0
    );
    const popper = poppers[poppers.length - 1];
    if (popper) {
      const firstValid = Array.from(popper.querySelectorAll("li, [role='option'], div, span, p")).find((el) => {
        if (el.children.length > 2) return false;
        const txt = (el.innerText || "").trim();
        return txt.length > 1 && txt.length < 60 && !txt.startsWith("---");
      });
      if (firstValid) {
        simulateFullClick(firstValid, false);
        await sleep(400);
        return (btn.innerText || "").trim().length > 0;
      }
    }

    return false;
  }

  async function ensureQualificationsOpen() {
    const igsLbl = findJDLabel("IGS Candidate?", false);
    if (igsLbl && igsLbl.offsetParent !== null) return true;

    const collapseTitles = Array.from(document.querySelectorAll(".JD-collapse__title"));
    const qualTitle = collapseTitles.find((el) =>
      (el.innerText || "").trim().toUpperCase().includes("QUALIFICATIONS")
    );

    if (qualTitle) {
      const clickable =
        qualTitle.querySelector("[style*='cursor:pointer'], [style*='cursor: pointer']") || qualTitle;
      simulateFullClick(clickable, true);
      for (let i = 0; i < 14; i++) {
        await sleep(250);
        const lblCheck = findJDLabel("IGS Candidate?", false);
        if (lblCheck && lblCheck.offsetParent !== null) return true;
      }
    }
    const finalCheck = findJDLabel("IGS Candidate?", false);
    return Boolean(finalCheck && finalCheck.offsetParent !== null);
  }

  // Auditoría completa de todos los campos obligatorios antes de guardar
  async function verifyAndRepairAllFields() {
    const safeCountry = candidate.country || "United States";
    const safeCity = candidate.city || "Miami";
    const safeZip = candidate.zipCode || "1000";

    // 1. Verificar desplegables obligatorios
    const resumeBtn = getDropdownButtonByLabel("Resume Source", true);
    if (resumeBtn && !(resumeBtn.innerText || "").trim()) {
      await pickMuiDropdown("Resume Source", "LinkedIn", true, false);
    }

    const countryBtn = getDropdownButtonByLabel("Country", true);
    if (countryBtn && !(countryBtn.innerText || "").trim()) {
      await pickMuiDropdown("Country", safeCountry, true, false);
      await sleep(1000);
    }

    const stateBtn = getDropdownButtonByLabel("State", true);
    if (stateBtn && !(stateBtn.innerText || "").trim()) {
      await pickStateWithFallback(candidate.state);
      await sleep(400);
    }

    // 2. Verificar inputs de texto obligatorios (incluyendo Zip Code * y City *)
    const requiredTextChecks = [
      { label: "First Name", fallback: candidate.firstName },
      { label: "Last Name", fallback: candidate.lastName },
      { label: "Email", fallback: candidate.email },
      { label: "City", fallback: safeCity },
      { label: "Zip Code", fallback: safeZip }
    ];

    for (const item of requiredTextChecks) {
      const field = getFieldByLabel(item.label, true);
      if (field) {
        if (!field.value || !field.value.trim()) {
          setJDInputValue(field, item.fallback);
          await sleep(150);
        }
        // Disparar blur/change real para que React actualice el estado del campo
        field.focus();
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
        await sleep(60);
        field.blur();
      }
    }

    await sleep(300);

    // 3. Comprobar qué campos siguen vacíos tras la reparación
    const missing = [];
    if (!(getDropdownButtonByLabel("Resume Source", true)?.innerText || "").trim()) missing.push("Resume Source");
    if (!(getDropdownButtonByLabel("Country", true)?.innerText || "").trim()) missing.push("Country");
    if (!(getFieldByLabel("First Name", true)?.value || "").trim()) missing.push("First Name");
    if (!(getFieldByLabel("Last Name", true)?.value || "").trim()) missing.push("Last Name");
    if (!(getFieldByLabel("Email", true)?.value || "").trim()) missing.push("Email");
    if (!(getFieldByLabel("City", true)?.value || "").trim()) missing.push("City");
    if (!(getDropdownButtonByLabel("State", true)?.innerText || "").trim()) missing.push("State");
    if (!(getFieldByLabel("Zip Code", true)?.value || "").trim()) missing.push("Zip Code");

    // 4. Detectar mensajes rojos de validación en pantalla
    const visibleErrors = Array.from(document.querySelectorAll("p, span, div"))
      .filter((el) => {
        if (el.offsetParent === null || el.children.length > 0) return false;
        const t = (el.innerText || "").trim().toLowerCase();
        return t === "this field is required" || t.includes("invalid email") || t.includes("invalid zip");
      })
      .map((el) => el.innerText.trim());

    return {
      ok: missing.length === 0 && visibleErrors.length === 0,
      missing,
      visibleErrors
    };
  }

  try {
    const firstNameLabel = findJDLabel("First Name", true);
    if (!firstNameLabel) {
      return { foundInThisFrame: false };
    }

    let filledCount = 0;

    // 1. BASIC INFO
    if (await pickMuiDropdown("Resume Source", "LinkedIn", true, false)) filledCount++;

    if (await pickMuiDropdown("Country", candidate.country || "United States", true, false)) {
      filledCount++;
      await sleep(1200);
    }

    if (setTextByLabel("First Name", candidate.firstName, true)) filledCount++;
    if (setTextByLabel("Last Name", candidate.lastName, true)) filledCount++;
    if (setTextByLabel("Email", candidate.email, true)) filledCount++;
    if (setTextByLabel("Cell Phone", candidate.phone, false)) filledCount++;

    // Orden estricto en ubicación: primero State *, luego City * y al final Zip Code *
    if (await pickStateWithFallback(candidate.state)) {
      filledCount++;
      await sleep(400);
    }
    if (setTextByLabel("City", candidate.city || "Miami", true)) filledCount++;
    if (setTextByLabel("Zip Code", candidate.zipCode || "1000", true)) filledCount++;

    // 2. SOCIAL NETWORKS
    if (candidate.linkedinUrl) {
      setTextByLabel("LinkedIn", candidate.linkedinUrl, false);
    }

    // 3. WORK EXPERIENCE
    if (setTextByLabel("Job Title", candidate.jobTitle, false)) filledCount++;
    if (setTextByLabel("Company", candidate.company, false)) filledCount++;
    setTextByLabel("Role / Responsibilities", candidate.summary, false);

    const dateRangeLbl = findJDLabel("Date Range", false);
    const dateSelectBtns = Array.from(
      dateRangeLbl?.parentElement?.nextElementSibling?.querySelectorAll(".JD-select button") || []
    );
    if (dateSelectBtns.length >= 4) {
      if (candidate.startMonth && (await selectFromButton(dateSelectBtns[0], candidate.startMonth, true))) filledCount++;
      if (candidate.startYear && (await selectFromButton(dateSelectBtns[1], candidate.startYear, true))) filledCount++;
      if (candidate.endMonth && (await selectFromButton(dateSelectBtns[2], candidate.endMonth, true))) filledCount++;
      if (candidate.endYear && (await selectFromButton(dateSelectBtns[3], candidate.endYear, true))) filledCount++;
    }

    // 4. QUALIFICATIONS -> IGS Candidate? = Yes y Recruiter = Alyn Casaos
    let igsOk = false;
    let recruiterOk = false;

    if (await ensureQualificationsOpen()) {
      await sleep(350);
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!igsOk) {
          igsOk = await selectIgsYes();
          if (igsOk) filledCount++;
        }
        if (!recruiterOk) {
          recruiterOk = await pickMuiDropdown("Recruiter", "Alyn Casaos", false, false);
          if (recruiterOk) filledCount++;
        }
        if (igsOk && recruiterOk) break;
        await sleep(400);
      }
    }

    if (!igsOk || !recruiterOk) {
      return {
        foundInThisFrame: true,
        ok: false,
        error: `No se pudo fijar Qualifications (IGS=${igsOk}, Recruiter=${recruiterOk}).`
      };
    }

    // 5. AUDITORÍA COMPLETA: Verifica y repara cualquier campo vacío (incluido Zip Code *) antes de guardar
    const audit = await verifyAndRepairAllFields();
    if (!audit.ok) {
      return {
        foundInThisFrame: true,
        ok: false,
        error: `Faltan campos obligatorios antes de guardar: [${audit.missing.join(", ")}] ${audit.visibleErrors.join(" | ")}`
      };
    }

    // 6. Hacer clic con coordenadas reales en "Create and Add Another"
    window.scrollTo({ top: 0, behavior: "instant" });
    await sleep(500);

    const visibleButtons = Array.from(document.querySelectorAll("button")).filter(
      (b) => b.offsetParent !== null
    );
    const saveBtn =
      visibleButtons.find((b) => (b.innerText || "").trim() === "Create and Add Another") ||
      visibleButtons.find((b) => (b.innerText || "").trim() === "Create New Candidate");

    if (!saveBtn) {
      return {
        foundInThisFrame: true,
        ok: false,
        error: "No se encontró el botón visible 'Create and Add Another'."
      };
    }

    const clickedButtonName = (saveBtn.innerText || "").trim();
    clickActionButtonWithCoords(saveBtn);
    await sleep(3000);

    return { foundInThisFrame: true, ok: true, filledCount, clickedButtonName };
  } catch (err) {
    return { foundInThisFrame: true, ok: false, error: err.message };
  }
};