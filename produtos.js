
// ENCANTANDO FESTA
// Vitrine, detalhes dos produtos e escolha de quantidade

let produtos = [];
let categoriaSelecionada = "Todos";

document.addEventListener("DOMContentLoaded", () => {
  carregarProdutos();
});

function escaparTexto(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[caractere]);
}

function dinheiroProduto(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

async function carregarProdutos() {
  const vitrine = document.getElementById("lista-produtos");

  if (vitrine) {
    vitrine.innerHTML = "<p>Carregando produtos...</p>";
  }

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .eq("ativo", true)
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar produtos:", error);

    if (vitrine) {
      vitrine.innerHTML = "<p>Não foi possível carregar os produtos.</p>";
    }
    return;
  }

  produtos = data || [];

  carregarFiltros();
  mostrarProdutos();
}

function carregarFiltros() {
  const area = document.getElementById("filtros-categorias");
  if (!area) return;

  const categorias = [
    "Todos",
    ...new Set(produtos.map(p => p.categoria).filter(Boolean))
  ];

  area.innerHTML = categorias.map(categoria => `
    <button
      class="filtro-btn ${categoria === categoriaSelecionada ? "ativo" : ""}"
      data-categoria="${escaparTexto(categoria)}"
      type="button">
      ${escaparTexto(categoria)}
    </button>
  `).join("");

  area.querySelectorAll("button").forEach(botao => {
    botao.addEventListener("click", () => {
      categoriaSelecionada = botao.dataset.categoria;
      carregarFiltros();
      mostrarProdutos();
    });
  });
}

function mostrarProdutos() {
  const vitrine = document.getElementById("lista-produtos");
  if (!vitrine) return;

  const lista = categoriaSelecionada === "Todos"
    ? produtos
    : produtos.filter(p => p.categoria === categoriaSelecionada);

  if (!lista.length) {
    vitrine.innerHTML = "<p>Nenhum produto encontrado.</p>";
    return;
  }

  vitrine.innerHTML = lista.map(produto => `
    <article class="produto">
      <button
        type="button"
        class="produto-foto-btn"
        data-detalhe="${produto.id}"
        aria-label="Ver detalhes de ${escaparTexto(produto.nome)}"
        style="border:0;background:none;padding:0;width:100%;cursor:pointer">

        <img
          class="produto-imagem"
          src="${escaparTexto(produto.imagem || "")}"
          alt="${escaparTexto(produto.nome)}"
          style="cursor:pointer">
      </button>

      <h3>${escaparTexto(produto.nome)}</h3>

      <p>${escaparTexto(produto.descricao || "")}</p>

      <strong>${dinheiroProduto(produto.preco)}</strong>

      <button
        type="button"
        class="botao"
        data-detalhe="${produto.id}">
        Ver detalhes e escolher quantidade
      </button>
    </article>
  `).join("");

  vitrine.querySelectorAll("[data-detalhe]").forEach(botao => {
    botao.addEventListener("click", () => {
      abrirDetalhesProduto(botao.dataset.detalhe);
    });
  });
}

function abrirDetalhesProduto(id) {
  const produto = produtos.find(p => String(p.id) === String(id));
  if (!produto) return;

  fecharDetalhesProduto();

  const modal = document.createElement("div");
  modal.id = "modal-detalhes-produto";

  modal.style.cssText = `
    position:fixed;
    inset:0;
    background:rgba(0,0,0,.65);
    z-index:9999;
    display:flex;
    align-items:center;
    justify-content:center;
    padding:15px;
    overflow-y:auto;
  `;

  modal.innerHTML = `
    <div style="
      background:white;
      border-radius:16px;
      padding:20px;
      width:100%;
      max-width:450px;
      max-height:90vh;
      overflow-y:auto;
      position:relative;
      text-align:center;
    ">
      <button
        type="button"
        id="fechar-modal-produto"
        aria-label="Fechar"
        style="
          position:absolute;
          right:12px;
          top:8px;
          border:0;
          background:none;
          font-size:28px;
          cursor:pointer;
        ">×</button>

      <img
        src="${escaparTexto(produto.imagem || "")}"
        alt="${escaparTexto(produto.nome)}"
        style="
          width:100%;
          max-height:280px;
          object-fit:contain;
          border-radius:12px;
          margin-top:20px;
        ">

      <h2>${escaparTexto(produto.nome)}</h2>

      <p>${escaparTexto(produto.descricao || "")}</p>

      <strong style="font-size:22px;color:#c76ba8">
        ${dinheiroProduto(produto.preco)}
      </strong>

      <div style="margin:20px 0">
        <label for="quantidade-produto">
          **Escolha a quantidade:**
        </label>

        <div style="
          display:flex;
          justify-content:center;
          align-items:center;
          gap:15px;
          margin-top:12px;
        ">
          <button type="button" id="diminuir-quantidade"
            class="botao">−</button>

          <input
            id="quantidade-produto"
            type="number"
            min="1"
            step="1"
            value="1"
            style="
              width:75px;
              padding:10px;
              text-align:center;
              font-size:18px;
            ">

          <button type="button" id="aumentar-quantidade"
            class="botao">+</button>
        </div>
      </div>

      <p>
        Subtotal:
        <strong id="subtotal-produto">
          ${dinheiroProduto(produto.preco)}
        </strong>
      </p>

      <button
        type="button"
        id="adicionar-produto-modal"
        class="botao botao-whatsapp"
        style="width:100%">
        Adicionar ao carrinho 🎀
      </button>
    </div>
  `;

  document.body.appendChild(modal);

  const campoQuantidade = modal.querySelector("#quantidade-produto");
  const subtotal = modal.querySelector("#subtotal-produto");

  function atualizarSubtotal() {
    let quantidade = parseInt(campoQuantidade.value, 10);

    if (!Number.isInteger(quantidade) || quantidade < 1) {
      quantidade = 1;
      campoQuantidade.value = 1;
    }

    subtotal.textContent = dinheiroProduto(
      Number(produto.preco || 0) * quantidade
    );
  }

  modal.querySelector("#diminuir-quantidade").addEventListener("click", () => {
    campoQuantidade.value = Math.max(
      1,
      (parseInt(campoQuantidade.value, 10) || 1) - 1
    );
    atualizarSubtotal();
  });

  modal.querySelector("#aumentar-quantidade").addEventListener("click", () => {
    campoQuantidade.value = (parseInt(campoQuantidade.value, 10) || 1) + 1;
    atualizarSubtotal();
  });

  campoQuantidade.addEventListener("input", atualizarSubtotal);

  modal.querySelector("#fechar-modal-produto").addEventListener("click", fecharDetalhesProduto);

  modal.addEventListener("click", evento => {
    if (evento.target === modal) {
      fecharDetalhesProduto();
    }
  });

  modal.querySelector("#adicionar-produto-modal").addEventListener("click", () => {
    const quantidade = Math.max(
      1,
      parseInt(campoQuantidade.value, 10) || 1
    );

    if (typeof adicionarCarrinho !== "function") {
      alert("Não foi possível acessar o carrinho. Atualize a página.");
      return;
    }

    for (let i = 0; i < quantidade; i++) {
      adicionarCarrinho(produto.id);
    }

    fecharDetalhesProduto();

    const carrinho = document.getElementById("carrinho");
    if (carrinho) {
      carrinho.scrollIntoView({ behavior: "smooth" });
    }
  });
}

function fecharDetalhesProduto() {
  const modal = document.getElementById("modal-detalhes-produto");
  if (modal) modal.remove();
}
