
 // ENCANTANDO FESTA
 // Vitrine, categorias, fotos e visitas conectadas ao Supabase

let categoriaSelecionada = "Todos";

document.addEventListener("DOMContentLoaded", () => {
  carregarProdutos();
  registrarVisitaLoja();
});

function escaparHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[caractere]);
}

function formatarPreco(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

async function registrarVisitaLoja() {
  try {
    const { error } = await supabaseClient
      .from("visitas_loja")
      .insert([{ pagina: "loja" }]);

    if (error) {
      console.warn("Não foi possível registrar a visita:", error.message);
    }
  } catch (erro) {
    console.warn("Erro ao registrar visita:", erro);
  }
}

async function carregarProdutos() {
  const vitrine = document.getElementById("lista-produtos");

  if (vitrine) {
    vitrine.innerHTML = "<p>Carregando produtos...</p>";
  }

  try {
    const { data, error } = await supabaseClient
      .from("produtos")
      .select("*")
      .eq("ativo", true)
      .order("criado_em", { ascending: false });

    if (error) throw error;

    produtos = (data || []).map(item => ({
      id: item.id,
      nome: item.nome || "",
      categoria: item.categoria || "",
      preco: Number(item.preco || 0),
      descricao: item.descricao || "",
      imagem: item.imagem || "",
      tipo_preco: item.tipo_preco || "unidade",
      opcoes_kit: item.opcoes_kit || []
    }));

    const categoriasDoBanco = [
      ...new Set(produtos.map(p => p.categoria).filter(Boolean))
    ];

    categorias.length = 0;
    categorias.push("Todos", ...categoriasDoBanco);

    mostrarCategorias();
    filtrarCategoria("Todos");

  } catch (error) {
    console.error("Erro ao carregar produtos:", error);

    if (vitrine) {
      vitrine.innerHTML =
        "<p>Não foi possível carregar os produtos. Tente novamente.</p>";
    }
  }
}

function mostrarCategorias() {
  const filtros = document.getElementById("filtros-categorias");

  if (!filtros) return;

  filtros.innerHTML = categorias.map(categoria => `
    <button
      type="button"
      class="filtro-btn ${categoria === categoriaSelecionada ? "ativo" : ""}"
      data-categoria="${escaparHTML(categoria)}">
      ${escaparHTML(categoria)}
    </button>
  `).join("");

  filtros.querySelectorAll("[data-categoria]").forEach(botao => {
    botao.addEventListener("click", () => {
      filtrarCategoria(botao.dataset.categoria);
    });
  });
}

function filtrarCategoria(categoria) {
  categoriaSelecionada = categoria;

  const lista = categoria === "Todos"
    ? produtos
    : produtos.filter(produto => produto.categoria === categoria);

  mostrarCategorias();
  mostrarProdutos(lista);
}

function mostrarProdutos(lista) {
  const vitrine = document.getElementById("lista-produtos");

  if (!vitrine) return;

  if (!lista || lista.length === 0) {
    vitrine.innerHTML = `
      <p>Nenhum produto encontrado nesta categoria. 🎀</p>
    `;
    return;
  }

  vitrine.innerHTML = lista.map(produto => {
    const nome = escaparHTML(produto.nome);
    const descricao = escaparHTML(produto.descricao);
    const categoria = escaparHTML(produto.categoria);
    const imagem = escaparHTML(produto.imagem);

    const tipoPreco = produto.tipo_preco === "kit"
      ? "por kit"
      : "por unidade";

    return `
      <article class="produto">
        <div class="produto-imagem">
          ${imagem ? `
            <img
              src="${imagem}"
              alt="${nome}"
              loading="lazy"
              onerror="this.style.display='none'">
          ` : `
            <span>🎀</span>
          `}
        </div>

        ${categoria ? `<small>${categoria}</small>` : ""}

        <h3>${nome}</h3>
        <p>${descricao}</p>

        <strong>
          ${produto.preco > 0
            ? `${formatarPreco(produto.preco)} ${tipoPreco}`
            : "Consulte o preço"}
        </strong>

        <button
          type="button"
          onclick="adicionarCarrinho(${Number(produto.id)})">
          Adicionar ao carrinho
        </button>
      </article>
    `;
  }).join("");
}
