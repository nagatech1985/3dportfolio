const contactForm = document.querySelector("#contact-form");
const contactStatus = document.querySelector("#contact-status");
const submitButton = contactForm?.querySelector('button[type="submit"]');

contactForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!contactStatus) {
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
  }
  contactStatus.dataset.state = "pending";
  contactStatus.textContent = "Enviando sua solicitação...";

  try {
    const response = await fetch(window.location.href, {
      method: "POST",
      body: new FormData(contactForm),
      headers: { Accept: "application/json" },
    });
    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Não foi possível enviar sua solicitação.");
    }

    contactForm.reset();
    contactStatus.dataset.state = "success";
    contactStatus.textContent = result.message;
  } catch (error) {
    console.error("Erro ao enviar o formulário de contato:", error);
    contactStatus.dataset.state = "error";
    contactStatus.textContent =
      error instanceof Error
        ? error.message
        : "Não foi possível enviar sua solicitação. Tente novamente.";
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
    }
  }
});
