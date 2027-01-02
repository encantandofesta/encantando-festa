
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

let modelosKits = [];
let pedidosCarregados = [];
let produtosOrcamento = [];
let itensOrcamento = [];
let temasOrcamento = [];
let vinculosTemasOrcamento = [];
let idsPedidosConhecidos = new Set();
let monitoramentoPedidos = null;
let verificacaoEmAndamento = false;
let movimentosCarregados = [];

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
  if (!data) return "-";

  const valor = new Date(data);

  if (Number.isNaN(valor.getTime())) return "-";

  return valor.toLocaleDateString("pt-BR");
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

function statusPagamentoPedido(pedido) {
  const total = Number(pedido.valor_total || 0);
  const pago = Number(pedido.valor_pago || 0);

  if (total > 0 && pago >= total) return "pago";
  if (pago > 0) return "parcial";

  return "pendente";
}

function descricaoOpcaoKit(opcao) {
  if (opcao?.descricao) {
    return String(opcao.descricao);
  }

  if (opcao?.quantidade !== undefined && opcao?.quantidade !== null) {
    return `${opcao.quantidade} peças`;
  }

  return "Opção de kit";
}

function normalizarPesquisa(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function criarBotao(texto, acao) {
  const botao = elemento("button", texto);
  botao.type = "button";

  if (acao) {
    botao.addEventListener("click", acao);
  }

  return botao;
}

function criarCampo(rotulo, campo) {
  const grupo = document.createElement("label");

  grupo.style.display = "block";
  grupo.style.marginBottom = "10px";

  grupo.append(elemento("span", rotulo));

  campo.style.display = "block";
  campo.style.width = "100%";
  campo.style.boxSizing = "border-box";
  campo.style.marginTop = "5px";

  grupo.appendChild(campo);

  return grupo;
}

function mensagemAdminTexto(texto) {
  if (mensagemAdmin) {
    mensagemAdmin.textContent = texto;
  }
}

// ======================================================
// CATEGORIAS E BIBLIOTECA DE DESCRIÇÕES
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
    ...new Set([...descricoesBiblioteca, ...descricoesProdutos])
  ];

  if (descricoesProdutos.length) {
    const registros = descricoesProdutos.map(descricao => ({ descricao }));

    const { error } = await supabaseClient
      .from("biblioteca_descricoes")
      .upsert(registros, {
        onConflict: "descricao",
        ignoreDuplicates: true
      });

    if (error) {
      console.warn("Não foi possível importar descrições antigas:", error);
    }
  }

  seletor.replaceChildren();

  const inicial = elemento("option", "Escolher uma descrição salva");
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
  }

  await carregarDescricoesSalvas();
}

document.getElementById("descricao-salva")
  ?.addEventListener("change", function() {
    const campo = document.getElementById("descricao-produto");

    if (campo && this.value) {
      campo.value = this.value;
    }
  });

// ======================================================
// LOGIN E SEGURANÇA
// ======================================================

async function verificarAdministradora() {
  const { data: { user }, error } =
    await supabaseClient.auth.getUser();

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

    if (mensagemLogin) {
      mensagemLogin.textContent =
        "Esta conta não tem acesso ao painel.";
    }

    return false;
  }

  areaLogin.hidden = true;
  painelAdmin.hidden = false;

  try {
    await carregarModelosKits();
    await carregarSugestoesCategorias();
    await carregarDescricoesSalvas();
    await listarProdutosAdmin();
    await carregarProdutosOrcamento();
    await carregarTemasAdmin();
    await carregarPainel();

    iniciarMonitoramentoPedidos();

  } catch (erro) {
    console.error("Erro ao iniciar painel:", erro);
    mensagemAdminTexto(
      "O painel abriu, mas algumas informações não puderam ser carregadas."
    );
  }

  return true;
}

