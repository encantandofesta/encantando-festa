
// ======================================================
// ENCANTANDO FESTA - PAINEL ADMINISTRATIVO
// Produtos, kits, temas, orçamentos, pedidos e financeiro
// ======================================================

const areaLogin = document.getElementById("area-login");
const painelAdmin = document.getElementById("painel-admin");
const mensagemLogin = document.getElementById("mensagem-login");
const mensagemAdmin = document.getElementById("mensagem-admin");
const formularioProduto = document.getElementById("form-produto");
const listaProdutos = document.getElementById("lista-admin");

const WHATSAPP_LOJA = "5579996260201";
const TABELA_VINCULOS_TEMAS = "Temas Já Produzidos";

let modelosKits = [];
let pedidosCarregados = [];
let produtosOrcamento = [];
let itensOrcamento = [];
let produtosDisponiveisTemas = [];
let produtosSelecionadosTema = new Set();

let temasPorProdutoOrcamento = new Map();

// ======================================================
// FUNÇÕES AUXILIARES
// ======================================================

function dinheiro(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function elemento(tag, texto = "") {
  const el = document.createElement(tag);
  el.textContent = texto;
  return el;
}

function escaparHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caractere]);
}

function dataBR(data) {
  return data
    ? new Date(data).toLocaleDateString("pt-BR")
    : "-";
}

function inicioSemana() {
  const data = new Date();
  data.setHours(0, 0, 0, 0);

  const dia = data.getDay();
  data.setDate(data.getDate() - (dia === 0 ? 6 : dia - 1));

  return data;
}

function pedidoEhVenda(pedido) {
  return !["orcamento", "cancelado"].includes(pedido.status);
}

function descricaoOpcaoKit(opcao) {
  if (opcao?.descricao) {
    return String(opcao.descricao);
  }

  if (
    opcao?.quantidade !== undefined &&
    opcao?.quantidade !== null
  ) {
    return `${opcao.quantidade} peças`;
  }

  return "Opção de kit";
}

// Converte valores para centavos, evitando diferenças de arredondamento.
function paraCentavos(valor) {
  return Math.round((Number(valor) || 0) * 100);
}

// ======================================================
// CATEGORIAS E DESCRIÇÕES SALVAS
// ======================================================

async function carregarSugestoesCategorias() {
  const seletor = document.getElementById("categorias-salvas");
  if (!seletor) return;

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("categoria");

  if (error) {
    console.error("Erro ao carregar categorias:", error);
    return;
  }

  const categorias = [
    ...new Set(
      (data || [])
        .map(item => String(item.categoria || "").trim())
        .filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));

  seletor.replaceChildren();

  categorias.forEach(categoria => {
    const opcao = elemento("option");
    opcao.value = categoria;
    seletor.appendChild(opcao);
  });
}

async function carregarDescricoesSalvas() {
  const seletor = document.getElementById("descricao-salva");
  if (!seletor) return;

  const [resultadoProdutos, resultadoBiblioteca] = await Promise.all([
    supabaseClient.from("produtos").select("descricao"),

    supabaseClient
      .from("biblioteca_descricoes")
      .select("descricao")
      .order("criado_em", { ascending: false })
  ]);

  if (resultadoProdutos.error) {
    console.error(resultadoProdutos.error);
  }

  if (resultadoBiblioteca.error) {
    console.error(resultadoBiblioteca.error);
  }

  const descricoesProdutos = (resultadoProdutos.data || [])
    .map(item => String(item.descricao || "").trim())
    .filter(Boolean);

  const descricoesBiblioteca = (resultadoBiblioteca.data || [])
    .map(item => String(item.descricao || "").trim())
    .filter(Boolean);

  const descricoes = [
    ...new Set([
      ...descricoesBiblioteca,
      ...descricoesProdutos
    ])
  ];

  if (descricoesProdutos.length) {
    const registros = [
      ...new Set(descricoesProdutos)
    ].map(descricao => ({ descricao }));

    const { error } = await supabaseClient
      .from("biblioteca_descricoes")
      .upsert(registros, {
        onConflict: "descricao",
        ignoreDuplicates: true
      });

    if (error) {
      console.warn("Erro ao importar descrições antigas:", error);
    }
  }

  seletor.replaceChildren();

  const inicial = elemento(
    "option",
    "Escolher uma descrição salva"
  );

  inicial.value = "";
  seletor.appendChild(inicial);

  descricoes.forEach(descricao => {
    const opcao = elemento(
      "option",
      descricao.length > 85
        ? descricao.substring(0, 85) + "..."
        : descricao
    );

    opcao.value = descricao;
    seletor.appendChild(opcao);
  });
}

async function salvarDescricaoBiblioteca(descricao) {
  const texto = String(descricao || "").trim();
  if (!texto) return;

  const { error } = await supabaseClient
    .from("biblioteca_descricoes")
    .upsert(
      { descricao: texto },
      {
        onConflict: "descricao",
        ignoreDuplicates: true
      }
    );

  if (error) {
    console.warn("Erro ao salvar descrição:", error);
    return;
  }

  await carregarDescricoesSalvas();
}

document.getElementById("descricao-salva")
  .addEventListener("change", function() {
    const campo = document.getElementById("descricao-produto");

    if (campo && this.value) {
      campo.value = this.value;
    }
  });

// ======================================================
// LOGIN E SEGURANÇA
// ======================================================

async function verificarAdministradora() {
  try {
    const {
      data: { user },
      error
    } = await supabaseClient.auth.getUser();

    if (error || !user) {
      areaLogin.hidden = false;
      painelAdmin.hidden = true;
      return false;
    }

    const { data, error: erroAdmin } = await supabaseClient
      .from("administradores")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (erroAdmin || !data) {
      await supabaseClient.auth.signOut();

      areaLogin.hidden = false;
      painelAdmin.hidden = true;

      mensagemLogin.textContent =
        "Esta conta não tem acesso ao painel.";

      return false;
    }

    areaLogin.hidden = true;
    painelAdmin.hidden = false;

    await carregarModelosKits();
    await carregarSugestoesCategorias();
    await carregarDescricoesSalvas();
    await listarProdutosAdmin();
    await carregarProdutosOrcamento();
    await carregarTemasAdmin();
    await carregarPainel();

    atualizarOrcamento();

    return true;

  } catch (erro) {
    console.error("Erro ao verificar acesso:", erro);

    areaLogin.hidden = false;
    painelAdmin.hidden = true;

    mensagemLogin.textContent =
      "Não foi possível verificar seu acesso.";

    return false;
  }
}

document.getElementById("form-login")
  .addEventListener("submit", async event => {
    event.preventDefault();

    mensagemLogin.textContent = "Verificando acesso...";

    const email = document
      .getElementById("email-login")
      .value.trim();

    const senha = document
      .getElementById("senha-login")
      .value;

    const { error } = await supabaseClient.auth.signInWithPassword({
      email,
      password: senha
    });

    if (error) {
      mensagemLogin.textContent = "E-mail ou senha incorretos.";
      return;
    }

    await verificarAdministradora();
  });

document.getElementById("btn-sair")
  .addEventListener("click", async () => {
    await supabaseClient.auth.signOut();

    painelAdmin.hidden = true;
    areaLogin.hidden = false;

    document.getElementById("form-login").reset();

    mensagemLogin.textContent = "Você saiu do painel.";
  });

// ======================================================
// PRODUTOS E KITS
// ======================================================

const tipoPreco = document.getElementById("tipo-preco");

tipoPreco.addEventListener("change", () => {
  const unidade = tipoPreco.value === "unidade";

  document.getElementById("campo-preco-unidade").hidden = !unidade;
  document.getElementById("campo-kits").hidden = unidade;

  const campoPreco = document.getElementById("preco-produto");

  campoPreco.required = unidade;
  campoPreco.disabled = !unidade;

  document.querySelectorAll(".descricao-kit, .preco-kit")
    .forEach(campo => {
      campo.required = !unidade;
      campo.disabled = unidade;
    });
});

function adicionarCampoKit(descricao = "", preco = "") {
  const linha = document.createElement("div");
  linha.className = "opcao-kit";

  const campoDescricao = document.createElement("input");
  campoDescricao.type = "text";
  campoDescricao.placeholder = "Ex.: Cartela G — 8 unidades";
  campoDescricao.value = descricao;
  campoDescricao.className = "descricao-kit";
  campoDescricao.required = true;

  const valor = document.createElement("input");
  valor.type = "number";
  valor.min = "0.01";
  valor.step = "0.01";
  valor.placeholder = "Preço do kit (R$)";
  valor.value = preco;
  valor.className = "preco-kit";
  valor.required = true;

  const remover = elemento("button", "Remover");
  remover.type = "button";
  remover.addEventListener("click", () => linha.remove());

  linha.append(campoDescricao, valor, remover);

  document.getElementById("lista-kits").appendChild(linha);
}

document.getElementById("btn-adicionar-kit")
  .addEventListener("click", () => adicionarCampoKit());

function obterOpcoesKits() {
  const opcoes = [];

  document.querySelectorAll(".opcao-kit").forEach(linha => {
    const descricao = linha
      .querySelector(".descricao-kit")
      .value.trim();

    const preco = Number(
      linha.querySelector(".preco-kit").value
    );

    if (descricao && Number.isFinite(preco) && preco > 0) {
      opcoes.push({ descricao, preco });
    }
  });

  return opcoes;
}

// ======================================================
// MODELOS DE KITS
// ======================================================

async function carregarModelosKits() {
  const { data, error } = await supabaseClient
    .from("modelos_kits")
    .select("*")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar modelos:", error);
    return;
  }

  modelosKits = data || [];

  const seletor = document.getElementById("modelo-kit");
  seletor.replaceChildren();

  const inicial = elemento("option", "Escolher modelo salvo");
  inicial.value = "";
  seletor.appendChild(inicial);

  modelosKits.forEach(modelo => {
    const opcao = elemento("option", modelo.nome);
    opcao.value = modelo.id;
    seletor.appendChild(opcao);
  });
}

document.getElementById("modelo-kit")
  .addEventListener("change", function() {
    const modelo = modelosKits.find(
      item => String(item.id) === this.value
    );

    if (!modelo) return;

    const lista = document.getElementById("lista-kits");
    lista.replaceChildren();

    (modelo.opcoes || []).forEach(opcao => {
      adicionarCampoKit(
        descricaoOpcaoKit(opcao),
        opcao.preco
      );
    });

    tipoPreco.dispatchEvent(new Event("change"));
  });

