
// ENCANTANDO FESTA
// Vitrine pública conectada ao Supabase

let produtos = [];
let categoriaSelecionada = "Todos";

document.addEventListener("DOMContentLoaded", carregarProdutos);

async function carregarProdutos() {
  const vitrine = document.getElementById("lista-produtos");
  const filtros = document.getElementById("filtros-categorias");

  if (!vitrine) return;

  vitrine.textContent = "Carregando produtos...";

  try {
    const { data, error } = await supabaseClient
      .from("produtos")
      .select("*")
      .eq("ativo", true)
      .order("criado_em", { ascending: false });

    if (error) throw error;

    produtos = data || [];

    criarFiltros();
    mostrarProdutos();

  } catch (erro) {
    console.error("Erro ao carregar produtos:", erro);
    vitrine.textContent =
      "Não foi possível carregar os produtos. Tente novamente.";
  }
}

function criarFiltros() {
  const filtros = document.getElementById("filtros-categorias");

  if (!filtros) return;

  filtros.replaceChildren();

  const categoriasProdutos = [
    "Todos",
    ...new Set(produtos.map(p => p.categoria).filter(Boolean))
  ];

  categoriasProdutos.forEach(categoria => {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "filtro-btn";
    botao.textContent = categoria;

    if (categoria === categoriaSelecionada) {
      botao.classList.add("ativo");
    }

    botao.addEventListener("click", () => {
      categoriaSelecionada = categoria;
      criarFiltros();
      mostrarProdutos();
    });

    filtros.appendChild(botao);
  });
}

function formatarPrecoProduto(produto) {
  if (produto.tipo_preco === "kit" && produto.opcoes_kit?.length) {
    const menorPreco = Math.min(
      ...produto.opcoes_kit.map(opcao => Number(opcao.preco))
    );

    return `A partir de ${dinheiroProduto(menorPreco)}`;
  }

  if (Number(produto.preco) <= 0) {
    return "Preço sob consulta";
  }

  return dinheiroProduto(produto.preco);
}

function dinheiroProduto(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function mostrarProdutos() {
  const vitrine = document.getElementById("lista-produtos");

  if (!vitrine) return;

  vitrine.replaceChildren();

  const encontrados = produtos.filter(produto =>
    categoriaSelecionada === "Todos" ||
    produto.categoria === categoriaSelecionada
  );

  if (!encontrados.length) {
    vitrine.textContent = "Nenhum produto encontrado nesta categoria.";
    return;
  }

  encontrados.forEach(produto => {
    const card = document.createElement("article");
    card.className = "produto";

    const imagemCaixa = document.createElement("div");
    imagemCaixa.className = "produto-imagem";

    if (produto.imagem) {
      const imagem = document.createElement("img");
      imagem.src = produto.imagem;
      imagem.alt = produto.nome;
      imagem.loading = "lazy";
      imagem.onerror = () => {
        imagem.remove();
        imagemCaixa.textContent = "🎁";
      };
      imagemCaixa.appendChild(imagem);
    } else {
      imagemCaixa.textContent = "🎁";
    }

    const categoria = document.createElement("small");
    categoria.textContent = produto.categoria || "Personalizado";

    const nome = document.createElement("h3");
    nome.textContent = produto.nome;

    const descricao = document.createElement("p");
    descricao.textContent = produto.descricao || "Produto personalizado.";

    const preco = document.createElement("strong");
    preco.textContent = formatarPrecoProduto(produto);

    const detalhes = document.createElement("button");
    detalhes.type = "button";
    detalhes.textContent = "Ver detalhes";
    detalhes.addEventListener("click", () => abrirDetalhesProduto(produto.id));

    const adicionar = document.createElement("button");
    adicionar.type = "button";
    adicionar.textContent = "Adicionar ao carrinho";
    adicionar.addEventListener("click", () => {
      if (typeof adicionarCarrinho === "function") {
        adicionarCarrinho(produto.id);
      } else {
        alert("O carrinho ainda está carregando. Tente novamente.");
      }
    });

    card.append(
      imagemCaixa,
      categoria,
      nome,
      descricao,
      preco,
      detalhes,
      adicionar
    );

    vitrine.appendChild(card);
  });
}

function abrirDetalhesProduto(id) {
  const produto = produtos.find(p => String(p.id) === String(id));

  if (!produto) return;

  let modal = document.getElementById("modal-produto");

  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-produto";

    Object.assign(modal.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(0,0,0,0.55)",
      zIndex: "999",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      overflowY: "auto"
    });

    document.body.appendChild(modal);
  }

  modal.replaceChildren();

  const caixa = document.createElement("div");

  Object.assign(caixa.style, {
    background: "white",
    borderRadius: "16px",
    padding: "24px",
    maxWidth: "450px",
    width: "100%",
    maxHeight: "90vh",
    overflowY: "auto",
    color: "#633d59",
    textAlign: "center"
  });

  const fechar = document.createElement("button");
  fechar.type = "button";
  fechar.textContent = "Fechar";
  fechar.addEventListener("click", () => modal.remove());

  const nome = document.createElement("h2");
  nome.textContent = produto.nome;

  const descricao = document.createElement("p");
  descricao.textContent = produto.descricao || "Produto personalizado.";

  const preco = document.createElement("strong");
  preco.textContent = formatarPrecoProduto(produto);

  caixa.append(fechar);

  if (produto.imagem) {
    const imagem = document.createElement("img");
    imagem.src = produto.imagem;
    imagem.alt = produto.nome;

    Object.assign(imagem.style, {
      width: "100%",
      maxHeight: "250px",
      objectFit: "contain",
      borderRadius: "12px"
    });

    caixa.appendChild(imagem);
  }

  caixa.append(nome, descricao, preco);

  if (produto.tipo_preco === "kit" && produto.opcoes_kit?.length) {
    const titulo = document.createElement("h3");
    titulo.textContent = "Escolha uma opção de kit";
    caixa.appendChild(titulo);

    produto.opcoes_kit.forEach(opcao => {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.style.margin = "5px";
      botao.textContent =
        `${opcao.quantidade} peças - ${dinheiroProduto(opcao.preco)}`;

      botao.addEventListener("click", () => {
        alert("A escolha de kits será integrada ao carrinho na próxima etapa.");
      });

      caixa.appendChild(botao);
    });
  }

  const adicionar = document.createElement("button");
  adicionar.type = "button";
  adicionar.className = "botao";
  adicionar.textContent = "Adicionar ao carrinho";

  adicionar.addEventListener("click", () => {
    if (typeof adicionarCarrinho === "function") {
      adicionarCarrinho(produto.id);
      modal.remove();
    }
  });

  caixa.appendChild(adicionar);
  modal.appendChild(caixa);

  modal.addEventListener("click", evento => {
    if (evento.target === modal) modal.remove();
  });
}