document.getElementById("form-login")
  ?.addEventListener("submit", async event => {
    event.preventDefault();

    if (mensagemLogin) {
      mensagemLogin.textContent = "Verificando acesso...";
    }

    const email = document.getElementById("email-login").value.trim();
    const senha = document.getElementById("senha-login").value;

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
  ?.addEventListener("click", async () => {
    if (monitoramentoPedidos) {
      clearInterval(monitoramentoPedidos);
      monitoramentoPedidos = null;
    }

    verificacaoEmAndamento = false;
    idsPedidosConhecidos.clear();

    document.getElementById("aviso-novo-pedido")?.remove();

    await supabaseClient.auth.signOut();

    painelAdmin.hidden = true;
    areaLogin.hidden = false;

    document.getElementById("form-login").reset();

    if (mensagemLogin) {
      mensagemLogin.textContent = "Você saiu do painel.";
    }
  });

// ======================================================
// PRODUTOS E KITS
// ======================================================

const tipoPreco = document.getElementById("tipo-preco");

function atualizarCamposTipoPreco() {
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
}

tipoPreco.addEventListener("change", atualizarCamposTipoPreco);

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

  const remover = criarBotao("Remover", () => linha.remove());

  linha.append(campoDescricao, valor, remover);

  document.getElementById("lista-kits").appendChild(linha);
}

document.getElementById("btn-adicionar-kit")
  ?.addEventListener("click", () => adicionarCampoKit());

function obterOpcoesKits() {
  const opcoes = [];

  document.querySelectorAll("#lista-kits .opcao-kit")
    .forEach(linha => {
      const descricao = linha.querySelector(".descricao-kit").value.trim();
      const preco = Number(linha.querySelector(".preco-kit").value);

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
  const seletor = document.getElementById("modelo-kit");

  if (!seletor) return;

  const { data, error } = await supabaseClient
    .from("modelos_kits")
    .select("*")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar modelos:", error);
    return;
  }

  modelosKits = data || [];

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
  ?.addEventListener("change", function() {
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
  });

document.getElementById("btn-salvar-modelo-kit")
  ?.addEventListener("click", async () => {
    const nome = document.getElementById("nome-modelo-kit").value.trim();
    const opcoes = obterOpcoesKits();

    if (!nome || !opcoes.length) {
      mensagemAdminTexto(
        "Informe o nome e pelo menos uma opção de kit."
      );
      return;
    }

    if (
      document.querySelectorAll("#lista-kits .opcao-kit").length !==
      opcoes.length
    ) {
      mensagemAdminTexto(
        "Confira a descrição e o preço de todas as opções."
      );
      return;
    }

    const { error } = await supabaseClient
      .from("modelos_kits")
      .upsert({ nome, opcoes }, { onConflict: "nome" });

    if (error) {
      console.error(error);
      mensagemAdminTexto("Não foi possível salvar o modelo.");
      return;
    }

    mensagemAdminTexto("Modelo salvo com sucesso! 🎀");

    document.getElementById("nome-modelo-kit").value = "";

    await carregarModelosKits();
  });

// ======================================================
// CADASTRAR PRODUTO
// ======================================================

formularioProduto.addEventListener("submit", async event => {
  event.preventDefault();

  mensagemAdminTexto("Salvando produto...");

  const nome = document.getElementById("nome-produto").value.trim();
  const categoria = document.getElementById("categoria-produto").value.trim();
  const descricao = document.getElementById("descricao-produto").value.trim();
  const arquivo = document.getElementById("foto-produto").files[0];
  const tipo = tipoPreco.value;

  let preco = 0;
  let opcoesKit = [];

  if (!nome || !categoria || !arquivo || !arquivo.type.startsWith("image/")) {
    mensagemAdminTexto("Confira o nome, a categoria e a foto.");
    return;
  }

  if (tipo === "unidade") {
    preco = Number(document.getElementById("preco-produto").value);

    if (!Number.isFinite(preco) || preco <= 0) {
      mensagemAdminTexto("Informe um preço válido.");
      return;
    }
  } else {
    opcoesKit = obterOpcoesKits();

    if (
      !opcoesKit.length ||
      document.querySelectorAll(".opcao-kit").length !== opcoesKit.length
    ) {
      mensagemAdminTexto(
        "Confira a descrição e o preço de todas as opções de kits."
      );
      return;
    }

    preco = Math.min(...opcoesKit.map(item => item.preco));
  }

  const botao = formularioProduto.querySelector('button[type="submit"]');
  botao.disabled = true;

  try {
    const extensao = arquivo.name.split(".").pop()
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

    mensagemAdminTexto("Produto cadastrado com sucesso! 🎀");

    formularioProduto.reset();

    document.getElementById("lista-kits").replaceChildren();

    tipoPreco.value = "unidade";
    atualizarCamposTipoPreco();

    await listarProdutosAdmin();
    await carregarSugestoesCategorias();
    await carregarDescricoesSalvas();
    await carregarProdutosOrcamento();

  } catch (erro) {
    console.error("Erro ao cadastrar produto:", erro);

    mensagemAdminTexto(
      "Não foi possível cadastrar. Confira as permissões e o armazenamento de fotos."
    );
  } finally {
    botao.disabled = false;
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
    console.error(error);
    listaProdutos.textContent = "Não foi possível carregar os produtos.";
    return;
  }

  listaProdutos.replaceChildren();

  if (!data || !data.length) {
    listaProdutos.textContent = "Ainda não há produtos cadastrados.";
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

    const editar = criarBotao("Editar produto");
    const areaEdicao = document.createElement("div");

    areaEdicao.hidden = true;
    areaEdicao.style.padding = "12px";
    areaEdicao.style.margin = "12px 0";
    areaEdicao.style.border = "1px solid #e5c5d8";
    areaEdicao.style.borderRadius = "10px";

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
      ["kit", "Preço por kit"]
    ].forEach(([valor, texto]) => {
      const opcao = elemento("option", texto);
      opcao.value = valor;
      tipoEdicao.appendChild(opcao);
    });

    tipoEdicao.value = produto.tipo_preco === "kit" ? "kit" : "unidade";

    const precoEdicao = document.createElement("input");
    precoEdicao.type = "number";
    precoEdicao.min = "0.01";
    precoEdicao.step = "0.01";
    precoEdicao.value = produto.preco || "";

    const areaPreco = document.createElement("div");
    areaPreco.appendChild(
      criarCampo("Preço por unidade (R$)", precoEdicao)
    );

    const areaKits = document.createElement("div");
    const listaKits = document.createElement("div");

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

      const campoPreco = document.createElement("input");
      campoPreco.type = "number";
      campoPreco.min = "0.01";
      campoPreco.step = "0.01";
      campoPreco.placeholder = "Preço do kit";
      campoPreco.value = preco;
      campoPreco.className = "preco-kit-edicao";

      linha.append(
        campoDescricao,
        campoPreco,
        criarBotao("Remover", () => linha.remove())
      );

      listaKits.appendChild(linha);
    }

    (Array.isArray(produto.opcoes_kit) ? produto.opcoes_kit : [])
      .forEach(opcao => {
        adicionarKitEdicao(
          descricaoOpcaoKit(opcao),
          opcao.preco
        );
      });

    areaKits.append(
      elemento("p", "Descrições e preços das opções"),
      listaKits,
      criarBotao("Adicionar opção de kit", () => adicionarKitEdicao())
    );

    const fotoEdicao = document.createElement("input");
    fotoEdicao.type = "file";
    fotoEdicao.accept = "image/*";

    function atualizarCamposEdicao() {
      const unidade = tipoEdicao.value === "unidade";

      areaPreco.hidden = !unidade;
      areaKits.hidden = unidade;

      precoEdicao.required = unidade;
      precoEdicao.disabled = !unidade;

      listaKits.querySelectorAll("input").forEach(campo => {
        campo.required = !unidade;
        campo.disabled = unidade;
      });
    }

    tipoEdicao.addEventListener("change", atualizarCamposEdicao);
    atualizarCamposEdicao();

    const salvarEdicao = criarBotao("Salvar alterações");
    const cancelarEdicao = criarBotao("Cancelar", () => {
      areaEdicao.hidden = true;
      editar.hidden = false;
    });

    editar.addEventListener("click", () => {
      areaEdicao.hidden = !areaEdicao.hidden;
      editar.hidden = !areaEdicao.hidden;
    });

    salvarEdicao.addEventListener("click", async () => {
      const nome = nomeEdicao.value.trim();
      const categoria = categoriaEdicao.value.trim();
      const descricao = descricaoEdicao.value.trim();
      const tipo = tipoEdicao.value;

      if (!nome || !categoria) {
        alert("Preencha o nome e a categoria.");
        return;
      }

      let preco = 0;
      let opcoesKit = [];

      if (tipo === "unidade") {
        preco = Number(precoEdicao.value);

        if (!Number.isFinite(preco) || preco <= 0) {
          alert("Informe um preço válido.");
          return;
        }
      } else {
        opcoesKit = [...listaKits.children].map(linha => ({
          descricao: linha.querySelector(".descricao-kit-edicao").value.trim(),
          preco: Number(linha.querySelector(".preco-kit-edicao").value)
        }));

        const validas = opcoesKit.length > 0 &&
          opcoesKit.every(opcao =>
            opcao.descricao &&
            Number.isFinite(opcao.preco) &&
            opcao.preco > 0
          );

        if (!validas) {
          alert("Confira todas as opções de kit.");
          return;
        }

        preco = Math.min(...opcoesKit.map(opcao => opcao.preco));
      }

      const arquivo = fotoEdicao.files[0];

      if (arquivo && !arquivo.type.startsWith("image/")) {
        alert("Escolha uma imagem válida.");
        return;
      }

      salvarEdicao.disabled = true;
      salvarEdicao.textContent = "Salvando...";

      try {
        let imagem = produto.imagem || "";

        if (arquivo) {
          const extensao = arquivo.name.split(".").pop()
            .replace(/[^a-zA-Z0-9]/g, "");

          const nomeArquivo =
            `${Date.now()}-${crypto.randomUUID()}.${extensao}`;

          const { error: erroFoto } = await supabaseClient.storage
            .from("fotos-produtos")
            .upload(nomeArquivo, arquivo);

          if (erroFoto) throw erroFoto;

          imagem = supabaseClient.storage
            .from("fotos-produtos")
            .getPublicUrl(nomeArquivo).data.publicUrl;
        }

        const { error } = await supabaseClient
          .from("produtos")
          .update({
            nome,
            categoria,
            descricao,
            preco,
            tipo_preco: tipo,
            opcoes_kit: opcoesKit,
            imagem
          })
          .eq("id", produto.id);

        if (error) throw error;

        await salvarDescricaoBiblioteca(descricao);

        alert("Produto atualizado com sucesso! 🎀");

        await listarProdutosAdmin();
        await carregarSugestoesCategorias();
        await carregarProdutosOrcamento();

      } catch (erro) {
        console.error(erro);
        alert("Não foi possível salvar as alterações.");

        salvarEdicao.disabled = false;
        salvarEdicao.textContent = "Salvar alterações";
      }
    });

    const ativar = criarBotao(
      produto.ativo ? "Desativar produto" : "Ativar produto",
      async () => {
        const { error } = await supabaseClient
          .from("produtos")
          .update({ ativo: !produto.ativo })
          .eq("id", produto.id);

        if (error) {
          console.error(error);
          alert("Não foi possível alterar o status.");
          return;
        }

        await listarProdutosAdmin();
        await carregarProdutosOrcamento();
      }
    );

    const excluir = criarBotao("Excluir produto", async () => {
      if (!confirm(`Deseja excluir "${produto.nome}"?`)) return;

      const { error: erroVinculos } = await supabaseClient
        .from("tema_produtos")
        .delete()
        .eq("produto_id", produto.id);

      if (erroVinculos) {
        console.error(erroVinculos);
        alert("Não foi possível remover os vínculos do produto com os temas.");
        return;
      }

      const { error } = await supabaseClient
        .from("produtos")
        .delete()
        .eq("id", produto.id);

      if (error) {
        console.error(error);
        alert("Não foi possível excluir o produto.");
        return;
      }

      await listarProdutosAdmin();
      await carregarSugestoesCategorias();
      await carregarDescricoesSalvas();
      await carregarProdutosOrcamento();
    });

    areaEdicao.append(
      criarCampo("Nome do produto", nomeEdicao),
      criarCampo("Categoria", categoriaEdicao),
      criarCampo("Descrição", descricaoEdicao),
      criarCampo("Tipo de preço", tipoEdicao),
      areaPreco,
      areaKits,
      criarCampo("Trocar foto (opcional)", fotoEdicao),
      elemento("small", "Se não escolher outra foto, a foto atual será mantida."),
      salvarEdicao,
      cancelarEdicao
    );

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
// TEMAS JÁ PRODUZIDOS
// ======================================================

async function carregarTemasAdmin() {
  const area = document.getElementById("lista-temas");

  if (!area) return;

  area.textContent = "Carregando temas...";

  const { data, error } = await supabaseClient
    .from("temas")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar temas:", error);
    area.textContent = "Não foi possível carregar os temas.";
    return;
  }

  area.replaceChildren();

  if (!data || !data.length) {
    area.textContent = "Nenhum tema já produzido cadastrado.";
    return;
  }

  const resultadoVinculos = await supabaseClient
    .from("tema_produtos")
    .select("tema_id, produto_id");

  const vinculos = resultadoVinculos.error
    ? []
    : resultadoVinculos.data || [];

  data.forEach(tema => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento("h3", `${tema.imagem || "🎨"} ${tema.nome || "Tema sem nome"}`),
      elemento("p", tema.descricao || ""),
      elemento("p", tema.ativo ? "Ativo na loja" : "Inativo na loja")
    );

    const produtosDoTema = vinculos.filter(v =>
      String(v.tema_id) === String(tema.id)
    );

    caixa.appendChild(
      elemento("p", `Produtos vinculados: ${produtosDoTema.length}`)
    );

    caixa.append(
      criarBotao("Editar tema", () => editarTema(tema)),
      criarBotao(
        tema.ativo ? "Desativar tema" : "Ativar tema",
        async () => {
          const { error } = await supabaseClient
            .from("temas")
            .update({ ativo: !tema.ativo })
            .eq("id", tema.id);

          if (error) {
            console.error(error);
            alert("Não foi possível alterar o tema.");
            return;
          }

          await carregarTemasAdmin();
        }
      ),
      criarBotao("Excluir tema", async () => {
        if (!confirm(`Deseja excluir o tema "${tema.nome}"?`)) return;

        const { error: erroVinculos } = await supabaseClient
          .from("tema_produtos")
          .delete()
          .eq("tema_id", tema.id);

        if (erroVinculos) {
          console.error(erroVinculos);
          alert("Não foi possível remover os produtos vinculados.");
          return;
        }

        const { error } = await supabaseClient
          .from("temas")
          .delete()
          .eq("id", tema.id);

        if (error) {
          console.error(error);
          alert("Não foi possível excluir o tema.");
          return;
        }

        await carregarTemasAdmin();
        await carregarProdutosOrcamento();
      })
    );

    area.appendChild(caixa);
  });
}

function editarTema(tema) {
  document.getElementById("tema-id").value = tema.id;
  document.getElementById("tema-nome").value = tema.nome || "";
  document.getElementById("tema-imagem").value = tema.imagem || "";
  document.getElementById("tema-descricao").value = tema.descricao || "";
  document.getElementById("tema-ativo").checked = Boolean(tema.ativo);

  carregarProdutosParaTema(tema.id);

  document.getElementById("btn-salvar-tema").textContent = "Salvar alterações";

  document.getElementById("temas-admin").scrollIntoView({
    behavior: "smooth"
  });
}

async function carregarProdutosParaTema(temaId = null) {
  const area = document.getElementById("tema-produtos");

  if (!area) return;

  area.textContent = "Carregando produtos...";

  const { data: produtos, error } = await supabaseClient
    .from("produtos")
    .select("id,nome,categoria,ativo")
    .order("nome");

  if (error) {
    console.error(error);
    area.textContent = "Não foi possível carregar os produtos.";
    return;
  }

  let idsSelecionados = [];

  if (temaId) {
    const { data, error: erroVinculos } = await supabaseClient
      .from("tema_produtos")
      .select("produto_id")
      .eq("tema_id", temaId);

    if (erroVinculos) {
      console.error(erroVinculos);
    } else {
      idsSelecionados = (data || []).map(item => String(item.produto_id));
    }
  }

  area.replaceChildren();

  if (!produtos || !produtos.length) {
    area.textContent = "Cadastre produtos antes de vinculá-los aos temas.";
    return;
  }

  produtos.forEach(produto => {
    const linha = document.createElement("label");

    linha.style.display = "block";
    linha.style.padding = "7px";
    linha.style.borderBottom = "1px solid #eee";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = produto.id;
    checkbox.className = "tema-produto-checkbox";
    checkbox.checked = idsSelecionados.includes(String(produto.id));

    linha.append(
      checkbox,
      document.createTextNode(
        ` ${produto.nome} — ${produto.categoria || "Sem categoria"}${produto.ativo ? "" : " (inativo)"}`
      )
    );

    area.appendChild(linha);
  });

  filtrarProdutosDoTema();
}

function filtrarProdutosDoTema() {
  const pesquisa = normalizarPesquisa(
    document.getElementById("tema-pesquisa-produtos")?.value
  );

  document.querySelectorAll("#tema-produtos label").forEach(linha => {
    linha.hidden = !normalizarPesquisa(linha.textContent).includes(pesquisa);
  });
}

document.getElementById("tema-pesquisa-produtos")
  ?.addEventListener("input", filtrarProdutosDoTema);

document.getElementById("btn-cancelar-tema")
  ?.addEventListener("click", () => {
    document.getElementById("form-tema").reset();
    document.getElementById("tema-id").value = "";
    document.getElementById("tema-produtos").replaceChildren();
    document.getElementById("btn-salvar-tema").textContent = "Salvar tema";
    carregarProdutosParaTema();
  });

document.getElementById("form-tema")
  ?.addEventListener("submit", async event => {
    event.preventDefault();

    const id = document.getElementById("tema-id").value;
    const nome = document.getElementById("tema-nome").value.trim();
    const imagem = document.getElementById("tema-imagem").value.trim();
    const descricao = document.getElementById("tema-descricao").value.trim();
    const ativo = document.getElementById("tema-ativo").checked;

    if (!nome || !imagem) {
      document.getElementById("mensagem-tema").textContent =
        "Informe o nome e o emoji do tema.";
      return;
    }

    const idsProdutos = [
      ...document.querySelectorAll(
        "#tema-produtos .tema-produto-checkbox:checked"
      )
    ].map(campo => campo.value);

    const dadosTema = { nome, imagem, descricao, ativo };

    let resultado;

    if (id) {
      resultado = await supabaseClient
        .from("temas")
        .update(dadosTema)
        .eq("id", id)
        .select()
        .single();
    } else {
      resultado = await supabaseClient
        .from("temas")
        .insert(dadosTema)
        .select()
        .single();
    }

    if (resultado.error) {
      console.error(resultado.error);
      document.getElementById("mensagem-tema").textContent =
        "Não foi possível salvar o tema.";
      return;
    }

    const temaSalvo = resultado.data;

    const { error: erroExcluirVinculos } = await supabaseClient
      .from("tema_produtos")
      .delete()
      .eq("tema_id", temaSalvo.id);

    if (erroExcluirVinculos) {
      console.error(erroExcluirVinculos);
      document.getElementById("mensagem-tema").textContent =
        "O tema foi salvo, mas não foi possível atualizar os produtos vinculados.";
      return;
    }

    if (idsProdutos.length) {
      const registros = idsProdutos.map(produtoId => ({
        tema_id: temaSalvo.id,
        produto_id: produtoId
      }));

      const { error: erroInserirVinculos } = await supabaseClient
        .from("tema_produtos")
        .insert(registros);

      if (erroInserirVinculos) {
        console.error(erroInserirVinculos);
        document.getElementById("mensagem-tema").textContent =
          "O tema foi salvo, mas houve um erro ao vincular os produtos.";
        return;
      }
    }

    document.getElementById("mensagem-tema").textContent =
      "Tema salvo com sucesso! 🎀";

    document.getElementById("form-tema").reset();
    document.getElementById("tema-id").value = "";
    document.getElementById("tema-produtos").replaceChildren();
    document.getElementById("btn-salvar-tema").textContent = "Salvar tema";

    await carregarTemasAdmin();
    await carregarProdutosOrcamento();
  });

// ======================================================
// ORÇAMENTO
// ======================================================

const seletorProdutoOrcamento =
  document.getElementById("orcamento-produto");

function criarPesquisaOrcamento() {
  if (!seletorProdutoOrcamento) return;

  if (document.getElementById("orcamento-pesquisa-tema")) return;

  const campo = document.createElement("input");

  campo.type = "search";
  campo.id = "orcamento-pesquisa-tema";
  campo.placeholder = "🔎 Pesquise produto ou tema";
  campo.style.width = "100%";
  campo.style.boxSizing = "border-box";
  campo.style.padding = "12px";
  campo.style.marginBottom = "10px";

  seletorProdutoOrcamento.parentNode.insertBefore(
    campo,
    seletorProdutoOrcamento
  );

  campo.addEventListener("input", mostrarProdutosOrcamento);
}

function mostrarProdutosOrcamento() {
  if (!seletorProdutoOrcamento) return;

  const pesquisa = normalizarPesquisa(
    document.getElementById("orcamento-pesquisa-tema")?.value
  );

  const selecionado = seletorProdutoOrcamento.value;

  seletorProdutoOrcamento.replaceChildren();

  const inicial = elemento(
    "option",
    pesquisa ? "Escolha um produto encontrado" : "Escolher produto cadastrado"
  );

  inicial.value = "";
  seletorProdutoOrcamento.appendChild(inicial);

  const filtrados = produtosOrcamento.filter(produto => {
    const nomeCombina =
      normalizarPesquisa(produto.nome).includes(pesquisa);

    const temasDoProduto = vinculosTemasOrcamento
      .filter(v => String(v.produto_id) === String(produto.id))
      .map(v => temasOrcamento.find(
        tema => String(tema.id) === String(v.tema_id)
      ))
      .filter(Boolean);

    const temaCombina = temasDoProduto.some(tema =>
      normalizarPesquisa(tema.nome).includes(pesquisa)
    );

    return !pesquisa || nomeCombina || temaCombina;
  });

  filtrados.forEach(produto => {
    const opcao = elemento(
      "option",
      `${produto.nome}${produto.ativo ? "" : " (inativo)"}`
    );

    opcao.value = produto.id;
    seletorProdutoOrcamento.appendChild(opcao);
  });

  if (filtrados.some(p => String(p.id) === String(selecionado))) {
    seletorProdutoOrcamento.value = selecionado;
  } else {
    seletorProdutoOrcamento.value = "";
    document.getElementById("orcamento-area-kit").hidden = true;
    document.getElementById("orcamento-kit").replaceChildren();
  }
}

async function carregarProdutosOrcamento() {
  if (!seletorProdutoOrcamento) return;

  criarPesquisaOrcamento();

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .order("nome");

  if (error) {
    console.error(error);
    seletorProdutoOrcamento.replaceChildren(
      elemento("option", "Não foi possível carregar os produtos")
    );
    return;
  }

  produtosOrcamento = data || [];

  const resultadoTemas = await supabaseClient
    .from("temas")
    .select("id,nome");

  temasOrcamento = resultadoTemas.error
    ? []
    : resultadoTemas.data || [];

  const resultadoVinculos = await supabaseClient
    .from("tema_produtos")
    .select("tema_id,produto_id");

  vinculosTemasOrcamento = resultadoVinculos.error
    ? []
    : resultadoVinculos.data || [];

  mostrarProdutosOrcamento();
}

seletorProdutoOrcamento?.addEventListener("change", () => {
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

  if (!lista || !resumo || !campoMensagem) return;

  lista.replaceChildren();

  let subtotal = 0;

  if (!itensOrcamento.length) {
    lista.textContent = "Nenhum item adicionado.";
  }

  itensOrcamento.forEach((item, indice) => {
    const totalItem = item.quantidade * item.preco;
    subtotal += totalItem;

    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento("h4", item.nome),
      elemento(
        "p",
        `${item.quantidade} x ${dinheiro(item.preco)} = ${dinheiro(totalItem)}`
      ),
      criarBotao("Remover item", () => {
        itensOrcamento.splice(indice, 1);
        atualizarOrcamento();
      })
    );

    lista.appendChild(caixa);
  });

  const campoDesconto = document.getElementById("orcamento-desconto");
  let desconto = Math.max(0, Number(campoDesconto.value) || 0);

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

  const cliente = document.getElementById("orcamento-cliente").value.trim();
  const observacoes = document.getElementById("orcamento-observacoes").value.trim();

  const linhas = itensOrcamento.map(item =>
    `${item.nome} — ${item.quantidade} x ${dinheiro(item.preco)} = ${dinheiro(item.quantidade * item.preco)}`
  );

  let mensagem = `🎀 *ENCANTANDO FESTA*

`;

  if (cliente) mensagem += `Cliente: ${cliente}

`;

  mensagem += `Segue abaixo o orçamento com os itens e valores solicitados:

`;

  mensagem += linhas.length
    ? linhas.join("\n")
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
  ?.addEventListener("click", () => {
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

      const kit = (produto.opcoes_kit || [])[indice];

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
  ?.addEventListener("click", () => {
    const nome = document.getElementById("orcamento-item-nome").value.trim();
    const quantidade = Number(
      document.getElementById("orcamento-item-quantidade").value
    );
    const preco = Number(
      document.getElementById("orcamento-item-preco").value
    );

    if (!nome || !Number.isInteger(quantidade) || quantidade < 1 ||
        !Number.isFinite(preco) || preco <= 0) {
      alert("Confira o nome, a quantidade e o preço do item.");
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
    ?.addEventListener("input", atualizarOrcamento);
});

document.getElementById("orcamento-copiar")
  ?.addEventListener("click", async () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item.");
      return;
    }

    const campo = document.getElementById("orcamento-mensagem");

    try {
      await navigator.clipboard.writeText(campo.value);
      alert("Mensagem copiada! 🎀");
    } catch (erro) {
      campo.focus();
      campo.select();

      if (document.execCommand("copy")) {
        alert("Mensagem copiada! 🎀");
      } else {
        alert("Selecione e copie a mensagem.");
      }
    }
  });

document.getElementById("orcamento-whatsapp-enviar")
  ?.addEventListener("click", () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item.");
      return;
    }

    let telefone = document.getElementById("orcamento-whatsapp")
      .value.replace(/\D/g, "");

    if (telefone && telefone.length <= 11) {
      telefone = "55" + telefone;
    }

    if (telefone && (telefone.length < 12 || telefone.length > 13)) {
      alert("Confira o número de WhatsApp.");
      return;
    }

    const destino = telefone || WHATSAPP_LOJA;
    const mensagem = document.getElementById("orcamento-mensagem").value;

    window.open(
      `https://wa.me/${destino}?text=${encodeURIComponent(mensagem)}`,
      "_blank"
    );
  });

document.getElementById("orcamento-limpar")
  ?.addEventListener("click", () => {
    if (
      itensOrcamento.length &&
      !confirm("Deseja limpar todos os itens deste orçamento?")
    ) {
      return;
    }

    itensOrcamento = [];

    [
      "orcamento-cliente",
      "orcamento-whatsapp",
      "orcamento-item-nome",
      "orcamento-item-preco",
      "orcamento-observacoes"
    ].forEach(id => {
      document.getElementById(id).value = "";
    });

    document.getElementById("orcamento-quantidade").value = "1";
    document.getElementById("orcamento-item-quantidade").value = "1";
    document.getElementById("orcamento-desconto").value = "0";
    document.getElementById("orcamento-produto").value = "";
    document.getElementById("orcamento-area-kit").hidden = true;
    document.getElementById("orcamento-kit").replaceChildren();

    atualizarOrcamento();
  });

// ======================================================
// REGISTRAR ORÇAMENTO COMO PEDIDO
// ======================================================

async function registrarPedidoOrcamento() {
  if (!itensOrcamento.length) {
    alert("Adicione pelo menos um item.");
    return;
  }

  const cliente = document.getElementById("orcamento-cliente").value.trim();

  const whatsapp = document.getElementById("orcamento-whatsapp")
    .value.trim().replace(/\D/g, "");

  if (!cliente) {
    alert("Informe o nome da cliente para registrar o pedido.");
    return;
  }

  const subtotal = itensOrcamento.reduce(
    (soma, item) => soma + item.quantidade * item.preco,
    0
  );

  const desconto = Math.max(
    0,
    Number(document.getElementById("orcamento-desconto").value) || 0
  );

  const total = Math.max(0, subtotal - desconto);

  if (total <= 0) {
    alert("O total precisa ser maior que zero.");
    return;
  }

  const sugestaoEntrada = (total * 0.5).toFixed(2);

  const valorDigitado = prompt(
    `Quanto a cliente está pagando agora?\n` +
    `Entrada sugerida de 50%: ${dinheiro(sugestaoEntrada)}\n` +
    `Total: ${dinheiro(total)}`,
    sugestaoEntrada
  );

  if (valorDigitado === null) return;

  const valorPago = Number(valorDigitado.replace(",", "."));

  if (
    !Number.isFinite(valorPago) ||
    valorPago < 0 ||
    valorPago > total
  ) {
    alert("Informe um valor entre zero e o total do pedido.");
    return;
  }

  const observacoes = document
    .getElementById("orcamento-observacoes").value.trim();

  const produtos = itensOrcamento.map(item => ({
    nome: item.nome,
    quantidade: item.quantidade,
    preco: item.preco,
    subtotal: item.quantidade * item.preco
  }));

  const statusPagamento =
    valorPago >= total ? "pago" : valorPago > 0 ? "parcial" : "pendente";

  const { data, error } = await supabaseClient
    .from("pedidos")
    .insert({
      cliente_nome: cliente,
      cliente_whatsapp: whatsapp,
      tema_festa: "Orçamento Encantando Festa",
      produtos,
      valor_total: total,
      valor_pago: valorPago,
      status_pagamento: statusPagamento,
      forma_pagamento: valorPago > 0 ? "Pagamento inicial" : null,
      status: "pedido_feito",
      observacoes
    })
    .select()
    .single();

  if (error) {
    console.error(error);
    alert("Não foi possível registrar o pedido.");
    return;
  }

  if (valorPago > 0) {
    const { error: erroMovimento } = await supabaseClient
      .from("movimentacoes_financeiras")
      .insert({
        tipo: "entrada",
        descricao: `Entrada do pedido #${data.numero_pedido || data.id}`,
        valor: valorPago,
        pedido_id: data.id,
        data_movimentacao: new Date().toISOString()
      });

    if (erroMovimento) {
      console.error(erroMovimento);

      alert(
        "O pedido foi criado, mas a entrada não foi registrada no financeiro. Confira antes de lançar novamente."
      );
    }
  }

  alert(
    `Pedido registrado!\n\n` +
    `Total: ${dinheiro(total)}\n` +
    `Recebido: ${dinheiro(valorPago)}\n` +
    `Falta receber: ${dinheiro(total - valorPago)}`
  );

  itensOrcamento = [];

  [
    "orcamento-cliente",
    "orcamento-whatsapp",
    "orcamento-observacoes"
  ].forEach(id => {
    document.getElementById(id).value = "";
  });

  document.getElementById("orcamento-desconto").value = "0";

  atualizarOrcamento();
  await atualizarPainelCompleto();
}

// O HTML original não tinha o botão de registrar pedido.
// Este botão é criado automaticamente para não exigir alteração no HTML.

function criarBotaoRegistrarOrcamento() {
  const area = document.getElementById("orcamento-admin");

  if (!area || document.getElementById("orcamento-registrar-pedido")) {
    return;
  }

  const botao = criarBotao(
    "Registrar orçamento como pedido",
    registrarPedidoOrcamento
  );

  botao.id = "orcamento-registrar-pedido";
  botao.style.marginTop = "10px";

  document.getElementById("orcamento-limpar")
    .insertAdjacentElement("afterend", botao);
}

// ======================================================
// PEDIDOS E CONTROLE DE PAGAMENTOS
// ======================================================

async function carregarPedidos() {
  const area = document.getElementById("lista-pedidos");

  if (!area) return;

  area.textContent = "Carregando pedidos...";

  const { data, error } = await supabaseClient
    .from("pedidos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error(error);
    area.textContent = "Não foi possível carregar os pedidos.";
    return;
  }

  pedidosCarregados = data || [];

  const resultadoMovimentos = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*")
    .eq("tipo", "entrada")
    .not("pedido_id", "is", null)
    .order("data_movimentacao", { ascending: false });

  const movimentos = resultadoMovimentos.error
    ? []
    : resultadoMovimentos.data || [];

  if (resultadoMovimentos.error) {
    console.error(resultadoMovimentos.error);
  }

  area.replaceChildren();

  const resumo = document.createElement("div");
  resumo.className = "resumo-pedidos";

  const vendas = pedidosCarregados.filter(pedidoEhVenda);

  const totalVendas = vendas.reduce(
    (soma, p) => soma + Number(p.valor_total || 0),
    0
  );

  const totalRecebido = vendas.reduce(
    (soma, p) => soma + Number(p.valor_pago || 0),
    0
  );

  const totalFalta = vendas.reduce(
    (soma, p) => soma + Math.max(
      0,
      Number(p.valor_total || 0) - Number(p.valor_pago || 0)
    ),
    0
  );

  resumo.append(
    elemento("p", `Vendas: ${dinheiro(totalVendas)}`),
    elemento("p", `Recebido: ${dinheiro(totalRecebido)}`),
    elemento("p", `Falta receber: ${dinheiro(totalFalta)}`)
  );

  area.appendChild(resumo);

  const filtro = document.createElement("select");

  [
    ["", "Todos os pagamentos"],
    ["pendente", "Aguardando pagamento"],
    ["parcial", "Pagamento parcial"],
    ["pago", "Totalmente pago"]
  ].forEach(([valor, texto]) => {
    const opcao = elemento("option", texto);
    opcao.value = valor;
    filtro.appendChild(opcao);
  });

  area.appendChild(criarCampo("Filtrar pedidos por pagamento", filtro));

  const lista = document.createElement("div");
  area.appendChild(lista);

  function desenharPedidos() {
    lista.replaceChildren();

    const exibidos = pedidosCarregados.filter(pedido => {
      return !filtro.value ||
        statusPagamentoPedido(pedido) === filtro.value;
    });

    if (!exibidos.length) {
      lista.textContent = "Nenhum pedido encontrado.";
      return;
    }

    exibidos.forEach(pedido => {
      const caixa = document.createElement("div");
      caixa.className = "produto pedido-admin";
      caixa.style.marginBottom = "15px";
      caixa.style.padding = "14px";

      const numero = pedido.numero_pedido || pedido.id;
      const total = Number(pedido.valor_total || 0);
      const pago = Number(pedido.valor_pago || 0);
      const falta = Math.max(0, total - pago);
      const statusPagamento = statusPagamentoPedido(pedido);

      caixa.append(
        elemento("h3", `Pedido #${numero} — ${pedido.cliente_nome || "Cliente"}`),
        elemento("p", `WhatsApp: ${pedido.cliente_whatsapp || "-"}`),
        elemento("p", `Data: ${dataBR(pedido.criado_em)}`),
        elemento("p", `Tema: ${pedido.tema_festa || "-"}`),
        elemento("p", `Status do pedido: ${pedido.status || "-"}`),
        elemento("p", `Valor total: ${dinheiro(total)}`),
        elemento("p", `Valor recebido: ${dinheiro(pago)}`),
        elemento("p", `Saldo restante: ${dinheiro(falta)}`),
        elemento(
          "p",
          `Pagamento: ${
            statusPagamento === "pago"
              ? "PAGO TOTALMENTE"
              : statusPagamento === "parcial"
                ? "PAGAMENTO PARCIAL"
                : "AGUARDANDO PAGAMENTO"
          }`
        )
      );

      const tituloHistorico = elemento("h4", "Histórico de pagamentos");
      const historico = document.createElement("div");

      const movimentosPedido = movimentos.filter(m =>
        String(m.pedido_id) === String(pedido.id)
      );

      if (movimentosPedido.length) {
        movimentosPedido.forEach(movimento => {
          historico.appendChild(
            elemento(
              "p",
              `${dataBR(movimento.data_movimentacao)} — ${dinheiro(movimento.valor)} — ${movimento.descricao || "Pagamento recebido"}`
            )
          );
        });
      } else {
        historico.textContent = "Nenhum pagamento registrado no histórico.";
      }

      const botaoPagamento = criarBotao("Registrar pagamento", async () => {
        if (falta <= 0) {
          alert("Este pedido já está totalmente pago.");
          return;
        }

        const digitado = prompt(
          `Valor recebido agora:\nSaldo restante: ${dinheiro(falta)}`,
          falta.toFixed(2)
        );

        if (digitado === null) return;

        const valor = Number(digitado.replace(",", "."));

        if (!Number.isFinite(valor) || valor <= 0 || valor > falta) {
          alert("Informe um valor maior que zero e até o saldo restante.");
          return;
        }

        const forma = prompt(
          "Forma de pagamento (Pix, cartão, dinheiro etc.):",
          "Pix"
        );

        if (forma === null) return;

        const novoPago = pago + valor;
        const novoStatus = novoPago >= total ? "pago" : "parcial";

        const { data: movimento, error: erroMovimento } =
          await supabaseClient
            .from("movimentacoes_financeiras")
            .insert({
              tipo: "entrada",
              descricao: `Pagamento do pedido #${numero} — ${forma.trim() || "Não informado"}`,
              valor,
              pedido_id: pedido.id,
              data_movimentacao: new Date().toISOString()
            })
            .select()
            .single();

        if (erroMovimento) {
          console.error(erroMovimento);
          alert("Não foi possível registrar a entrada no financeiro.");
          return;
        }

        const { error: erroPedido } = await supabaseClient
          .from("pedidos")
          .update({
            valor_pago: novoPago,
            status_pagamento: novoStatus,
            forma_pagamento: forma.trim() || "Não informado"
          })
          .eq("id", pedido.id);

        if (erroPedido) {
          console.error(erroPedido);

          // Tenta desfazer a movimentação para evitar entrada sem atualização do pedido.
          if (movimento?.id) {
            await supabaseClient
              .from("movimentacoes_financeiras")
              .delete()
              .eq("id", movimento.id);
          }

          alert("Não foi possível atualizar o pedido. A entrada foi desfeita quando possível.");
          return;
        }

        alert(
          novoStatus === "pago"
            ? "Pedido totalmente pago! 🎉"
            : `Pagamento registrado! Falta receber ${dinheiro(total - novoPago)}.`
        );

        await atualizarPainelCompleto();
      });

      const seletorStatus = document.createElement("select");

      [
        ["pedido_feito", "Pedido feito"],
        ["em_producao", "Em produção"],
        ["finalizado", "Finalizado"],
        ["cancelado", "Cancelado"]
      ].forEach(([valor, texto]) => {
        const opcao = elemento("option", texto);
        opcao.value = valor;
        seletorStatus.appendChild(opcao);
      });

      seletorStatus.value = pedido.status || "pedido_feito";

      const salvarStatus = criarBotao("Atualizar status", async () => {
        const { error } = await supabaseClient
          .from("pedidos")
          .update({ status: seletorStatus.value })
          .eq("id", pedido.id);

        if (error) {
          console.error(error);
          alert("Não foi possível atualizar o status.");
          return;
        }

        await atualizarPainelCompleto();
      });

      const botaoWhatsApp = criarBotao(
        "Falar com a cliente no WhatsApp",
        () => abrirWhatsAppPedido(pedido)
      );

      caixa.append(
        tituloHistorico,
        historico,
        botaoPagamento,
        elemento("p", "Alterar andamento do pedido:"),
        seletorStatus,
        salvarStatus,
        botaoWhatsApp,
        criarBotao("Gerar PDF do pedido", () => gerarPDFPedido(pedido))
      );

      lista.appendChild(caixa);
    });
  }

  filtro.addEventListener("change", desenharPedidos);
  desenharPedidos();
}

// ======================================================
// CLIENTES
// ======================================================

async function carregarClientes() {
  const area = document.getElementById("lista-clientes");

  if (!area) return;

  area.textContent = "Carregando clientes...";

  const { data, error } = await supabaseClient
    .from("clientes")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error(error);
    area.textContent = "Não foi possível carregar os clientes.";
    return;
  }

  area.replaceChildren();

  if (!data || !data.length) {
    area.textContent = "Ainda não há clientes cadastradas.";
    return;
  }

  data.forEach(cliente => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento("h3", cliente.nome || "Cliente"),
      elemento("p", `WhatsApp: ${cliente.whatsapp || "-"}`),
      elemento("p", `Cadastro: ${dataBR(cliente.criado_em)}`)
    );

    area.appendChild(caixa);
  });
}