document.getElementById("btn-salvar-modelo-kit")
  .addEventListener("click", async () => {
    const nome = document
      .getElementById("nome-modelo-kit")
      .value.trim();

    const opcoes = obterOpcoesKits();

    if (!nome || !opcoes.length) {
      mensagemAdmin.textContent =
        "Informe o nome e pelo menos uma opção de kit.";
      return;
    }

    if (
      document.querySelectorAll("#lista-kits .opcao-kit").length !==
      opcoes.length
    ) {
      mensagemAdmin.textContent =
        "Confira a descrição e o preço de todas as opções.";
      return;
    }

    const { error } = await supabaseClient
      .from("modelos_kits")
      .upsert(
        { nome, opcoes },
        { onConflict: "nome" }
      );

    if (error) {
      mensagemAdmin.textContent =
        "Não foi possível salvar o modelo.";

      console.error(error);
      return;
    }

    mensagemAdmin.textContent = "Modelo salvo com sucesso! 🎀";

    document.getElementById("nome-modelo-kit").value = "";

    await carregarModelosKits();
  });

// ======================================================
// CADASTRAR PRODUTO
// ======================================================

formularioProduto.addEventListener("submit", async event => {
  event.preventDefault();

  mensagemAdmin.textContent = "Salvando produto...";

  const nome = document
    .getElementById("nome-produto")
    .value.trim();

  const categoria = document
    .getElementById("categoria-produto")
    .value.trim();

  const descricao = document
    .getElementById("descricao-produto")
    .value.trim();

  const arquivo = document
    .getElementById("foto-produto")
    .files[0];

  const tipo = tipoPreco.value;

  let preco = 0;
  let opcoesKit = [];

  if (
    !nome ||
    !categoria ||
    !arquivo ||
    !arquivo.type.startsWith("image/")
  ) {
    mensagemAdmin.textContent =
      "Confira o nome, a categoria e a foto.";
    return;
  }

  if (tipo === "unidade") {
    preco = Number(
      document.getElementById("preco-produto").value
    );

    if (!Number.isFinite(preco) || preco <= 0) {
      mensagemAdmin.textContent = "Informe um preço válido.";
      return;
    }

  } else {
    opcoesKit = obterOpcoesKits();

    if (
      !opcoesKit.length ||
      document.querySelectorAll(".opcao-kit").length !== opcoesKit.length
    ) {
      mensagemAdmin.textContent =
        "Confira a descrição e o preço de todas as opções de kits.";
      return;
    }

    preco = Math.min(...opcoesKit.map(item => item.preco));
  }

  try {
    const extensao = arquivo.name
      .split(".")
      .pop()
      .replace(/[^a-zA-Z0-9]/g, "");

    const nomeArquivo =
      `${Date.now()}-${crypto.randomUUID()}.${extensao}`;

    const { error: erroFoto } = await supabaseClient.storage
      .from("fotos-produtos")
      .upload(nomeArquivo, arquivo);

    if (erroFoto) throw erroFoto;

    const { data: fotoPublica } = supabaseClient.storage
      .from("fotos-produtos")
      .getPublicUrl(nomeArquivo);

    const { error } = await supabaseClient
      .from("produtos")
      .insert({
        nome,
        preco,
        categoria,
        descricao,
        imagem: fotoPublica.publicUrl,
        ativo: true,
        tipo_preco: tipo,
        opcoes_kit: opcoesKit
      });

    if (error) throw error;

    await salvarDescricaoBiblioteca(descricao);

    mensagemAdmin.textContent =
      "Produto cadastrado com sucesso! 🎀";

    formularioProduto.reset();

    document.getElementById("lista-kits").replaceChildren();
    document.getElementById("campo-preco-unidade").hidden = false;
    document.getElementById("campo-kits").hidden = true;

    document.getElementById("preco-produto").required = true;
    document.getElementById("preco-produto").disabled = false;

    await listarProdutosAdmin();
    await carregarSugestoesCategorias();
    await carregarDescricoesSalvas();
    await carregarProdutosOrcamento();
    await carregarProdutosParaTemas();

  } catch (erro) {
    console.error("Erro ao cadastrar produto:", erro);

    mensagemAdmin.textContent =
      "Não foi possível cadastrar. Confira as permissões.";
  }
});

// ======================================================
// LISTAR, EDITAR E EXCLUIR PRODUTOS
// ======================================================

async function listarProdutosAdmin() {
  listaProdutos.textContent = "Carregando produtos...";

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    listaProdutos.textContent =
      "Não foi possível carregar os produtos.";

    console.error(error);
    return;
  }

  listaProdutos.replaceChildren();

  if (!data || !data.length) {
    listaProdutos.textContent =
      "Ainda não há produtos cadastrados.";
    return;
  }

  data.forEach(produto => {
    const item = document.createElement("div");
    item.className = "produto";

    if (produto.imagem) {
      const foto = document.createElement("img");
      foto.src = produto.imagem;
      foto.alt = `Foto de ${produto.nome}`;
      foto.style.width = "150px";
      foto.style.height = "150px";
      foto.style.objectFit = "cover";
      foto.style.borderRadius = "12px";
      foto.style.display = "block";
      foto.style.marginBottom = "12px";
      foto.onerror = () => foto.remove();

      item.appendChild(foto);
    }

    const titulo = elemento("h3", produto.nome);
    const detalhes = elemento("p");

    if (produto.tipo_preco === "kit") {
      detalhes.textContent = "Kits: " +
        (produto.opcoes_kit || []).map(kit =>
          `${descricaoOpcaoKit(kit)}: ${dinheiro(kit.preco)}`
        ).join(" | ");
    } else {
      detalhes.textContent =
        `${produto.categoria} — ${dinheiro(produto.preco)} por unidade`;
    }

    const status = elemento(
      "p",
      produto.ativo ? "Ativo" : "Inativo"
    );

    const editar = elemento("button", "Editar produto");
    editar.type = "button";

    const areaEdicao = document.createElement("div");
    areaEdicao.hidden = true;
    areaEdicao.style.margin = "12px 0";
    areaEdicao.style.padding = "12px";
    areaEdicao.style.border = "1px solid #e5c5d8";
    areaEdicao.style.borderRadius = "10px";

    const campoEdicao = (rotulo, campo) => {
      const grupo = document.createElement("label");
      grupo.style.display = "block";
      grupo.style.marginBottom = "10px";

      grupo.append(elemento("span", rotulo), campo);

      campo.style.display = "block";
      campo.style.width = "100%";
      campo.style.boxSizing = "border-box";
      campo.style.marginTop = "4px";

      return grupo;
    };

    const nomeEdicao = document.createElement("input");
    nomeEdicao.type = "text";
    nomeEdicao.value = produto.nome || "";
    nomeEdicao.required = true;

    const categoriaEdicao = document.createElement("input");
    categoriaEdicao.type = "text";
    categoriaEdicao.value = produto.categoria || "";
    categoriaEdicao.required = true;
    categoriaEdicao.setAttribute("list", "categorias-salvas");

    const descricaoEdicao = document.createElement("textarea");
    descricaoEdicao.value = produto.descricao || "";
    descricaoEdicao.rows = 5;

    const tipoEdicao = document.createElement("select");

    [
      ["unidade", "Preço por unidade"],
      ["kit", "Preço por descrição / kits"]
    ].forEach(([valor, texto]) => {
      const opcao = elemento("option", texto);
      opcao.value = valor;
      tipoEdicao.appendChild(opcao);
    });

    tipoEdicao.value =
      produto.tipo_preco === "kit" ? "kit" : "unidade";

    const precoEdicao = document.createElement("input");
    precoEdicao.type = "number";
    precoEdicao.min = "0.01";
    precoEdicao.step = "0.01";
    precoEdicao.value = produto.preco || "";

    const areaPrecoEdicao = document.createElement("div");

    areaPrecoEdicao.appendChild(
      campoEdicao("Preço por unidade (R$)", precoEdicao)
    );

    const areaKitsEdicao = document.createElement("div");
    const listaKitsEdicao = document.createElement("div");

    function adicionarKitEdicao(descricao = "", preco = "") {
      const linha = document.createElement("div");
      linha.style.display = "flex";
      linha.style.flexWrap = "wrap";
      linha.style.gap = "6px";
      linha.style.marginBottom = "8px";

      const campoDescricao = document.createElement("input");
      campoDescricao.type = "text";
      campoDescricao.placeholder = "Ex.: Cartela G — 8 unidades";
      campoDescricao.value = descricao;
      campoDescricao.className = "descricao-kit-edicao";

      const valor = document.createElement("input");
      valor.type = "number";
      valor.min = "0.01";
      valor.step = "0.01";
      valor.placeholder = "Preço do kit (R$)";
      valor.value = preco;
      valor.className = "preco-kit-edicao";

      const removerKit = elemento("button", "Remover");
      removerKit.type = "button";
      removerKit.addEventListener("click", () => linha.remove());

      linha.append(campoDescricao, valor, removerKit);
      listaKitsEdicao.appendChild(linha);
    }

    areaKitsEdicao.append(
      elemento("span", "Descrições e preços das opções"),
      listaKitsEdicao
    );

    const adicionarKit = elemento("button", "Adicionar opção de kit");
    adicionarKit.type = "button";
    adicionarKit.addEventListener("click", () => adicionarKitEdicao());

    areaKitsEdicao.appendChild(adicionarKit);

    (Array.isArray(produto.opcoes_kit) ? produto.opcoes_kit : [])
      .forEach(opcao => {
        adicionarKitEdicao(
          descricaoOpcaoKit(opcao),
          opcao.preco
        );
      });

    function atualizarCamposEdicao() {
      const ehUnidade = tipoEdicao.value === "unidade";

      areaPrecoEdicao.hidden = !ehUnidade;
      areaKitsEdicao.hidden = ehUnidade;

      precoEdicao.required = ehUnidade;
      precoEdicao.disabled = !ehUnidade;

      listaKitsEdicao.querySelectorAll("input").forEach(campo => {
        campo.required = !ehUnidade;
        campo.disabled = ehUnidade;
      });
    }

    tipoEdicao.addEventListener("change", atualizarCamposEdicao);
    atualizarCamposEdicao();

    const fotoEdicao = document.createElement("input");
    fotoEdicao.type = "file";
    fotoEdicao.accept = "image/*";

    const avisoFoto = elemento(
      "small",
      "Se não escolher outra foto, a foto atual será mantida."
    );

    const salvarEdicao = elemento("button", "Salvar alterações");
    salvarEdicao.type = "button";

    const cancelarEdicao = elemento("button", "Cancelar");
    cancelarEdicao.type = "button";

    cancelarEdicao.addEventListener("click", () => {
      areaEdicao.hidden = true;
      editar.hidden = false;
    });

    areaEdicao.append(
      campoEdicao("Nome do produto", nomeEdicao),
      campoEdicao("Categoria", categoriaEdicao),
      campoEdicao("Descrição", descricaoEdicao),
      campoEdicao("Tipo de preço", tipoEdicao),
      areaPrecoEdicao,
      areaKitsEdicao,
      campoEdicao("Trocar foto do produto (opcional)", fotoEdicao),
      avisoFoto,
      salvarEdicao,
      cancelarEdicao
    );

    editar.addEventListener("click", () => {
      areaEdicao.hidden = !areaEdicao.hidden;
      editar.hidden = !areaEdicao.hidden;
    });

    salvarEdicao.addEventListener("click", async () => {
      const novoNome = nomeEdicao.value.trim();
      const novaCategoria = categoriaEdicao.value.trim();
      const novaDescricao = descricaoEdicao.value.trim();
      const novoTipo = tipoEdicao.value;
      const novoArquivo = fotoEdicao.files[0];

      if (!novoNome || !novaCategoria) {
        alert("Preencha o nome e a categoria do produto.");
        return;
      }

      let novoPreco = 0;
      let novasOpcoesKit = [];

      if (novoTipo === "unidade") {
        novoPreco = Number(precoEdicao.value);

        if (!Number.isFinite(novoPreco) || novoPreco <= 0) {
          alert("Informe um preço válido.");
          return;
        }

      } else {
        novasOpcoesKit = [...listaKitsEdicao.children].map(linha => ({
          descricao: linha
            .querySelector(".descricao-kit-edicao")
            .value.trim(),

          preco: Number(
            linha.querySelector(".preco-kit-edicao").value
          )
        }));

        const opcoesValidas = novasOpcoesKit.every(opcao =>
          opcao.descricao &&
          Number.isFinite(opcao.preco) &&
          opcao.preco > 0
        );

        if (!novasOpcoesKit.length || !opcoesValidas) {
          alert("Confira a descrição e o preço de todas as opções de kits.");
          return;
        }

        novoPreco = Math.min(
          ...novasOpcoesKit.map(opcao => opcao.preco)
        );
      }

      if (novoArquivo && !novoArquivo.type.startsWith("image/")) {
        alert("Escolha um arquivo de imagem válido.");
        return;
      }

      salvarEdicao.disabled = true;
      salvarEdicao.textContent = "Salvando...";

      try {
        let novaImagem = produto.imagem || "";

        if (novoArquivo) {
          const extensao = novoArquivo.name
            .split(".")
            .pop()
            .replace(/[^a-zA-Z0-9]/g, "");

          const nomeArquivo =
            `${Date.now()}-${crypto.randomUUID()}.${extensao}`;

          const { error: erroFoto } = await supabaseClient.storage
            .from("fotos-produtos")
            .upload(nomeArquivo, novoArquivo);

          if (erroFoto) throw erroFoto;

          const { data: fotoPublica } = supabaseClient.storage
            .from("fotos-produtos")
            .getPublicUrl(nomeArquivo);

          novaImagem = fotoPublica.publicUrl;
        }

        const { error } = await supabaseClient
          .from("produtos")
          .update({
            nome: novoNome,
            categoria: novaCategoria,
            descricao: novaDescricao,
            preco: novoPreco,
            tipo_preco: novoTipo,
            opcoes_kit: novasOpcoesKit,
            imagem: novaImagem
          })
          .eq("id", produto.id);

        if (error) throw error;

        await salvarDescricaoBiblioteca(novaDescricao);

        alert("Produto atualizado com sucesso! 🎀");

        await listarProdutosAdmin();
        await carregarSugestoesCategorias();
        await carregarDescricoesSalvas();
        await carregarProdutosOrcamento();
        await carregarProdutosParaTemas();

      } catch (erro) {
        console.error("Erro ao editar produto:", erro);

        alert(
          "Não foi possível salvar as alterações. Confira a conexão e as permissões."
        );

        salvarEdicao.disabled = false;
        salvarEdicao.textContent = "Salvar alterações";
      }
    });

    const ativar = elemento(
      "button",
      produto.ativo ? "Desativar produto" : "Ativar produto"
    );

    ativar.type = "button";

    ativar.addEventListener("click", async () => {
      const { error } = await supabaseClient
        .from("produtos")
        .update({ ativo: !produto.ativo })
        .eq("id", produto.id);

      if (error) {
        alert("Não foi possível alterar o status.");
        console.error(error);
      } else {
        await listarProdutosAdmin();
        await carregarProdutosOrcamento();
        await carregarProdutosParaTemas();
      }
    });

    const excluir = elemento("button", "Excluir produto");
    excluir.type = "button";

    excluir.addEventListener("click", async () => {
      if (!confirm(`Deseja excluir "${produto.nome}"?`)) return;

      excluir.disabled = true;

      try {
        const { error: erroVinculos } = await supabaseClient
          .from(TABELA_VINCULOS_TEMAS)
          .delete()
          .eq("produto_id", produto.id);

        if (erroVinculos) throw erroVinculos;

        const { error } = await supabaseClient
          .from("produtos")
          .delete()
          .eq("id", produto.id);

        if (error) throw error;

        await listarProdutosAdmin();
        await carregarSugestoesCategorias();
        await carregarDescricoesSalvas();
        await carregarProdutosOrcamento();
        await carregarProdutosParaTemas();
        await carregarTemasAdmin();

      } catch (erro) {
        console.error("Erro ao excluir produto:", erro);
        alert("Não foi possível excluir o produto.");
        excluir.disabled = false;
      }
    });

    item.append(
      titulo,
      detalhes,
      status,
      editar,
      areaEdicao,
      ativar,
      excluir
    );

    listaProdutos.appendChild(item);
  });
}

