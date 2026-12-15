
import staticFormsPlugin from "@cloudflare/pages-plugin-static-forms";

function getField(formData, name, fallback = "") {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : fallback;
}

export const onRequest = staticFormsPlugin({
  respondWith: ({ formData, name: formName }) => {
    if (formName !== "contact") {
      return Response.json(
        { success: false, message: "Formulário não reconhecido." },
        { status: 400 },
      );
    }

    if (getField(formData, "website")) {
      return Response.json({
        success: true,
        message: "Solicitação recebida com sucesso.",
      });
    }

    const name = getField(formData, "name");
    const email = getField(formData, "email");
    const service = getField(formData, "service");
    const project = getField(formData, "project");

    if (!name || !email || !service || !project) {
      return Response.json(
        {
          success: false,
          message: "Preencha todos os campos obrigatórios.",
        },
        { status: 400 },
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        {
          success: false,
          message: "Informe um endereço de e-mail válido.",
        },
        { status: 400 },
      );
    }

    return Response.json({
      success: true,
      message: "Solicitação recebida com sucesso.",
    });
  },
});