// ======================================================
// FINANCEIRO
// ======================================================

function prepararFormularioFinanceiro() {
  const area = document.getElementById("resumo-financeiro");

  if (!area || document.getElementById("form-financeiro")) return;

  const formulario = document.createElement("form");
  formulario.id = "form-financeiro";
  formulario.className = "produto";

  const titulo = elemento("h3", "Registrar entrada ou despesa");

  const tipo = document.createElement("select");
  tipo.id = "tipo-movimentacao";

  [
    ["entrada", "Entrada de dinheiro"],
    ["saida", "Despesa / Saída"]
  ].forEach(([valor, texto]) => {
    const opcao = elemento("option", texto);
    opcao.value = valor;
    tipo.appendChild(opcao);
  });

  const descricao = document.createElement("input");
  descricao.type = "text";
  descricao.id = "descricao-movimentacao";
  descricao.placeholder = "Ex.: Compra de material";
  descricao.required = true;

  const valor = document.createElement("input");
  valor.type = "number";
  valor.id = "valor-movimentacao";
  valor.min = "0.01";
  valor.step = "0.01";
  valor.placeholder = "Valor em reais";
  valor.required = true;

  const botao = document.createElement("button");
  botao.type = "submit";
  botao.textContent = "Registrar movimentação";

  formulario.append(
    titulo,
    criarCampo("Tipo de movimentação", tipo),
    criarCampo("Descrição", descricao),
    criarCampo("Valor (R$)", valor),
    botao
  );

  const resumo = document.createElement("div");
  resumo.id = "financeiro-indicadores";

  const lista = document.createElement("div");
  lista.id = "lista-financeiro";

  area.append(
    formulario,
    resumo,
    elemento("h3", "Histórico financeiro"),
    lista
  );

  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    const tipo = document.getElementById("tipo-movimentacao").value;
    const descricao = document.getElementById("descricao-movimentacao").value.trim();
    const valor = Number(document.getElementById("valor-movimentacao").value);

    if (!descricao || !Number.isFinite(valor) || valor <= 0) {
      alert("Informe uma descrição e um valor válido.");
      return;
    }

    const { error } = await supabaseClient
      .from("movimentacoes_financeiras")
      .insert({
        tipo,
        descricao,
        valor,
        data_movimentacao: new Date().toISOString()
      });

    if (error) {
      console.error(error);
      alert("Não foi possível registrar a movimentação.");
      return;
    }

    alert("Movimentação registrada com sucesso!");

    formulario.reset();

    await atualizarPainelCompleto();
  });
}