// ======================================================
// ORÇAMENTO
// ======================================================

function normalizarPesquisaOrcamento(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

async function carregarProdutosOrcamento() {
  const seletor = document.getElementById("orcamento-produto");
  if (!seletor) return;

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar produtos para orçamento:", error);

    seletor.replaceChildren(
      elemento("option", "Não foi possível carregar os produtos")
    );

    return;
  }

  produtosOrcamento = data || [];

  const [resultadoTemas, resultadoVinculos] = await Promise.all([
    supabaseClient
      .from("temas")
      .select("id,nome"),

    supabaseClient
      .from(TABELA_VINCULOS_TEMAS)
      .select("tema_id,produto_id")
  ]);

  temasPorProdutoOrcamento = new Map();

  if (resultadoTemas.error) {
    console.warn(
      "Não foi possível carregar os temas para a pesquisa:",
      resultadoTemas.error
    );
  }

  if (resultadoVinculos.error) {
    console.warn(
      "Não foi possível carregar os vínculos para a pesquisa:",
      resultadoVinculos.error
    );
  }

  const temas = resultadoTemas.data || [];
  const vinculos = resultadoVinculos.data || [];

  vinculos.forEach(vinculo => {
    const tema = temas.find(item =>
      String(item.id) === String(vinculo.tema_id)
    );

    if (!tema) return;

    const idProduto = String(vinculo.produto_id);

    if (!temasPorProdutoOrcamento.has(idProduto)) {
      temasPorProdutoOrcamento.set(idProduto, []);
    }

    temasPorProdutoOrcamento.get(idProduto).push(tema.nome);
  });

  mostrarProdutosOrcamento();
}

const seletorProdutoOrcamento =
  document.getElementById("orcamento-produto");

const campoPesquisaOrcamento = document.createElement("input");

campoPesquisaOrcamento.type = "search";
campoPesquisaOrcamento.id = "pesquisa-produto-orcamento";
campoPesquisaOrcamento.placeholder =
  "Pesquisar pelo nome do produto ou tema...";
campoPesquisaOrcamento.autocomplete = "off";
campoPesquisaOrcamento.style.width = "100%";
campoPesquisaOrcamento.style.boxSizing = "border-box";
campoPesquisaOrcamento.style.marginBottom = "8px";

const rotuloPesquisaOrcamento = document.createElement("label");

rotuloPesquisaOrcamento.textContent =
  "Pesquisar produto ou tema";
rotuloPesquisaOrcamento.htmlFor =
  campoPesquisaOrcamento.id;

seletorProdutoOrcamento.insertAdjacentElement(
  "beforebegin",
  rotuloPesquisaOrcamento
);

rotuloPesquisaOrcamento.insertAdjacentElement(
  "afterend",
  campoPesquisaOrcamento
);

function mostrarProdutosOrcamento() {
  const pesquisa = normalizarPesquisaOrcamento(
    campoPesquisaOrcamento.value
  );

  const selecionado = seletorProdutoOrcamento.value;

  seletorProdutoOrcamento.replaceChildren();

  const inicial = elemento(
    "option",
    "Escolher produto cadastrado"
  );

  inicial.value = "";
  seletorProdutoOrcamento.appendChild(inicial);

  const encontrados = produtosOrcamento.filter(produto => {
    const nomeProduto = normalizarPesquisaOrcamento(
      produto.nome
    );

    const nomesTemas = (
      temasPorProdutoOrcamento.get(String(produto.id)) || []
    ).map(normalizarPesquisaOrcamento);

    return (
      !pesquisa ||
      nomeProduto.includes(pesquisa) ||
      nomesTemas.some(nomeTema => nomeTema.includes(pesquisa))
    );
  });

  encontrados.forEach(produto => {
    const opcao = elemento(
      "option",
      `${produto.nome}${produto.ativo ? "" : " (inativo)"}`
    );

    opcao.value = produto.id;
    seletorProdutoOrcamento.appendChild(opcao);
  });

  if (encontrados.some(produto =>
    String(produto.id) === selecionado
  )) {
    seletorProdutoOrcamento.value = selecionado;
  } else {
    seletorProdutoOrcamento.value = "";
  }

  seletorProdutoOrcamento.dispatchEvent(
    new Event("change")
  );
}

campoPesquisaOrcamento.addEventListener(
  "input",
  mostrarProdutosOrcamento
);

seletorProdutoOrcamento.addEventListener("change", () => {
  const produto = produtosOrcamento.find(
    item => String(item.id) === seletorProdutoOrcamento.value
  );

  const areaKit = document.getElementById("orcamento-area-kit");
  const seletorKit = document.getElementById("orcamento-kit");

  seletorKit.replaceChildren();

  if (!produto || produto.tipo_preco !== "kit") {
    areaKit.hidden = true;
    return;
  }

  const opcoes = Array.isArray(produto.opcoes_kit)
    ? produto.opcoes_kit
    : [];

  if (!opcoes.length) {
    areaKit.hidden = true;
    alert("Este produto não possui opções de kit cadastradas.");
    return;
  }

  opcoes.forEach((kit, indice) => {
    const opcao = elemento(
      "option",
      `${descricaoOpcaoKit(kit)} — ${dinheiro(kit.preco)}`
    );

    opcao.value = String(indice);
    seletorKit.appendChild(opcao);
  });

  areaKit.hidden = false;
});

