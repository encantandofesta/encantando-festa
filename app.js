
// ENCANTANDO FESTA
// Registro de visitas da loja

async function registrarVisitaLoja() {
  try {
    const { error } = await supabaseClient
      .from("visitas_loja")
      .insert([{ pagina: "loja" }]);

    if (error) {
      console.warn(
        "Não foi possível registrar a visita:",
        error.message
      );
    }
  } catch (erro) {
    console.warn("Erro ao registrar visita:", erro);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  registrarVisitaLoja();
});