async function carregarFinanceiro() {
  prepararFormularioFinanceiro();

  const resultado = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*")
    .order("data_movimentacao", { ascending: false });

  if (resultado.error) {
    console.error(resultado.error);
    return;
  }

  movimentosCarregados = resultado.data || [];

  const entradas = movimentosCarregados
    .filter(item => item.tipo === "entrada")
    .reduce((soma, item) => soma + Number(item.valor || 0), 0);

  const saidas = movimentosCarregados
    .filter(item => item.tipo === "saida")
    .reduce((soma, item) => soma + Number(item.valor || 0), 0);

  const resumo = document.getElementById("financeiro-indicadores");

  if (resumo) {
    resumo.replaceChildren(
      elemento("p", `Total recebido: ${dinheiro(entradas)}`),
      elemento("p", `Total de despesas: ${dinheiro(saidas)}`),
      elemento("h3", `Saldo financeiro: ${dinheiro(entradas - saidas)}`)
    );
  }

  const area = document.getElementById("lista-financeiro");

  if (!area) return;

  area.replaceChildren();

  if (!movimentosCarregados.length) {
    area.textContent = "Nenhuma movimentação financeira registrada.";
    return;
  }

  movimentosCarregados.forEach(movimento => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    const tipo = movimento.tipo === "entrada" ? "ENTRADA" : "SAÍDA";

    caixa.append(
      elemento("strong", `${tipo}: ${dinheiro(movimento.valor)}`),
      elemento("p", movimento.descricao || "Sem descrição"),
      elemento("p", `Data: ${dataBR(movimento.data_movimentacao)}`)
    );

    if (movimento.pedido_id) {
      caixa.appendChild(
        elemento("p", `Vinculado ao pedido #${movimento.pedido_id}`)
      );
    }

    area.appendChild(caixa);
  });
}