function atualizarOrcamento() {
  const lista = document.getElementById("orcamento-lista-itens");
  const resumo = document.getElementById("orcamento-resumo");
  const campoMensagem = document.getElementById("orcamento-mensagem");

  lista.replaceChildren();

  if (!itensOrcamento.length) {
    lista.textContent = "Nenhum item adicionado.";
  }

  let subtotal = 0;

  itensOrcamento.forEach((item, indice) => {
    const totalItem = item.quantidade * item.preco;
    subtotal += totalItem;

    const caixa = document.createElement("div");
    caixa.className = "produto";
    caixa.style.marginBottom = "10px";

    caixa.append(
      elemento("h4", item.nome),
      elemento(
        "p",
        `${item.quantidade} x ${dinheiro(item.preco)} = ${dinheiro(totalItem)}`
      )
    );

    const remover = elemento("button", "Remover item");
    remover.type = "button";

    remover.addEventListener("click", () => {
      itensOrcamento.splice(indice, 1);
      atualizarOrcamento();
    });

    caixa.appendChild(remover);
    lista.appendChild(caixa);
  });

  const campoDesconto = document.getElementById("orcamento-desconto");

  let desconto = Number(campoDesconto.value);

  if (!Number.isFinite(desconto) || desconto < 0) {
    desconto = 0;
  }

  if (desconto > subtotal) {
    desconto = subtotal;
    campoDesconto.value = subtotal.toFixed(2);
  }

  const total = Math.max(0, subtotal - desconto);

  resumo.replaceChildren(
    elemento("p", `Subtotal: ${dinheiro(subtotal)}`),
    elemento("p", `Desconto: ${dinheiro(desconto)}`),
    elemento("h3", `Total: ${dinheiro(total)}`)
  );

  const cliente = document
    .getElementById("orcamento-cliente")
    .value.trim();

  const observacoes = document
    .getElementById("orcamento-observacoes")
    .value.trim();

  const linhasItens = itensOrcamento.map(item => {
    const totalItem = item.quantidade * item.preco;

    return `${item.nome} — ${item.quantidade} x ${dinheiro(item.preco)} = ${dinheiro(totalItem)}`;
  });

  let mensagem = `🎀 *ENCANTANDO FESTA*

`;

  if (cliente) {
    mensagem += `Cliente: ${cliente}

`;
  }

  mensagem += `Segue abaixo o orçamento com os itens e valores solicitados:

`;

  mensagem += linhasItens.length
    ? linhasItens.join("\n")
    : "[Adicione os produtos do orçamento]";

  mensagem += `

Subtotal: ${dinheiro(subtotal)}

Desconto: ${dinheiro(desconto)}

*Total: ${dinheiro(total)}*`;

  if (observacoes) {
    mensagem += `

Observações: ${observacoes}`;
  }

  mensagem += `

Aguardo o seu retorno para darmos continuidade!`;

  campoMensagem.value = mensagem;
}

document.getElementById("orcamento-adicionar-produto")
  .addEventListener("click", () => {
    const produto = produtosOrcamento.find(
      item => String(item.id) === seletorProdutoOrcamento.value
    );

    if (!produto) {
      alert("Escolha um produto cadastrado.");
      return;
    }

    const quantidade = Number(
      document.getElementById("orcamento-quantidade").value
    );

    if (!Number.isInteger(quantidade) || quantidade < 1) {
      alert("Informe uma quantidade válida.");
      return;
    }

    let preco = Number(produto.preco);
    let nome = produto.nome;

    if (produto.tipo_preco === "kit") {
      const indice = Number(
        document.getElementById("orcamento-kit").value
      );

      const opcoes = Array.isArray(produto.opcoes_kit)
        ? produto.opcoes_kit
        : [];

      const kit = opcoes[indice];

      if (!kit) {
        alert("Escolha uma opção de kit.");
        return;
      }

      preco = Number(kit.preco);
      nome += ` (${descricaoOpcaoKit(kit)})`;
    }

    if (!Number.isFinite(preco) || preco <= 0) {
      alert("O produto está sem um preço válido.");
      return;
    }

    itensOrcamento.push({ nome, quantidade, preco });

    document.getElementById("orcamento-quantidade").value = "1";

    atualizarOrcamento();
  });

document.getElementById("orcamento-adicionar-avulso")
  .addEventListener("click", () => {
    const nome = document
      .getElementById("orcamento-item-nome")
      .value.trim();

    const quantidade = Number(
      document.getElementById("orcamento-item-quantidade").value
    );

    const preco = Number(
      document.getElementById("orcamento-item-preco").value
    );

    if (!nome) {
      alert("Informe o nome do item.");
      return;
    }

    if (!Number.isInteger(quantidade) || quantidade < 1) {
      alert("Informe uma quantidade válida.");
      return;
    }

    if (!Number.isFinite(preco) || preco <= 0) {
      alert("Informe um preço válido.");
      return;
    }

    itensOrcamento.push({ nome, quantidade, preco });

    document.getElementById("orcamento-item-nome").value = "";
    document.getElementById("orcamento-item-quantidade").value = "1";
    document.getElementById("orcamento-item-preco").value = "";

    atualizarOrcamento();
  });

[
  "orcamento-desconto",
  "orcamento-cliente",
  "orcamento-observacoes"
].forEach(id => {
  document.getElementById(id)
    .addEventListener("input", atualizarOrcamento);
});

document.getElementById("orcamento-copiar")
  .addEventListener("click", async () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item ao orçamento.");
      return;
    }

    const mensagem = document
      .getElementById("orcamento-mensagem")
      .value;

    try {
      await navigator.clipboard.writeText(mensagem);
      alert("Mensagem copiada! 🎀");
    } catch (erro) {
      const campo = document.getElementById("orcamento-mensagem");
      campo.focus();
      campo.select();

      if (document.execCommand("copy")) {
        alert("Mensagem copiada! 🎀");
      } else {
        alert("Não foi possível copiar automaticamente. Selecione e copie a mensagem.");
      }
    }
  });

document.getElementById("orcamento-whatsapp-enviar")
  .addEventListener("click", () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item ao orçamento.");
      return;
    }

    let telefone = document
      .getElementById("orcamento-whatsapp")
      .value.trim()
      .replace(/\D/g, "");

    if (telefone && telefone.length <= 11) {
      telefone = "55" + telefone;
    }

    if (telefone && (telefone.length < 12 || telefone.length > 13)) {
      alert("Confira o número de WhatsApp do cliente.");
      return;
    }

    const mensagem = document
      .getElementById("orcamento-mensagem")
      .value;

    const destino = telefone
      ? `https://wa.me/${telefone}`
      : "https://wa.me/";

    window.open(
      `${destino}?text=${encodeURIComponent(mensagem)}`,
      "_blank"
    );
  });

document.getElementById("orcamento-limpar")
  .addEventListener("click", () => {
    if (
      itensOrcamento.length &&
      !confirm("Deseja limpar todos os itens deste orçamento?")
    ) {
      return;
    }

    itensOrcamento = [];

    document.getElementById("orcamento-cliente").value = "";
    document.getElementById("orcamento-whatsapp").value = "";
    document.getElementById("orcamento-quantidade").value = "1";
    document.getElementById("orcamento-item-nome").value = "";
    document.getElementById("orcamento-item-quantidade").value = "1";
    document.getElementById("orcamento-item-preco").value = "";
    document.getElementById("orcamento-desconto").value = "0";
    document.getElementById("orcamento-observacoes").value = "";
    document.getElementById("orcamento-produto").value = "";

    campoPesquisaOrcamento.value = "";
    mostrarProdutosOrcamento();

    document.getElementById("orcamento-area-kit").hidden = true;
    document.getElementById("orcamento-kit").replaceChildren();

    atualizarOrcamento();
  });

// ======================================================
// PEDIDOS, CLIENTES, FINANCEIRO E VISITAS
// ======================================================

async function carregarPainel() {
  await carregarPedidos();
  await carregarClientes();
  await carregarFinanceiro();
  await carregarVisitas();
}

// ======================================================
// NOVO: CONTROLE DE PAGAMENTO DE CADA PEDIDO
// ======================================================

