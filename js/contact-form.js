const contactForm = document.querySelector("#contact-form");
contactForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const name = String(formData.get("name"));
  const company = String(formData.get("company") || "Não informada");
  const subject = `Solicitação de proposta — ${company}`;
  const message = [
    `Nome: ${name}`,
    `Empresa: ${company}`,
    `E-mail: ${String(formData.get("email"))}`,
    `Telefone / WhatsApp: ${String(formData.get("phone") || "Não informado")}`,
    `Serviço de interesse: ${String(formData.get("service"))}`,
    "",
    "Descrição do projeto:",
    String(formData.get("project")),
  ].join("\n");
  window.location.href =
    `mailto:nagatech3d@gmail.com?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(message)}`;
});
