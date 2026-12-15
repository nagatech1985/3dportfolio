
export async function onRequestPost({ request }) {
  try {
    const formData = await request.formData();

    // Proteção simples contra envios automatizados
    const website = String(formData.get("website") || "").trim();

    if (website) {
      return Response.json({ success: true });
    }

    // Captura dos campos
    const name = String(formData.get("name") || "").trim();
    const company = String(formData.get("company") || "Não informada").trim();
    const email = String(formData.get("email") || "").trim();
    const phone = String(formData.get("phone") || "Não informado").trim();
    const service = String(formData.get("service") || "").trim();
    const project = String(formData.get("project") || "").trim();

    // Validação dos campos obrigatórios
    if (!name || !email || !service || !project) {
      return Response.json(
        {
          success: false,
          message: "Preencha todos os campos obrigatórios."
        },
        { status: 400 }
      );
    }

    // Validação básica do e-mail
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        {
          success: false,
          message: "Informe um endereço de e-mail válido."
        },
        { status: 400 }
      );
    }

    // Dados organizados para processamento
    const submission = {
      name,
      company,
      email,
      phone,
      service,
      project,
      receivedAt: new Date().toISOString()
    };

    console.log("Solicitação recebida:", submission);

    return Response.json({
      success: true,
      message: "Solicitação recebida com sucesso."
    });

  } catch (error) {
    console.error("Erro no formulário:", error);

    return Response.json(
      {
        success: false,
        message: "Não foi possível processar sua solicitação."
      },
      { status: 500 }
    );
  }
}