function criarControlePagamento(pedido) {
  const totalCentavos = Math.max(0, paraCentavos(pedido.valor_total));

  let recebidoCentavos = Math.min(
    totalCentavos,
    Math.max(0, paraCentavos(pedido.valor_pago))
  );

  const painel = document.createElement("div");
  painel.style.margin = "10px 0";
  painel.style.padding = "10px";
  painel.style.border = "1px solid #e5c5d8";
  painel.style.borderRadius = "10px";
  painel.style.background = "#fff8fc";

  const linha = document.createElement("div");
  linha.style.display = "grid";
  linha.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
  linha.style.gap = "8px";

  function criarCampo(rotuloTexto) {
    const grupo = document.createElement("div");
    const rotulo = elemento("label", rotuloTexto);

    rotulo.style.display = "block";
    rotulo.style.fontSize = "12px";
    rotulo.style.marginBottom = "4px";

    grupo.appendChild(rotulo);
    return grupo;
  }

  // VALOR PAGO
  const campoValor = criarCampo("Valor pago");
  const inputValor = document.createElement("input");

  inputValor.type = "number";
  inputValor.min = "0";
  inputValor.max = (totalCentavos / 100).toFixed(2);
  inputValor.step = "0.01";
  inputValor.value = (recebidoCentavos / 100).toFixed(2);
  inputValor.style.width = "100%";
  inputValor.style.boxSizing = "border-box";

  campoValor.appendChild(inputValor);

  // FORMA DE PAGAMENTO
  const campoForma = criarCampo("Pagamento");
  const seletorForma = document.createElement("select");

  seletorForma.style.width = "100%";

  [
    ["", "Selecione"],
    ["Pix", "Pix"],
    ["Dinheiro", "Dinheiro"],
    ["Cartão", "Cartão"]
  ].forEach(([valor, texto]) => {
    const opcao = elemento("option", texto);
    opcao.value = valor;
    seletorForma.appendChild(opcao);
  });

  seletorForma.value = pedido.forma_pagamento || "";
  campoForma.appendChild(seletorForma);

  // STATUS DO PEDIDO
  const campoStatus = criarCampo("Status");
  const seletorStatus = document.createElement("select");

  seletorStatus.style.width = "100%";

  const statusDisponiveis = [
    ["pedido_recebido", "Pedido recebido"],
    ["aguardando_pagamento", "Aguardando pagamento"],
    ["desenvolvimento_arte", "Desenvolvimento da arte"],
    ["em_producao", "Em produção"],
    ["pronto_entrega", "Pronto para entrega"],
    ["finalizado", "Finalizado"],
    ["cancelado", "Cancelado"]
  ];

  statusDisponiveis.forEach(([valor, texto]) => {
    const opcao = elemento("option", texto);
    opcao.value = valor;
    seletorStatus.appendChild(opcao);
  });

  // Compatibilidade com os status antigos já salvos
  const statusAntigo = pedido.status || "pedido_recebido";

  const equivalenciaStatus = {
    pedido_feito: "pedido_recebido",
    orcamento: "pedido_recebido"
  };

  const statusExibido =
    equivalenciaStatus[statusAntigo] || statusAntigo;

  seletorStatus.value = statusExibido;

  campoStatus.appendChild(seletorStatus);

  // AVISO DE SALVAMENTO
  const aviso = elemento("small", "Salvamento automático");
  aviso.style.display = "block";
  aviso.style.marginTop = "7px";
  aviso.style.color = "#287a45";

  // SALVAR STATUS AUTOMATICAMENTE
  seletorStatus.addEventListener("change", async () => {
    const statusAnterior = seletorStatus.value;
    const novoStatus = seletorStatus.value;

    seletorStatus.disabled = true;
    aviso.textContent = "Salvando status...";
    aviso.style.color = "#806477";

    try {
      const { error } = await supabaseClient
        .from("pedidos")
        .update({ status: novoStatus })
        .eq("id", pedido.id);

      if (error) throw error;

      pedido.status = novoStatus;

      aviso.textContent = "✓ Status salvo automaticamente";
      aviso.style.color = "#287a45";

      await atualizarRelatorios();
      await atualizarDashboard();

    } catch (erro) {
      console.error("Erro ao salvar status:", erro);

      seletorStatus.value =
        equivalenciaStatus[pedido.status] || pedido.status || "pedido_recebido";

      aviso.textContent = "Erro ao salvar status.";
      aviso.style.color = "#b42318";

    } finally {
      seletorStatus.disabled = false;
    }
  });

  linha.append(campoStatus, campoValor, campoForma);

  // RESUMO TOTAL / PAGO / FALTA
  const resumo = document.createElement("div");

  resumo.style.display = "grid";
  resumo.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
  resumo.style.gap = "5px";
  resumo.style.marginTop = "12px";
  resumo.style.paddingTop = "10px";
  resumo.style.borderTop = "1px solid #e5c5d8";

  function atualizarResumo(valorPago) {
    const restante = Math.max(0, totalCentavos - valorPago);

    resumo.replaceChildren();

    [
      ["Total", totalCentavos],
      ["Pago", valorPago],
      ["Falta", restante]
    ].forEach(([rotulo, valor]) => {
      const bloco = document.createElement("div");

      const nome = elemento("small", rotulo);
      nome.style.display = "block";
      nome.style.color = "#806477";

      const valorTexto = elemento("strong", dinheiro(valor / 100));
      valorTexto.style.fontSize = "13px";

      bloco.append(nome, valorTexto);
      resumo.appendChild(bloco);
    });
  }

  atualizarResumo(recebidoCentavos);

  // SALVAR PAGAMENTO AUTOMATICAMENTE
  let salvando = false;

  async function salvarAlteracoes() {
    if (salvando) return;

    const valorNumerico = Number(
      String(inputValor.value).replace(",", ".")
    );

    if (
      inputValor.value.trim() === "" ||
      !Number.isFinite(valorNumerico) ||
      valorNumerico < 0 ||
      paraCentavos(valorNumerico) > totalCentavos
    ) {
      aviso.textContent = "Informe um valor válido.";
      aviso.style.color = "#b42318";
      return;
    }

    const novoValorCentavos = paraCentavos(valorNumerico);
    const diferencaCentavos = novoValorCentavos - recebidoCentavos;
    const novaForma = seletorForma.value;

    if (diferencaCentavos > 0 && !novaForma) {
      aviso.textContent = "Selecione a forma de pagamento.";
      aviso.style.color = "#b42318";
      return;
    }

    if (
      diferencaCentavos === 0 &&
      novaForma === (pedido.forma_pagamento || "")
    ) {
      aviso.textContent = "✓ Salvamento automático";
      aviso.style.color = "#287a45";
      return;
    }

    const novoStatusPagamento =
      novoValorCentavos >= totalCentavos && totalCentavos > 0
        ? "pago"
        : novoValorCentavos > 0
          ? "parcial"
          : "pendente";

    salvando = true;
    aviso.textContent = "Salvando...";
    aviso.style.color = "#806477";

    try {
      const { error } = await supabaseClient
        .from("pedidos")
        .update({
          valor_pago: novoValorCentavos / 100,
          status_pagamento: novoStatusPagamento,
          forma_pagamento: novaForma || null
        })
        .eq("id", pedido.id);

      if (error) throw error;

      if (diferencaCentavos !== 0) {
        const { error: erroFinanceiro } = await supabaseClient
          .from("movimentacoes_financeiras")
          .insert({
            pedido_id: pedido.id,
            tipo: diferencaCentavos > 0 ? "entrada" : "saida",
            descricao: diferencaCentavos > 0
              ? `Pagamento do pedido #${pedido.numero_pedido || pedido.id} - ${pedido.cliente_nome || "Cliente"} (${novaForma})`
              : `Ajuste de pagamento do pedido #${pedido.numero_pedido || pedido.id}`,
            valor: Math.abs(diferencaCentavos) / 100
          });

        if (erroFinanceiro) {
          console.error("Erro no financeiro:", erroFinanceiro);
          aviso.textContent = "Pedido salvo, mas houve erro no financeiro.";
          aviso.style.color = "#b42318";
        } else {
          aviso.textContent = "✓ Salvo automaticamente";
          aviso.style.color = "#287a45";
        }
      } else {
        aviso.textContent = "✓ Salvo automaticamente";
        aviso.style.color = "#287a45";
      }

      pedido.valor_pago = novoValorCentavos / 100;
      pedido.status_pagamento = novoStatusPagamento;
      pedido.forma_pagamento = novaForma || null;

      recebidoCentavos = novoValorCentavos;
      atualizarResumo(recebidoCentavos);

      await carregarFinanceiro();
      await atualizarDashboard();

    } catch (erro) {
      console.error("Erro ao salvar pagamento:", erro);
      aviso.textContent = "Erro ao salvar. Tente novamente.";
      aviso.style.color = "#b42318";

    } finally {
      salvando = false;
    }
  }

  inputValor.addEventListener("change", salvarAlteracoes);
  seletorForma.addEventListener("change", salvarAlteracoes);

  painel.append(linha, aviso, resumo);

  return painel;
}

// ======================================================
// CARREGAR PEDIDOS
// ======================================================

async function carregarPedidos() {
  const area = document.getElementById("lista-pedidos");
  area.textContent = "Carregando pedidos...";

  const { data, error } = await supabaseClient
    .from("pedidos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    area.textContent = "Não foi possível carregar os pedidos.";
    console.error(error);
    return;
  }

  pedidosCarregados = data || [];
  area.replaceChildren();

  if (!pedidosCarregados.length) {
    area.textContent = "Ainda não há pedidos.";
    return;
  }

  pedidosCarregados.forEach(pedido => {
    const caixa = document.createElement("div");
    caixa.className = "produto";
    caixa.style.marginBottom = "10px";
    caixa.style.padding = "12px";

    // ==============================================
    // CABEÇALHO DO PEDIDO
    // ==============================================

    const resumo = document.createElement("div");

    const titulo = elemento(
      "h3",
      `Pedido #${pedido.numero_pedido || pedido.id}`
    );

    titulo.style.margin = "0 0 5px";

    const cliente = elemento(
      "p",
      `Cliente: ${pedido.cliente_nome || "Não informado"}`
    );

    cliente.style.margin = "3px 0";

    const data = elemento(
      "p",
      `Data: ${dataBR(pedido.criado_em)}`
    );

    data.style.margin = "3px 0 8px";

    // ==============================================
    // CONTROLE DE PAGAMENTO VISÍVEL
    // ==============================================

    const controlePagamento = criarControlePagamento(pedido);

    controlePagamento.style.margin = "5px 0";
    controlePagamento.style.padding = "8px";
    controlePagamento.style.border = "none";
    controlePagamento.style.background = "transparent";

    // ==============================================
// BOTÕES: DETALHES E EXCLUIR PEDIDO
// ==============================================

const linhaBotoes = document.createElement("div");

linhaBotoes.style.display = "flex";
linhaBotoes.style.gap = "8px";
linhaBotoes.style.marginTop = "8px";

const botaoDetalhes = elemento(
  "button",
  "Ver detalhes do pedido"
);

botaoDetalhes.type = "button";
botaoDetalhes.style.flex = "1";
botaoDetalhes.style.margin = "0";

const botaoExcluir = elemento(
  "button",
  "Excluir pedido"
);

botaoExcluir.type = "button";
botaoExcluir.style.flex = "1";
botaoExcluir.style.margin = "0";
botaoExcluir.style.background = "#c0392b";
botaoExcluir.style.color = "#ffffff";

botaoExcluir.addEventListener("click", async () => {
  const confirmar = confirm(
    `Tem certeza que deseja excluir o pedido #${pedido.numero_pedido || pedido.id}?\n\nEssa ação não poderá ser desfeita.`
  );
  if (!confirmar) return;

  botaoExcluir.disabled = true;
  botaoExcluir.textContent = "Excluindo...";

    const { error: erroFinanceiro } = await supabaseClient
    .from("movimentacoes_financeiras")
    .delete()
    .eq("pedido_id", pedido.id);
  
  if (erroFinanceiro) {
    console.error("Erro ao excluir financeiro:", erroFinanceiro);
    alert("Não foi possível excluir os lançamentos financeiros.");
    botaoExcluir.disabled = false;
    botaoExcluir.textContent = "Excluir pedido";
    return;
  }

  const { error } = await supabaseClient
    .from("pedidos")
    .delete()
    .eq("id", pedido.id);

  if (error) {
    console.error("Erro ao excluir pedido:", error);

    alert(
      "Não foi possível excluir o pedido. Verifique se existem registros relacionados."
    );

    botaoExcluir.disabled = false;
    botaoExcluir.textContent = "Excluir pedido";
    return;
  }

  pedidosCarregados = pedidosCarregados.filter(
    item => item.id !== pedido.id
  );

  caixa.remove();

  await atualizarDashboard();
  await atualizarRelatorios();

  alert("Pedido excluído com sucesso!");
});

linhaBotoes.append(
  botaoDetalhes,
  botaoExcluir
);

resumo.append(
  titulo,
  cliente,
  data,
  controlePagamento,
  linhaBotoes
);
    // ==============================================
    // DETALHES RECOLHIDOS INICIALMENTE
    // ==============================================

    const detalhes = document.createElement("div");

    detalhes.hidden = true;
    detalhes.style.marginTop = "10px";
    detalhes.style.paddingTop = "10px";
    detalhes.style.borderTop = "1px solid #e5c5d8";

    botaoDetalhes.addEventListener("click", () => {
      detalhes.hidden = !detalhes.hidden;

      botaoDetalhes.textContent = detalhes.hidden
        ? "Ver detalhes do pedido"
        : "Ocultar detalhes do pedido";
    });

    detalhes.appendChild(
      elemento("h3", "Detalhes do pedido")
    );

    // ==============================================
    // INFORMAÇÕES DA FESTA
    // ==============================================

    const informacoesFesta = document.createElement("div");

    informacoesFesta.append(
      elemento("p", `Tema: ${pedido.tema_festa || "-"}`),
      elemento("p", `Nome da criança: ${pedido.nome_crianca || "-"}`),
      elemento("p", `Idade: ${pedido.idade_crianca || "-"}`)
    );

    if (pedido.observacoes) {
      informacoesFesta.appendChild(
        elemento("p", `Observações: ${pedido.observacoes}`)
      );
    }

    detalhes.appendChild(informacoesFesta);

    // ==============================================
    // PRODUTOS DO PEDIDO
    // ==============================================

    detalhes.appendChild(
      elemento("h4", "Produtos do pedido")
    );

    const listaProdutos = document.createElement("div");

    const produtos = Array.isArray(pedido.produtos)
      ? pedido.produtos
      : [];

    if (!produtos.length) {
      listaProdutos.textContent =
        "Nenhum produto detalhado foi encontrado neste pedido.";
    }

    produtos.forEach((produto, indice) => {
      const item = document.createElement("div");

      item.style.padding = "10px";
      item.style.marginBottom = "10px";
      item.style.border = "1px solid #e5c5d8";
      item.style.borderRadius = "8px";
      item.style.background = "#fff8fc";

      if (typeof produto !== "object" || produto === null) {
        item.appendChild(
          elemento("p", String(produto))
        );

        listaProdutos.appendChild(item);
        return;
      }

      const nome =
        produto.nome ||
        produto.produto ||
        produto.name ||
        `Produto ${indice + 1}`;

      const quantidade = Number(
        produto.quantidade ??
        produto.qtd ??
        produto.quantity ??
        1
      );

      const preco = Number(
        produto.preco_unitario ??
        produto.preco ??
        produto.valor_unitario ??
        produto.price ??
        0
      );

      const totalItem = Number(
        produto.total ??
        produto.subtotal ??
        produto.valor_total ??
        (quantidade * preco)
      );

      item.appendChild(
        elemento("strong", String(nome))
      );

      item.appendChild(
        elemento("p", `Quantidade: ${quantidade}`)
      );

      const descricao =
        produto.descricao ||
        produto.description;

      if (descricao) {
        item.appendChild(
          elemento("p", `Descrição: ${descricao}`)
        );
      }

      const modelo =
        produto.modelo ||
        produto.model ||
        produto.nome_modelo;

      if (modelo) {
        item.appendChild(
          elemento("p", `Modelo: ${modelo}`)
        );
      }

      const opcaoKit =
        produto.opcao_kit ||
        produto.descricao_kit ||
        produto.kit ||
        produto.tamanho ||
        produto.opcao;

      if (opcaoKit) {
        const textoKit = typeof opcaoKit === "object"
          ? descricaoOpcaoKit(opcaoKit)
          : String(opcaoKit);

        item.appendChild(
          elemento("p", `Opção do kit: ${textoKit}`)
        );
      }

      if (
        produto.preco !== undefined ||
        produto.preco_unitario !== undefined ||
        produto.valor_unitario !== undefined ||
        produto.price !== undefined
      ) {
        item.appendChild(
          elemento("p", `Preço unitário: ${dinheiro(preco)}`)
        );
      }

      if (
        produto.total !== undefined ||
        produto.subtotal !== undefined ||
        produto.valor_total !== undefined ||
        preco > 0
      ) {
        item.appendChild(
          elemento("p", `Total do item: ${dinheiro(totalItem)}`)
        );
      }

      listaProdutos.appendChild(item);
    });

    detalhes.appendChild(listaProdutos);

    // ==============================================
    // PDF E WHATSAPP
    // ==============================================

    const pdf = elemento("button", "Gerar PDF");
    pdf.type = "button";
    pdf.style.width = "100%";
    pdf.style.marginBottom = "8px";

    pdf.addEventListener("click", () => {
      gerarPDF(pedido);
    });

    const zap = elemento("button", "Enviar pelo WhatsApp");
    zap.type = "button";
    zap.style.width = "100%";

    zap.addEventListener("click", () => {
      enviarPedidoWhatsApp(pedido);
    });

    detalhes.append(pdf, zap);

    // ==============================================
    // MONTAGEM FINAL
    // ==============================================

    caixa.append(resumo, detalhes);
    area.appendChild(caixa);
  });

  await atualizarDashboard();
  await atualizarRelatorios();
}
// ======================================================
// CARREGAR CLIENTES
// ======================================================