// ======================================================
// VISITAS DA LOJA
// ======================================================

async function carregarVisitas() {
  const area = document.getElementById("resumo-visitas");

  if (!area) return;

  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);

  const inicioMes = new Date(
    inicioHoje.getFullYear(),
    inicioHoje.getMonth(),
    1
  );

  const [total, hoje, mes] = await Promise.all([
    supabaseClient
      .from("visitas_loja")
      .select("*", { count: "exact", head: true }),

    supabaseClient
      .from("visitas_loja")
      .select("*", { count: "exact", head: true })
      .gte("criado_em", inicioHoje.toISOString()),

    supabaseClient
      .from("visitas_loja")
      .select("*", { count: "exact", head: true })
      .gte("criado_em", inicioMes.toISOString())
  ]);

  if (total.error) {
    console.error(total.error);
    area.textContent = "Não foi possível carregar as visitas.";
    return;
  }

  area.replaceChildren(
    elemento("h3", `Total de visitas: ${total.count || 0}`),
    elemento("p", `Visitas hoje: ${hoje.count || 0}`),
    elemento("p", `Visitas neste mês: ${mes.count || 0}`)
  );
}

// ======================================================
// DASHBOARD
// ======================================================

async function atualizarDashboard() {
  const area = document.getElementById("resumo-dashboard");

  if (!area) return;

  const resultado = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*");

  if (resultado.error) {
    console.error(resultado.error);
    area.textContent = "Não foi possível atualizar o resumo.";
    return;
  }

  const movimentos = resultado.data || [];

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();

  const inicioMes = new Date(
    hoje.getFullYear(),
    hoje.getMonth(),
    1
  );

  function somarPeriodo(lista, inicio) {
    return lista
      .filter(item => new Date(item.data_movimentacao) >= inicio)
      .reduce((soma, item) => soma + Number(item.valor || 0), 0);
  }

  const entradas = movimentos.filter(item => item.tipo === "entrada");
  const saidas = movimentos.filter(item => item.tipo === "saida");

  const entradasHoje = somarPeriodo(entradas, hoje);
  const entradasSemana = somarPeriodo(entradas, semana);
  const entradasMes = somarPeriodo(entradas, inicioMes);
  const saidasMes = somarPeriodo(saidas, inicioMes);

  const pedidosAndamento = pedidosCarregados.filter(pedido =>
    ["pedido_feito", "em_producao"].includes(pedido.status)
  ).length;

  const vendas = pedidosCarregados.filter(pedidoEhVenda);

  const totalVendido = vendas.reduce(
    (soma, pedido) => soma + Number(pedido.valor_total || 0),
    0
  );

  const totalFalta = vendas.reduce(
    (soma, pedido) => soma + Math.max(
      0,
      Number(pedido.valor_total || 0) - Number(pedido.valor_pago || 0)
    ),
    0
  );

  area.replaceChildren(
    elemento("h3", `Pedidos em andamento: ${pedidosAndamento}`),
    elemento("p", `Faturamento em vendas: ${dinheiro(totalVendido)}`),
    elemento("p", `Entradas hoje: ${dinheiro(entradasHoje)}`),
    elemento("p", `Entradas nesta semana: ${dinheiro(entradasSemana)}`),
    elemento("p", `Entradas neste mês: ${dinheiro(entradasMes)}`),
    elemento("p", `Despesas neste mês: ${dinheiro(saidasMes)}`),
    elemento("p", `Saldo deste mês: ${dinheiro(entradasMes - saidasMes)}`),
    elemento("p", `Vendas ainda não recebidas: ${dinheiro(totalFalta)}`)
  );
}

