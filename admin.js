// NAVEGAÇÃO DO PAINEL

function mostrarSecaoAdmin(id) {
  const secoes = [
    "inicio-admin",
    "produtos-admin",
    "temas-admin",
    "orcamento-admin",
    "pedidos-admin",
    "clientes-admin",
    "financeiro-admin",
    "relatorios-admin",
    "visitas-admin"
  ];

  secoes.forEach(secao => {
    const elementoSecao = document.getElementById(secao);

    if (elementoSecao) {
      elementoSecao.hidden = secao !== id;
    }
  });

  document.querySelectorAll(".menu a").forEach(link => {
    link.style.fontWeight =
      link.getAttribute("href") === `#${id}` ? "bold" : "normal";
  });

  if (id === "orcamento-admin") {
    carregarProdutosOrcamento();
    atualizarOrcamento();
  }
}

document.querySelectorAll(".menu a").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();

    const id = link.getAttribute("href").replace("#", "");

    mostrarSecaoAdmin(id);
    history.replaceState(null, "", `#${id}`);
  });
});