async function carregarClientes() {
  const area = document.getElementById("lista-clientes");

  if (!area) {
    console.error("Área lista-clientes não encontrada no HTML.");
    return;
  }

  area.textContent = "Carregando clientes...";

  const { data, error } = await supabaseClient
    .from("clientes")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar clientes:", error);
    area.textContent = "Não foi possível carregar os clientes.";
    return;
  }

  area.replaceChildren();

  if (!data || data.length === 0) {
    area.textContent = "Ainda não há clientes cadastrados.";
    return;
  }

  data.forEach(cliente => {
    const caixa = document.createElement("div");
    caixa.className = "produto";
    caixa.style.marginBottom = "12px";

    const nome = elemento("h3", cliente.nome || "Cliente sem nome");
    const whatsapp = elemento("p", `WhatsApp: ${cliente.whatsapp || "-"}`);
    const cadastro = elemento("p", `Cadastro: ${dataBR(cliente.criado_em)}`);

    const numeroCliente = String(cliente.whatsapp || "").replace(/\D/g, "");

    const pedidosCliente = pedidosCarregados.filter(pedido => {
      const numeroPedido = String(pedido.cliente_whatsapp || "").replace(/\D/g, "");
      return numeroCliente && numeroPedido === numeroCliente;
    });

    const historico = elemento("p", `Pedidos registrados: ${pedidosCliente.length}`);

    caixa.append(nome, whatsapp, cadastro, historico);

    if (numeroCliente) {
      const botaoWhatsApp = elemento("button", "Conversar no WhatsApp");
      botaoWhatsApp.type = "button";

      botaoWhatsApp.addEventListener("click", () => {
        window.open(`https://wa.me/${numeroCliente}`, "_blank");
      });

      caixa.appendChild(botaoWhatsApp);
    }

    area.appendChild(caixa);
  });
}
// ======================================================
// CARREGAR FINANCEIRO
// ======================================================

async function carregarFinanceiro() {
  const area = document.getElementById("resumo-financeiro");

  if (!area) {
    console.error("Área resumo-financeiro não encontrada no HTML.");
    return;
  }

  area.replaceChildren();

  const formulario = document.createElement("form");

  formulario.innerHTML = `
    <h3>Registrar movimentação</h3>

    <label>Tipo</label>
    <select id="financeiro-tipo">
      <option value="entrada">Entrada</option>
      <option value="saida">Saída / Despesa</option>
    </select>

    <label>Descrição</label>
    <input id="financeiro-descricao" required>

    <label>Valor (R$)</label>
    <input
      id="financeiro-valor"
      type="number"
      min="0.01"
      step="0.01"
      required
    >

    <button type="submit">Salvar movimentação</button>
  `;

  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    const tipo = formulario
      .querySelector("#financeiro-tipo")
      .value;

    const descricao = formulario
      .querySelector("#financeiro-descricao")
      .value.trim();

    const valor = Number(
      formulario.querySelector("#financeiro-valor").value
    );

    if (!descricao || !Number.isFinite(valor) || valor <= 0) {
      return;
    }

    const { error } = await supabaseClient
      .from("movimentacoes_financeiras")
      .insert({
        tipo,
        descricao,
        valor
      });

    if (error) {
      alert("Não foi possível salvar a movimentação.");
      console.error("Erro ao salvar movimentação:", error);
      return;
    }

    await carregarFinanceiro();
    await atualizarDashboard();
  });

  area.appendChild(formulario);

  const { data, error } = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*")
    .order("data_movimentacao", { ascending: false });

  if (error) {
    area.appendChild(
      elemento("p", "Não foi possível consultar o financeiro.")
    );

    console.error("Erro ao consultar financeiro:", error);
    return;
  }

  let entradas = 0;
  let saidas = 0;

  (data || []).forEach(mov => {
    if (mov.tipo === "entrada") {
      entradas += Number(mov.valor);
    }

    if (mov.tipo === "saida") {
      saidas += Number(mov.valor);
    }
  });

  area.append(
    elemento("h3", `Entradas: ${dinheiro(entradas)}`),
    elemento("h3", `Despesas: ${dinheiro(saidas)}`),
    elemento("h2", `Saldo: ${dinheiro(entradas - saidas)}`)
  );

  (data || []).forEach(mov => {
    area.appendChild(
      elemento(
        "p",
        `${dataBR(mov.data_movimentacao)} — ${mov.tipo} — ${mov.descricao}: ${dinheiro(mov.valor)}`
      )
    );
  });
}

async function carregarVisitas() {
  const area = document.getElementById("resumo-visitas");

  const { data, error } = await supabaseClient
    .from("visitas_loja")
    .select("id,pagina,produto_id,visitado_em");

  if (error) {
    area.textContent = "Não foi possível consultar as visitas.";
    console.error(error);
    return;
  }

  const visitas = data || [];

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const totalHoje = visitas.filter(v =>
    new Date(v.visitado_em) >= hoje
  ).length;

  area.replaceChildren(
    elemento("h3", `Visitas registradas: ${visitas.length}`),
    elemento("p", `Visitas hoje: ${totalHoje}`),
    elemento(
      "p",
      "Os dados mostram acessos registrados, não a identidade de visitantes anônimos."
    )
  );
}

// ======================================================
// DASHBOARD E RELATÓRIOS
// ======================================================