// ======================================================
// RELATÓRIOS MENSAIS
// ======================================================

async function atualizarRelatorios() {
  const area = document.getElementById("relatorio-vendas");

  if (!area) return;

  const [resultadoPedidos, resultadoMovimentos] = await Promise.all([
    supabaseClient
      .from("pedidos")
      .select("id,valor_total,valor_pago,status,criado_em"),

    supabaseClient
      .from("movimentacoes_financeiras")
      .select("tipo,valor,data_movimentacao")
  ]);

  if (resultadoPedidos.error) {
    console.error(resultadoPedidos.error);
  }

  if (resultadoMovimentos.error) {
    console.error(resultadoMovimentos.error);
  }

  const pedidos = resultadoPedidos.data || [];
  const movimentos = resultadoMovimentos.data || [];

  const meses = new Map();

  function chaveMes(data) {
    const dataObj = new Date(data);

    if (Number.isNaN(dataObj.getTime())) return null;

    return `${dataObj.getFullYear()}-${String(
      dataObj.getMonth() + 1
    ).padStart(2, "0")}`;
  }

  function nomeMes(chave) {
    const [ano, mes] = chave.split("-");
    const data = new Date(Number(ano), Number(mes) - 1, 1);

    return data.toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric"
    });
  }

  function garantirMes(chave) {
    if (!meses.has(chave)) {
      meses.set(chave, {
        vendas: 0,
        recebido: 0,
        despesas: 0,
        pedidos: 0
      });
    }

    return meses.get(chave);
  }

  pedidos.filter(pedidoEhVenda).forEach(pedido => {
    const chave = chaveMes(pedido.criado_em);

    if (!chave) return;

    const mes = garantirMes(chave);

    mes.vendas += Number(pedido.valor_total || 0);
    mes.pedidos += 1;
  });

  movimentos.forEach(movimento => {
    const chave = chaveMes(movimento.data_movimentacao);

    if (!chave) return;

    const mes = garantirMes(chave);

    if (movimento.tipo === "entrada") {
      mes.recebido += Number(movimento.valor || 0);
    } else if (movimento.tipo === "saida") {
      mes.despesas += Number(movimento.valor || 0);
    }
  });

  const ordenados = [...meses.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]));

  area.replaceChildren();

  if (!ordenados.length) {
    area.textContent = "Ainda não há dados para gerar relatórios.";
    return;
  }

  const titulo = elemento("h3", "Relatório de faturamento por mês");
  area.appendChild(titulo);

  ordenados.forEach(([chave, dados]) => {
    const saldo = dados.recebido - dados.despesas;
    const falta = Math.max(0, dados.vendas - dados.recebido);

    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento("h4", nomeMes(chave)),
      elemento("p", `Pedidos registrados: ${dados.pedidos}`),
      elemento("p", `Faturamento em vendas: ${dinheiro(dados.vendas)}`),
      elemento("p", `Dinheiro recebido: ${dinheiro(dados.recebido)}`),
      elemento("p", `Despesas: ${dinheiro(dados.despesas)}`),
      elemento("p", `Saldo recebido menos despesas: ${dinheiro(saldo)}`),
      elemento("p", `Vendas ainda não recebidas: ${dinheiro(falta)}`)
    );

    area.appendChild(caixa);
  });

  const maiorFaturamento = [...ordenados]
    .sort((a, b) => b[1].vendas - a[1].vendas)[0];

  const maiorDespesa = [...ordenados]
    .sort((a, b) => b[1].despesas - a[1].despesas)[0];

  const comparativo = document.createElement("div");
  comparativo.className = "produto";

  comparativo.append(
    elemento("h3", "Comparativo dos meses"),
    elemento(
      "p",
      `Maior faturamento: ${nomeMes(maiorFaturamento[0])} — ${dinheiro(maiorFaturamento[1].vendas)}`
    ),
    elemento(
      "p",
      `Maior despesa: ${nomeMes(maiorDespesa[0])} — ${dinheiro(maiorDespesa[1].despesas)}`
    )
  );

  area.prepend(comparativo);
}

