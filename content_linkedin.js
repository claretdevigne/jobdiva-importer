(async function extractLinkedInProfile() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  try {
    // 1. Esperar a que cargue la cabecera (el h2 de verificación o el h1 del perfil)
    let nameEl = null;
    for (let i = 0; i < 15; i++) {
      nameEl =
        document.querySelector('a[componentkey^="ProfileVerificationTriggerRef-"] h2') ||
        document.querySelector("main h1, main h2");
      if (nameEl && nameEl.innerText.trim().length > 1) break;
      await sleep(500);
    }

    // Obtener el bloque exacto de la cabecera (donde está nombre, titular, ubicación e Información de contacto)
    const contactLink = Array.from(document.querySelectorAll("a")).find((a) =>
      (a.getAttribute("href") || "").toLowerCase().includes("/overlay/contact-info/")
    );

    const topCardContainer =
      contactLink?.closest('div[class]')?.parentElement?.parentElement?.parentElement ||
      nameEl?.closest("section") ||
      document.querySelector("main");

    const profileHeaderText = (topCardContainer?.innerText || document.body.innerText).slice(0, 1200);

    // 2. Abrir "Información de contacto" con .click() nativo y leer [data-testid="dialog-content"]
    let contactModalText = "";
    if (contactLink) {
      contactLink.click();

      for (let i = 0; i < 16; i++) {
        await sleep(250);
        const dialogContent =
          document.querySelector('[data-testid="dialog-content"]') ||
          document.querySelector('[data-sdui-screen*="ProfileContactDetailsOverlay"]');

        if (dialogContent && dialogContent.innerText.trim().length > 15) {
          const links = Array.from(dialogContent.querySelectorAll("a"))
            .map((a) => `${a.innerText.trim()} (${a.href})`)
            .join("\n");

          contactModalText = `${dialogContent.innerText.trim()}\n\nENLACES EN CONTACTO:\n${links}`;

          // Cerrar el diálogo con Escape
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true })
          );
          await sleep(350);
          break;
        }
      }
    }

    // 3. Hacer scroll progresivo para que LinkedIn renderice [data-testid^="profile_ExperienceTopLevelSection_"]
    const allDivs = Array.from(document.querySelectorAll("main, div, section"));
    const scrollableElements = allDivs.filter((el) => {
      const style = window.getComputedStyle(el);
      return (
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight + 100
      );
    });

    for (const y of [600, 1200, 1800, 2400]) {
      window.scrollTo({ top: y, behavior: "instant" });
      document.documentElement.scrollTop = y;
      document.body.scrollTop = y;
      for (const el of scrollableElements) el.scrollTop = y;
      await sleep(500);

      // Si ya se montó el contenedor de Experiencia, podemos parar el scroll
      if (document.querySelector('[data-testid^="profile_ExperienceTopLevelSection_"]')) {
        break;
      }
    }

    window.scrollTo({ top: 0, behavior: "instant" });
    for (const el of scrollableElements) el.scrollTop = 0;
    await sleep(300);

    // 4. Extraer el bloque exacto de Experiencia usando data-testid
    const expContainer =
      document.querySelector('[data-testid^="profile_ExperienceTopLevelSection_"]') ||
      document.querySelector('h2[componentkey*="Experience"]')?.parentElement?.parentElement;

    const experienceText = expContainer
      ? expContainer.innerText.trim().slice(0, 3000)
      : (document.querySelector("main")?.innerText || "").slice(0, 5000);

    return {
      ok: true,
      url: window.location.href,
      headerText: profileHeaderText,
      experienceText,
      contactText: contactModalText
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
})();