async function atualizarDashboard() {
  const area = document.getElementById("resumo-dashboard");

  const { data, error } = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("tipo,valor,data_movimentacao");

  if (error) {
    console.error("Erro ao atualizar dashboard:", error);
    return;
  }

  const movimentacoes = data || [];

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  const entradas = movimentacoes.filter(
    m => m.tipo === "entrada"
  );

  const despesas = movimentacoes.filter(
    m => m.tipo === "saida"
  );

  const somar = lista => lista.reduce(
    (soma, item) => soma + Number(item.valor || 0),
    0
  );

  const totalRecebido = somar(entradas);
  const totalDespesas = somar(despesas);
  const saldo = totalRecebido - totalDespesas;

  const entradasHoje = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= hoje
  ));

  const entradasSemana = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= semana
  ));

  const entradasMes = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= mes
  ));

  // PEDIDOS EM ANDAMENTO
  const statusEmAndamento = [
    "pedido_recebido",
    "aguardando_pagamento",
    "desenvolvimento_arte",
    "em_producao",
    "pronto_entrega"
  ];

  const pedidosAbertos = pedidosCarregados.filter(p =>
    statusEmAndamento.includes(p.status)
  ).length;

  // VALORES A RECEBER
  // Pedido recebido ainda não entra nessa soma.
  // Finalizado e cancelado também não entram.
  const statusAReceber = [
    "aguardando_pagamento",
    "desenvolvimento_arte",
    "em_producao",
    "pronto_entrega"
  ];

  const totalAReceberCentavos = pedidosCarregados.reduce(
    (soma, pedido) => {
      if (!statusAReceber.includes(pedido.status)) {
        return soma;
      }

      const total = Math.max(
        0,
        paraCentavos(pedido.valor_total)
      );

      const pago = Math.max(
        0,
        paraCentavos(pedido.valor_pago)
      );

      return soma + Math.max(0, total - pago);
    },
    0
  );

  const totalAReceber = totalAReceberCentavos / 100;

  area.replaceChildren(
    elemento("h3", `Pedidos em andamento: ${pedidosAbertos}`),
    elemento("h3", `Entradas hoje: ${dinheiro(entradasHoje)}`),
    elemento("h3", `Entradas nesta semana: ${dinheiro(entradasSemana)}`),
    elemento("h3", `Entradas neste mês: ${dinheiro(entradasMes)}`),
    elemento("h3", `Total recebido: ${dinheiro(totalRecebido)}`),
    elemento("h3", `Despesas: ${dinheiro(totalDespesas)}`),
    elemento("h3", `Saldo: ${dinheiro(saldo)}`),
    elemento("h3", `A receber: ${dinheiro(totalAReceber)}`)
  );
}


async function atualizarRelatorios() {
  const area = document.getElementById("relatorio-vendas");

  if (!area) return;

  const vendas = pedidosCarregados.filter(pedidoEhVenda);

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  area.replaceChildren(
    elemento("h3", `Pedidos registrados: ${vendas.length}`),
    elemento("p", `Pedidos hoje: ${vendas.filter(p => new Date(p.criado_em) >= hoje).length}`),
    elemento("p", `Pedidos nesta semana: ${vendas.filter(p => new Date(p.criado_em) >= semana).length}`),
    elemento("p", `Pedidos neste mês: ${vendas.filter(p => new Date(p.criado_em) >= mes).length}`),
    elemento("p", "Orçamentos e cancelamentos não são contados como vendas.")
  );
}

// ======================================================
// WHATSAPP E PDF
// ======================================================

function enviarPedidoWhatsApp(pedido) {
  const produtos = Array.isArray(pedido.produtos)
    ? pedido.produtos.map(item =>
        `${item.nome || item.produto || "Produto"} - Quantidade: ${item.quantidade || 1}`
      ).join("\n")
    : JSON.stringify(pedido.produtos || []);

  const mensagem =
`Olá, ${pedido.cliente_nome || "cliente"}!
Sobre seu pedido na Encantando Festa:

Pedido: #${pedido.numero_pedido || pedido.id}
Tema: ${pedido.tema_festa || "-"}
Nome da criança: ${pedido.nome_crianca || "-"}
Idade: ${pedido.idade_crianca || "-"}

Produtos:
${produtos}

Valor: ${dinheiro(pedido.valor_total)}
Status: ${pedido.status}`;

  window.open(
    `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(mensagem)}`,
    "_blank"
  );
}

function gerarPDF(pedido) {
  const produtos = Array.isArray(pedido.produtos)
    ? pedido.produtos.map(item => `
        <tr>
          <td>${escaparHTML(item.nome || item.produto || "Produto")}</td>
          <td>${escaparHTML(item.quantidade || 1)}</td>
          <td>${escaparHTML(item.preco ?? "")}</td>
        </tr>
      `).join("\n")
    : `<tr><td colspan="3">${escaparHTML(JSON.stringify(pedido.produtos || []))}</td></tr>`;

  const janela = window.open("", "_blank");

  if (!janela) {
    alert("Permita janelas pop-up para gerar o PDF.");
    return;
  }

  janela.document.write(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Pedido Encantando Festa</title>
      <style>
        body { font-family: Arial; padding: 30px; color: #633d59; }
        h1 { color: #c76ba8; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        td, th { border: 1px solid #ddd; padding: 10px; text-align: left; }
        .total { font-size: 22px; font-weight: bold; margin-top: 25px; }
      </style>
    </head>
    <body>
      <h1>🎀 Encantando Festa</h1>
      <h2>Comprovante do pedido #${escaparHTML(pedido.numero_pedido || pedido.id)}</h2>
      <p><strong>Cliente:</strong> ${escaparHTML(pedido.cliente_nome)}</p>
      <p><strong>WhatsApp:</strong> ${escaparHTML(pedido.cliente_whatsapp)}</p>
      <p><strong>Data:</strong> ${dataBR(pedido.criado_em)}</p>
      <p><strong>Tema:</strong> ${escaparHTML(pedido.tema_festa)}</p>
      <p><strong>Criança:</strong> ${escaparHTML(pedido.nome_crianca)}</p>
      <p><strong>Idade:</strong> ${escaparHTML(pedido.idade_crianca)}</p>
      <table>
        <thead><tr><th>Produto</th><th>Quantidade</th><th>Preço</th></tr></thead>
        <tbody>${produtos}</tbody>
      </table>
      <p class="total">Total: ${dinheiro(pedido.valor_total)}</p>
      <p><strong>Status:</strong> ${escaparHTML(pedido.status)}</p>
      <p><strong>Observações:</strong> ${escaparHTML(pedido.observacoes)}</p>
      <script>window.onload = () => window.print();<\/script>
    </body>
    </html>
  `);

  janela.document.close();
}

// ======================================================
// REGISTRAR PEDIDO E PAGAMENTO PELO ORÇAMENTO
// ======================================================

const botaoRegistrarPedido = document.createElement("button");

botaoRegistrarPedido.type = "button";
botaoRegistrarPedido.textContent = "Registrar pedido e pagamento";

document
  .getElementById("orcamento-limpar")
  .insertAdjacentElement("beforebegin", botaoRegistrarPedido);

botaoRegistrarPedido.addEventListener(
  "click",
  registrarPedidoOrcamento
);


async function registrarPedidoOrcamento() {
  if (!itensOrcamento.length) {
    alert("Adicione pelo menos um produto ao orçamento.");
    return;
  }

  const cliente = document
    .getElementById("orcamento-cliente")
    .value.trim();

  const whatsapp = document
    .getElementById("orcamento-whatsapp")
    .value.trim();

  if (!cliente) {
    alert("Informe o nome da cliente antes de registrar o pedido.");
    return;
  }

  const subtotal = itensOrcamento.reduce(
    (soma, item) => soma + item.quantidade * item.preco,
    0
  );

  const desconto = Number(
    document.getElementById("orcamento-desconto").value || 0
  );

  const total = Math.max(0, subtotal - desconto);

  const valorInformado = prompt(
    `Valor total do pedido: ${dinheiro(total)}\n\nQuanto a cliente já pagou?`,
    "0.00"
  );

  if (valorInformado === null) return;

  const valorPago = Number(
    valorInformado.replace(",", ".")
  );

  if (
    !Number.isFinite(valorPago) ||
    valorPago < 0 ||
    valorPago > total
  ) {
    alert("Informe um valor válido, entre zero e o total do pedido.");
    return;
  }

  let formaPagamento = "";

  if (valorPago > 0) {
    formaPagamento = prompt(
      "Qual foi a forma de pagamento?\n\nDigite: Pix, Dinheiro ou Cartão",
      "Pix"
    );

    if (formaPagamento === null) return;

    formaPagamento = formaPagamento.trim();

    if (!formaPagamento) {
      alert("Informe a forma de pagamento.");
      return;
    }
  }

  const statusPagamento =
    valorPago >= total && total > 0
      ? "pago"
      : valorPago > 0
        ? "parcial"
        : "pendente";

  const observacoes = document
    .getElementById("orcamento-observacoes")
    .value.trim();

  const produtos = itensOrcamento.map(item => ({
    nome: item.nome,
    quantidade: item.quantidade,
    preco: item.preco,
    total: item.quantidade * item.preco
  }));

  botaoRegistrarPedido.disabled = true;
  botaoRegistrarPedido.textContent = "Registrando pedido...";

  try {
    const { data: pedido, error } = await supabaseClient
      .from("pedidos")
      .insert({
        cliente_nome: cliente,
        cliente_whatsapp: whatsapp,
        tema_festa: "Orçamento Encantando Festa",
        valor_total: total,
        valor_pago: valorPago,
        forma_pagamento: formaPagamento || null,
        status_pagamento: statusPagamento,
        produtos,
        status: "pedido_recebido",
        observacoes
      })
      .select()
      .single();

    if (error) throw error;

    if (valorPago > 0) {
      const { error: erroFinanceiro } = await supabaseClient
        .from("movimentacoes_financeiras")
        .insert({
          pedido_id: pedido.id,
          tipo: "entrada",
          descricao: `Pagamento do pedido #${pedido.numero_pedido || pedido.id} - ${cliente} (${formaPagamento})`,
          valor: valorPago
        });

      if (erroFinanceiro) {
        console.error("Erro ao lançar pagamento:", erroFinanceiro);

        alert(
          "O pedido foi registrado, mas o pagamento não entrou no Financeiro. Registre essa entrada manualmente."
        );
      } else {
        alert("Pedido registrado e pagamento lançado no Financeiro! 🎀");
      }
    } else {
      alert("Pedido registrado! O pagamento está pendente.");
    }

    itensOrcamento = [];

    document.getElementById("orcamento-cliente").value = "";
    document.getElementById("orcamento-whatsapp").value = "";
    document.getElementById("orcamento-desconto").value = "0";
    document.getElementById("orcamento-observacoes").value = "";

    atualizarOrcamento();
    await carregarPainel();

  } catch (erro) {
    console.error("Erro ao registrar pedido:", erro);

    alert(
      "Não foi possível registrar o pedido. Confira a conexão e tente novamente."
    );

  } finally {
    botaoRegistrarPedido.disabled = false;
    botaoRegistrarPedido.textContent = "Registrar pedido e pagamento";
  }
}

// ======================================================
// TEMAS JÁ PRODUZIDOS
// UTILIZA A MESMA TABELA DA VITRINE PÚBLICA
// ======================================================

const formularioTema = document.getElementById("form-tema");
const listaTemas = document.getElementById("lista-temas");
const mensagemTema = document.getElementById("mensagem-tema");
const seletorProdutosTema = document.getElementById("tema-produtos");
const pesquisaProdutosTema = document.getElementById("tema-pesquisa-produtos");

// ======================================================
// CARREGAR TEMAS E SEUS VÍNCULOS
// ======================================================

