
// ENCANTANDO FESTA
// Vitrine com produtos aleatórios, kits, descrições, preços e pesquisa

let produtos = [];
let produtosAleatorios = [];
let categoriaSelecionada = "Todos";
let termoPesquisa = "";

document.addEventListener("DOMContentLoaded", () => {
  carregarProdutos();

  const campoPesquisa = document.getElementById("pesquisa-produtos");

  if (campoPesquisa) {
    campoPesquisa.addEventListener("input", () => {
      termoPesquisa = campoPesquisa.value;
      mostrarProdutos();

// MOSTRAR NO MÁXIMO TRÊS FILEIRAS
// Na vitrine: somente foto, nome e preço.

function mostrarProdutos() {
  const vitrine = document.getElementById("lista-produtos");

  if (!vitrine) return;

  let lista = categoriaSelecionada === "Todos"
    ? produtosAleatorios
    : produtosAleatorios.filter(
        p => p.categoria === categoriaSelecionada
      );

  const busca = normalizarPesquisa(termoPesquisa);

  if (busca) {
    lista = lista.filter(produto => {
      const nome = normalizarPesquisa(produto.nome);
      const descricao = normalizarPesquisa(produto.descricao);

      const kits = opcoesDoKit(produto)
        .map(opcao => normalizarPesquisa(opcao.descricao))
        .join(" ");

      return nome.includes(busca) ||
        descricao.includes(busca) ||
        kits.includes(busca);
    });
  }

  if (!lista.length) {
    vitrine.innerHTML =
      "<p>Nenhum produto encontrado. Tente outra pesquisa. 🎀";
    return;
  }

  const quantidadeColunas = contarColunasVitrine();
  const limiteProdutos = quantidadeColunas * 3;

  lista = lista.slice(0, limiteProdutos);

  vitrine.innerHTML = lista.map(produto => {
    const preco = precoInicial(produto);

    const textoPreco = produto.tipo_preco === "kit"
      ? `A partir de ${dinheiroProduto(preco)}`
      : dinheiroProduto(preco);

    return `
      <article class="produto">

        <button
          type="button"
          data-detalhe="${escaparTexto(produto.id)}"
          aria-label="Ver detalhes de ${escaparTexto(produto.nome)}"
          style="
            border:0;
            background:none;
            padding:0;
            width:100%;
            cursor:pointer;
          ">

          <img
            class="produto-imagem"
            src="${escaparTexto(produto.imagem || "")}"
            alt="${escaparTexto(produto.nome)}"
            style="cursor:pointer">
          
          <h3>${escaparTexto(produto.nome)}</h3>

        </button>

        <strong>${textoPreco}</strong>

      </article>
    `;
  }).join("");

  vitrine.querySelectorAll("[data-detalhe]").forEach(botao => {
    botao.addEventListener("click", () => {
      abrirDetalhesProduto(botao.dataset.detalhe);
    });
  });
}


  window.addEventListener("resize", mostrarProdutos);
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

function normalizarPesquisa(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// SORTEAR PRODUTOS ALEATORIAMENTE

function embaralharProdutos(lista) {
  const resultado = [...lista];

  for (let i = resultado.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [resultado[i], resultado[j]] = [
      resultado[j],
      resultado[i]
    ];
  }

  return resultado;
}

// DESCOBRIR QUANTAS COLUNAS A VITRINE POSSUI

function contarColunasVitrine() {
  const vitrine = document.getElementById("lista-produtos");

  if (!vitrine) return 3;

  const estilo = window.getComputedStyle(vitrine);
  const colunas = estilo.gridTemplateColumns;

  if (colunas && colunas !== "none") {
    const quantidade = colunas.split(" ").filter(Boolean).length;

    if (quantidade > 0) return quantidade;
  }

  return window.innerWidth <= 650 ? 2 : 3;
}

// COMPATIBILIDADE COM KITS ANTIGOS E NOVOS

function descricaoOpcaoKit(opcao) {
  if (opcao?.descricao) {
    return String(opcao.descricao);
  }

  if (opcao?.quantidade !== undefined && opcao?.quantidade !== null) {
    return `${opcao.quantidade} peças`;
  }

  return "Opção de kit";
}

function opcoesDoKit(produto) {
  if (!Array.isArray(produto.opcoes_kit)) return [];

  return produto.opcoes_kit
    .map(opcao => ({
      descricao: descricaoOpcaoKit(opcao),
      quantidade: opcao.quantidade ?? null,
      preco: Number(opcao.preco)
    }))
    .filter(opcao =>
      opcao.descricao.trim() !== "" &&
      Number.isFinite(opcao.preco) &&
      opcao.preco >= 0
    );
}

function precoInicial(produto) {
  if (produto.tipo_preco === "kit") {
    const opcoes = opcoesDoKit(produto);

    return opcoes.length
      ? opcoes[0].preco
      : Number(produto.preco || 0);
  }

  return Number(produto.preco || 0);
}

// CARREGAR PRODUTOS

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
      vitrine.innerHTML =
        "<p>Não foi possível carregar os produtos.</p>";
    }

    return;
  }

  produtos = data || [];

  // Sorteia a ordem uma vez por carregamento da loja.
  produtosAleatorios = embaralharProdutos(produtos);

  carregarFiltros();
  mostrarProdutos();
}

// FILTROS DE CATEGORIAS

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

// MOSTRAR NO MÁXIMO TRÊS FILEIRAS

function mostrarProdutos() {
  const vitrine = document.getElementById("lista-produtos");

  if (!vitrine) return;

  let lista = categoriaSelecionada === "Todos"
    ? produtosAleatorios
    : produtosAleatorios.filter(
        p => p.categoria === categoriaSelecionada
      );

  const busca = normalizarPesquisa(termoPesquisa);

  if (busca) {
    lista = lista.filter(produto => {
      const nome = normalizarPesquisa(produto.nome);
      const descricao = normalizarPesquisa(produto.descricao);

      const kits = opcoesDoKit(produto)
        .map(opcao => normalizarPesquisa(opcao.descricao))
        .join(" ");

      return nome.includes(busca) ||
        descricao.includes(busca) ||
        kits.includes(busca);
    });
  }

  if (!lista.length) {
    vitrine.innerHTML =
      "<p>Nenhum produto encontrado. Tente outra pesquisa. 🎀</p>";

    return;
  }

  // Três fileiras, considerando as colunas da tela.
  const quantidadeColunas = contarColunasVitrine();
  const limiteProdutos = quantidadeColunas * 3;

  lista = lista.slice(0, limiteProdutos);

  vitrine.innerHTML = lista.map(produto => {
    const preco = precoInicial(produto);

    const textoPreco = produto.tipo_preco === "kit"
      ? `A partir de ${dinheiroProduto(preco)}`
      : dinheiroProduto(preco);

    return `
      <article class="produto">
        <button
          type="button"
          data-detalhe="${escaparTexto(produto.id)}"
          aria-label="Ver ${escaparTexto(produto.nome)}"
          style="border:0;background:none;padding:0;width:100%;cursor:pointer">

          <img
            class="produto-imagem"
            src="${escaparTexto(produto.imagem || "")}"
            alt="${escaparTexto(produto.nome)}"
            style="cursor:pointer">
        </button>

        <h3>${escaparTexto(produto.nome)}</h3>

        <p>${escaparTexto(produto.descricao || "")}</p>

        <strong>${textoPreco}</strong>

        <button
          type="button"
          class="botao"
          data-detalhe="${escaparTexto(produto.id)}">
          Ver detalhes e escolher
        </button>
      </article>
    `;
  }).join("");

  vitrine.querySelectorAll("[data-detalhe]").forEach(botao => {
    botao.addEventListener("click", () => {
      abrirDetalhesProduto(botao.dataset.detalhe);
    });
  });
}

// ABRIR DETALHES DO PRODUTO

function abrirDetalhesProduto(id) {
  const produto = produtos.find(
    p => String(p.id) === String(id)
  );

  if (!produto) return;

  fecharDetalhesProduto();

  const ehKit = produto.tipo_preco === "kit";
  const opcoes = opcoesDoKit(produto);

  if (ehKit && !opcoes.length) {
    alert("Este kit ainda não possui opções cadastradas.");
    return;
  }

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

  const opcoesHTML = ehKit
    ? `
      <div style="margin:20px 0;text-align:left">
        <strong>Escolha seu kit:</strong>

        ${opcoes.map((opcao, indice) => `
          <label style="
            display:flex;
            align-items:center;
            gap:10px;
            padding:12px;
            margin-top:8px;
            border:1px solid #e9b9d8;
            border-radius:10px;
            cursor:pointer;
          ">
            <input
              type="radio"
              name="opcao-kit"
              value="${indice}"
              ${indice === 0 ? "checked" : ""}>

            <span>
              ${escaparTexto(opcao.descricao)} —
              <strong>${dinheiroProduto(opcao.preco)}</strong>
            </span>
          </label>
        `).join("")}
      </div>
    `
    : `
      <div style="margin:20px 0">
        <strong>Escolha a quantidade:</strong>
      </div>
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

      ${opcoesHTML}

      <div style="margin:20px 0">
        <strong>Quantidade de ${ehKit ? "kits" : "unidades"}:</strong>

        <div style="
          display:flex;
          justify-content:center;
          align-items:center;
          gap:15px;
          margin-top:12px;
        ">
          <button type="button" id="diminuir-quantidade" class="botao">−</button>

          <input
            id="quantidade-produto"
            type="number"
            min="1"
            step="1"
            value="1"
            style="width:75px;padding:10px;text-align:center;font-size:18px">

          <button type="button" id="aumentar-quantidade" class="botao">+</button>
        </div>
      </div>

      <p>
        Subtotal:
        <strong id="subtotal-produto" style="color:#c76ba8;font-size:20px">
          ${dinheiroProduto(ehKit ? opcoes[0].preco : produto.preco)}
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

  const radios = modal.querySelectorAll(
    'input[name="opcao-kit"]'
  );

  function opcaoSelecionada() {
    if (!ehKit) return null;

    const selecionado = modal.querySelector(
      'input[name="opcao-kit"]:checked'
    );

    return selecionado
      ? opcoes[Number(selecionado.value)]
      : null;
  }

  function atualizarSubtotal() {
    let quantidade = parseInt(campoQuantidade.value, 10);

    if (!Number.isInteger(quantidade) || quantidade < 1) {
      quantidade = 1;
      campoQuantidade.value = 1;
    }

    const opcao = opcaoSelecionada();

    const preco = ehKit
      ? opcao?.preco
      : Number(produto.preco || 0);

    subtotal.textContent = dinheiroProduto(preco * quantidade);
  }

  radios.forEach(radio => {
    radio.addEventListener("change", atualizarSubtotal);
  });

  modal.querySelector("#diminuir-quantidade")
    .addEventListener("click", () => {
      campoQuantidade.value = Math.max(
        1,
        (parseInt(campoQuantidade.value, 10) || 1) - 1
      );

      atualizarSubtotal();
    });

  modal.querySelector("#aumentar-quantidade")
    .addEventListener("click", () => {
      campoQuantidade.value =
        (parseInt(campoQuantidade.value, 10) || 1) + 1;

      atualizarSubtotal();
    });

  campoQuantidade.addEventListener("input", atualizarSubtotal);

  modal.querySelector("#fechar-modal-produto")
    .addEventListener("click", fecharDetalhesProduto);

  modal.addEventListener("click", evento => {
    if (evento.target === modal) {
      fecharDetalhesProduto();
    }
  });

  modal.querySelector("#adicionar-produto-modal")
    .addEventListener("click", () => {
      const quantidade = Math.max(
        1,
        parseInt(campoQuantidade.value, 10) || 1
      );

      if (typeof adicionarCarrinho !== "function") {
        alert("Não foi possível acessar o carrinho. Atualize a página.");
        return;
      }

      if (ehKit) {
        const opcao = opcaoSelecionada();

        if (!opcao) {
          alert("Escolha uma opção de kit.");
          return;
        }

        adicionarCarrinho(produto.id, quantidade, opcao);
      } else {
        adicionarCarrinho(produto.id, quantidade);
      }

      fecharDetalhesProduto();
    });
}

// FECHAR DETALHES

function fecharDetalhesProduto() {
  const modal = document.getElementById("modal-detalhes-produto");

  if (modal) modal.remove();
}