// ======================================================
// PAINEL COMPLETO
// ======================================================

async function carregarPainel() {
  await Promise.all([
    carregarPedidos(),
    carregarClientes(),
    carregarFinanceiro(),
    carregarVisitas()
  ]);

  await atualizarDashboard();
  await atualizarRelatorios();
}

async function atualizarPainelCompleto() {
  await carregarPainel();
}

// ======================================================
// NOTIFICAÇÕES DE NOVOS PEDIDOS
// ======================================================

function iniciarMonitoramentoPedidos() {
  if (monitoramentoPedidos) {
    clearInterval(monitoramentoPedidos);
  }

  idsPedidosConhecidos = new Set(
    pedidosCarregados.map(pedido => String(pedido.id))
  );

  monitoramentoPedidos = setInterval(
    verificarNovosPedidos,
    15000
  );
}

let audioPedidos = null;

function liberarSomPedidos() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  try {
    if (!audioPedidos) {
      audioPedidos = new AudioContextClass();
    }

    if (audioPedidos.state === "suspended") {
      audioPedidos.resume().catch(console.warn);
    }
  } catch (erro) {
    console.warn("Não foi possível preparar o som:", erro);
  }
}

document.addEventListener("click", liberarSomPedidos, { once: true });
document.addEventListener("keydown", liberarSomPedidos, { once: true });