async function carregarTemasAdmin() {
  if (!formularioTema || !listaTemas || !mensagemTema) return;

  mensagemTema.textContent = "Carregando temas...";

  await carregarProdutosParaTemas();

  const { data: temas, error } = await supabaseClient
    .from("temas")
    .select("*")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar temas:", error);

    mensagemTema.textContent =
      "Não foi possível carregar os temas. Confira as permissões da tabela temas.";

    return;
  }

  const { data: relacionamentos, error: erroRelacionamentos } =
    await supabaseClient
      .from(TABELA_VINCULOS_TEMAS)
      .select("tema_id,produto_id");

  if (erroRelacionamentos) {
    console.error(
      "Erro ao carregar vínculos dos temas:",
      erroRelacionamentos
    );

    mensagemTema.textContent =
      'Não foi possível carregar os produtos dos temas. Confira as permissões da tabela "Temas Já Produzidos".';

    return;
  }

  listaTemas.replaceChildren();

  if (!temas || !temas.length) {
    listaTemas.textContent = "Nenhum tema cadastrado ainda.";
    mensagemTema.textContent = "";
    return;
  }

  temas.forEach(tema => {
    const caixa = document.createElement("div");
    caixa.className = "produto";
    caixa.style.marginBottom = "15px";

    const emoji = elemento("span", tema.imagem || "🎀");
    emoji.style.fontSize = "35px";

    const titulo = elemento("h3", tema.nome);

    const descricao = elemento(
      "p",
      tema.descricao || "Sem descrição cadastrada."
    );

    const status = elemento(
      "p",
      tema.ativo ? "Tema ativo" : "Tema inativo"
    );

    const produtosDoTema = (relacionamentos || []).filter(rel =>
      String(rel.tema_id) === String(tema.id)
    );

    const nomesProdutos = produtosDoTema.map(rel => {
      const produto = produtosDisponiveisTemas.find(item =>
        String(item.id) === String(rel.produto_id)
      );

      return produto
        ? produto.nome
        : `Produto #${rel.produto_id}`;
    });

    const listaProdutosDoTema = elemento(
      "p",
      nomesProdutos.length
        ? `Produtos: ${nomesProdutos.join(", ")}`
        : "Nenhum produto vinculado."
    );

    const editar = elemento("button", "Editar tema");
    editar.type = "button";

    editar.addEventListener("click", () => {
      editarTemaAdmin(tema, produtosDoTema);
    });

    const ativar = elemento(
      "button",
      tema.ativo ? "Desativar tema" : "Ativar tema"
    );

    ativar.type = "button";

    ativar.addEventListener("click", async () => {
      ativar.disabled = true;

      const { error } = await supabaseClient
        .from("temas")
        .update({ ativo: !tema.ativo })
        .eq("id", tema.id);

      if (error) {
        console.error("Erro ao alterar tema:", error);
        alert("Não foi possível alterar o status do tema.");
        ativar.disabled = false;
        return;
      }

      await carregarTemasAdmin();
      mensagemTema.textContent = "Status do tema atualizado! 🎀";
    });

    const excluir = elemento("button", "Excluir tema");
    excluir.type = "button";

    excluir.addEventListener("click", async () => {
      if (!confirm(`Deseja excluir o tema "${tema.nome}"?`)) return;

      excluir.disabled = true;

      try {
        const { error: erroVinculos } = await supabaseClient
          .from(TABELA_VINCULOS_TEMAS)
          .delete()
          .eq("tema_id", tema.id);

        if (erroVinculos) throw erroVinculos;

        const { error: erroExclusao } = await supabaseClient
          .from("temas")
          .delete()
          .eq("id", tema.id);

        if (erroExclusao) throw erroExclusao;

        limparFormularioTema();
        await carregarTemasAdmin();

        mensagemTema.textContent = "Tema excluído com sucesso!";

      } catch (erro) {
        console.error("Erro ao excluir tema:", erro);
        alert("Não foi possível excluir o tema.");
        excluir.disabled = false;
      }
    });

    caixa.append(
      emoji,
      titulo,
      descricao,
      status,
      listaProdutosDoTema,
      editar,
      ativar,
      excluir
    );

    listaTemas.appendChild(caixa);
  });

  mensagemTema.textContent = "";
}

// ======================================================
// CARREGAR PRODUTOS DISPONÍVEIS PARA OS TEMAS
// ======================================================

async function carregarProdutosParaTemas() {
  const { data, error } = await supabaseClient
    .from("produtos")
    .select("id,nome,ativo")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar produtos para temas:", error);

    mensagemTema.textContent =
      "Não foi possível carregar os produtos cadastrados.";

    return;
  }

  produtosDisponiveisTemas = data || [];

  mostrarProdutosParaTemas();
}

// ======================================================
// PESQUISA E SELEÇÃO DOS PRODUTOS
// ======================================================

function mostrarProdutosParaTemas() {
  if (!seletorProdutosTema || !pesquisaProdutosTema) return;

  const pesquisa = pesquisaProdutosTema.value
    .toLowerCase()
    .trim();

  seletorProdutosTema.replaceChildren();

  const encontrados = produtosDisponiveisTemas.filter(produto =>
    String(produto.nome || "").toLowerCase().includes(pesquisa)
  );

  if (!encontrados.length) {
    seletorProdutosTema.textContent = "Nenhum produto encontrado.";
    return;
  }

  encontrados.forEach(produto => {
    const linha = document.createElement("label");
    linha.className = "item-selecao-produto";
    linha.style.display = "flex";
    linha.style.alignItems = "center";
    linha.style.gap = "8px";
    linha.style.padding = "8px";
    linha.style.cursor = "pointer";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = produto.id;

    checkbox.checked = produtosSelecionadosTema.has(
      String(produto.id)
    );

    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        produtosSelecionadosTema.add(String(produto.id));
      } else {
        produtosSelecionadosTema.delete(String(produto.id));
      }
    });

    const nome = document.createElement("span");

    nome.textContent =
      `${produto.nome}${produto.ativo ? "" : " (inativo)"}`;

    linha.append(checkbox, nome);
    seletorProdutosTema.appendChild(linha);
  });
}

pesquisaProdutosTema.addEventListener(
  "input",
  mostrarProdutosParaTemas
);

// ======================================================
// EDITAR TEMA
// ======================================================

function editarTemaAdmin(tema, produtosVinculados) {
  document.getElementById("tema-id").value = tema.id;
  document.getElementById("tema-nome").value = tema.nome || "";
  document.getElementById("tema-imagem").value = tema.imagem || "";
  document.getElementById("tema-descricao").value = tema.descricao || "";
  document.getElementById("tema-ativo").checked = Boolean(tema.ativo);

  produtosSelecionadosTema = new Set(
    produtosVinculados.map(item => String(item.produto_id))
  );

  pesquisaProdutosTema.value = "";
  mostrarProdutosParaTemas();

  document.getElementById("btn-salvar-tema").textContent =
    "Salvar alterações do tema";

  mensagemTema.textContent = `Editando o tema: ${tema.nome}`;

  document.getElementById("temas-admin").scrollIntoView({
    behavior: "smooth"
  });
}

// ======================================================
// LIMPAR FORMULÁRIO DE TEMA
// ======================================================

function limparFormularioTema() {
  formularioTema.reset();

  document.getElementById("tema-id").value = "";
  document.getElementById("tema-ativo").checked = true;

  produtosSelecionadosTema.clear();
  pesquisaProdutosTema.value = "";

  mostrarProdutosParaTemas();

  document.getElementById("btn-salvar-tema").textContent =
    "Salvar tema";
}

// ======================================================
// SALVAR TEMA E ATUALIZAR SOMENTE OS VÍNCULOS ALTERADOS
// ======================================================

formularioTema.addEventListener("submit", async event => {
  event.preventDefault();

  const id = document.getElementById("tema-id").value;

  const nome = document
    .getElementById("tema-nome")
    .value.trim();

  const imagem = document
    .getElementById("tema-imagem")
    .value.trim();

  const descricao = document
    .getElementById("tema-descricao")
    .value.trim();

  const ativo = document
    .getElementById("tema-ativo")
    .checked;

  const produtosSelecionados = Array.from(
    produtosSelecionadosTema
  ).map(Number);

  if (!nome || !imagem) {
    mensagemTema.textContent =
      "Informe o nome e o emoji do tema.";
    return;
  }

  const botao = document.getElementById("btn-salvar-tema");

  botao.disabled = true;
  botao.textContent = "Salvando...";
  mensagemTema.textContent = "Salvando tema...";

  try {
    const dadosTema = {
      nome,
      imagem,
      descricao,
      ativo
    };

    let temaSalvo;

    if (id) {
      const { data, error } = await supabaseClient
        .from("temas")
        .update(dadosTema)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      temaSalvo = data;

    } else {
      const { data, error } = await supabaseClient
        .from("temas")
        .insert(dadosTema)
        .select()
        .single();

      if (error) throw error;

      temaSalvo = data;
    }

    const { data: vinculosAtuais, error: erroBuscaVinculos } =
      await supabaseClient
        .from(TABELA_VINCULOS_TEMAS)
        .select("tema_id,produto_id")
        .eq("tema_id", temaSalvo.id);

    if (erroBuscaVinculos) throw erroBuscaVinculos;

    const atuais = (vinculosAtuais || []).map(item =>
      Number(item.produto_id)
    );

    const adicionar = produtosSelecionados.filter(produtoId =>
      !atuais.includes(produtoId)
    );

    const remover = atuais.filter(produtoId =>
      !produtosSelecionados.includes(produtoId)
    );

    if (adicionar.length) {
      const novosVinculos = adicionar.map(produtoId => ({
        tema_id: temaSalvo.id,
        produto_id: produtoId
      }));

      const { error } = await supabaseClient
        .from(TABELA_VINCULOS_TEMAS)
        .insert(novosVinculos);

      if (error) throw error;
    }

    if (remover.length) {
      const { error } = await supabaseClient
        .from(TABELA_VINCULOS_TEMAS)
        .delete()
        .eq("tema_id", temaSalvo.id)
        .in("produto_id", remover);

      if (error) throw error;
    }

    limparFormularioTema();
    await carregarTemasAdmin();

    mensagemTema.textContent =
      "Tema e produtos vinculados salvos com sucesso! 🎀";

  } catch (erro) {
    console.error("Erro ao salvar tema e vínculos:", erro);

    mensagemTema.textContent =
      "Não foi possível salvar o tema ou seus produtos. Confira as permissões da tabela Temas Já Produzidos.";

  } finally {
    botao.disabled = false;

    botao.textContent =
      document.getElementById("tema-id").value
        ? "Salvar alterações do tema"
        : "Salvar tema";
  }
});

// ======================================================
// CANCELAR EDIÇÃO DE TEMA
// ======================================================

document.getElementById("btn-cancelar-tema")
  .addEventListener("click", () => {
    limparFormularioTema();
    mensagemTema.textContent = "Edição cancelada.";
  });

// ======================================================
// INICIALIZAÇÃO
// ======================================================

adicionarCampoKit();

tipoPreco.dispatchEvent(new Event("change"));

atualizarOrcamento();

verificarAdministradora();