function tocarSomNovoPedido() {
  if (!audioPedidos || audioPedidos.state !== "running") return;

  try {
    const agora = audioPedidos.currentTime;
    const oscilador = audioPedidos.createOscillator();
    const volume = audioPedidos.createGain();

    oscilador.type = "sine";
    oscilador.frequency.setValueAtTime(880, agora);
    oscilador.frequency.setValueAtTime(1174, agora + 0.18);

    volume.gain.setValueAtTime(0.001, agora);
    volume.gain.linearRampToValueAtTime(0.25, agora + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.001, agora + 0.5);

    oscilador.connect(volume);
    volume.connect(audioPedidos.destination);

    oscilador.start(agora);
    oscilador.stop(agora + 0.5);
  } catch (erro) {
    console.error(erro);
  }
}

function mostrarNotificacaoNovoPedido(pedidos) {
  let aviso = document.getElementById("aviso-novo-pedido");

  if (!aviso) {
    aviso = document.createElement("div");
    aviso.id = "aviso-novo-pedido";

    aviso.style.background = "#fff0f7";
    aviso.style.border = "2px solid #c76ba8";
    aviso.style.borderRadius = "12px";
    aviso.style.padding = "15px";
    aviso.style.margin = "15px 0";
    aviso.style.color = "#633d59";

    document.getElementById("painel-admin").prepend(aviso);
  }

  const titulo = elemento("h3", "🔔 Novo pedido recebido!");

  const mensagem = elemento(
    "p",
    pedidos.map(p =>
      `Pedido #${p.numero_pedido || p.id} — ${p.cliente_nome || "Cliente"}`
    ).join(" | ")
  );

  aviso.replaceChildren(
    titulo,
    mensagem,
    criarBotao("Ver pedidos", () => {
      document.getElementById("pedidos-admin").scrollIntoView({
        behavior: "smooth"
      });
    }),
    criarBotao("Fechar aviso", () => aviso.remove())
  );
}

async function verificarNovosPedidos() {
  if (verificacaoEmAndamento || painelAdmin.hidden) return;

  verificacaoEmAndamento = true;

  try {
    const { data, error } = await supabaseClient
      .from("pedidos")
      .select("id,numero_pedido,cliente_nome,criado_em,tema_festa")
      .order("criado_em", { ascending: false })
      .limit(30);

    if (error) {
      console.error(error);
      return;
    }

    const novos = [];

    (data || []).forEach(pedido => {
      const id = String(pedido.id);

      if (idsPedidosConhecidos.has(id)) return;

      idsPedidosConhecidos.add(id);

      if (pedido.tema_festa === "Orçamento Encantando Festa") return;

      novos.push(pedido);
    });

    if (novos.length) {
      tocarSomNovoPedido();
      mostrarNotificacaoNovoPedido(novos);
      await atualizarPainelCompleto();
    }

  } catch (erro) {
    console.error(erro);
  } finally {
    verificacaoEmAndamento = false;
  }
}

// ======================================================
// WHATSAPP E PDF DOS PEDIDOS
// ======================================================

function abrirWhatsAppPedido(pedido) {
  let telefone = String(pedido.cliente_whatsapp || "")
    .replace(/\D/g, "");

  if (!telefone) {
    alert("Este pedido não possui WhatsApp cadastrado.");
    return;
  }

  if (!telefone.startsWith("55")) {
    telefone = `55${telefone}`;
  }

  const mensagem =
    `Olá, ${pedido.cliente_nome || "tudo bem"}! ` +
    `Estou entrando em contato sobre seu pedido na Encantando Festa.`;

  window.open(
    `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`,
    "_blank"
  );
}

function gerarPDFPedido(pedido) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert(
      "A biblioteca de PDF não está carregada. Você pode imprimir esta página pelo navegador."
    );
    return;
  }

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const total = Number(pedido.valor_total || 0);
  const pago = Number(pedido.valor_pago || 0);
  const falta = Math.max(0, total - pago);

  let y = 20;

  pdf.setFontSize(18);
  pdf.text("ENCANTANDO FESTA", 15, y);

  y += 12;
  pdf.setFontSize(12);

  [
    `Pedido: #${pedido.numero_pedido || pedido.id}`,
    `Cliente: ${pedido.cliente_nome || "-"}`,
    `WhatsApp: ${pedido.cliente_whatsapp || "-"}`,
    `Data: ${dataBR(pedido.criado_em)}`
  ].forEach(linha => {
    pdf.text(linha, 15, y);
    y += 8;
  });

  y += 4;
  pdf.text("Produtos:", 15, y);
  y += 8;

  const produtos = Array.isArray(pedido.produtos)
    ? pedido.produtos
    : [];

  produtos.forEach(item => {
    const linha =
      `${item.nome || item.produto || "Produto"} — ` +
      `${item.quantidade || 1} x ${dinheiro(item.preco || 0)}`;

    const linhas = pdf.splitTextToSize(linha, 175);

    if (y > 270) {
      pdf.addPage();
      y = 20;
    }

    pdf.text(linhas, 15, y);
    y += linhas.length * 7;
  });

  y += 8;

  if (y > 260) {
    pdf.addPage();
    y = 20;
  }

  pdf.text(`Total: ${dinheiro(total)}`, 15, y);
  y += 8;
  pdf.text(`Valor recebido: ${dinheiro(pago)}`, 15, y);
  y += 8;
  pdf.text(`Falta receber: ${dinheiro(falta)}`, 15, y);
  y += 10;
  pdf.text(`Pagamento: ${statusPagamentoPedido(pedido)}`, 15, y);

  pdf.save(`pedido-${pedido.numero_pedido || pedido.id}.pdf`);
}

// ======================================================
// NAVEGAÇÃO
// ======================================================

function mostrarSecaoAdmin(id) {
  const secao = document.getElementById(id);

  if (secao) {
    secao.scrollIntoView({ behavior: "smooth" });
  }

  if (id === "pedidos-admin") carregarPedidos();
  if (id === "clientes-admin") carregarClientes();
  if (id === "financeiro-admin") carregarFinanceiro();
  if (id === "relatorios-admin") atualizarRelatorios();
  if (id === "visitas-admin") carregarVisitas();
  if (id === "temas-admin") carregarTemasAdmin();
}

// Os links do menu já usam âncoras no HTML.
// O código abaixo mantém a navegação funcionando.

document.querySelectorAll(".menu a[href^='#']")
  .forEach(link => {
    link.addEventListener("click", event => {
      const id = link.getAttribute("href").substring(1);

      if (document.getElementById(id)) {
        event.preventDefault();
        mostrarSecaoAdmin(id);
        history.replaceState(null, "", `#${id}`);
      }
    });
  });

// ======================================================
// INICIAR PAINEL
// ======================================================

async function iniciarPainelAdmin() {
  if (typeof supabaseClient === "undefined") {
    console.error("O Supabase não foi inicializado.");
    return;
  }

  criarBotaoRegistrarOrcamento();
  atualizarOrcamento();

  await verificarAdministradora();
}

iniciarPainelAdmin();
