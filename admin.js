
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
    .select("id,nome,imagem,descricao,ativo,criado_em")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar temas:", error);
    area.textContent =
      `Não foi possível carregar os temas: ${error.message}`;
    return;
  }

  area.replaceChildren();

  if (!data || data.length === 0) {
    area.textContent = "Nenhum tema já produzido cadastrado.";
    return;
  }

  data.forEach(tema => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento(
        "h3",
        `${tema.imagem || "🎨"} ${tema.nome || "Tema sem nome"}`
      ),
      elemento("p", tema.descricao || ""),
      elemento(
        "p",
        tema.ativo ? "Ativo na loja" : "Inativo na loja"
      )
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
            console.error("Erro ao alterar tema:", error);
            alert("Não foi possível alterar o tema.");
            return;
          }

          await carregarTemasAdmin();
        }
      ),

      criarBotao("Excluir tema", async () => {
        if (!confirm(`Deseja excluir o tema "${tema.nome}"?`)) {
          return;
        }

        // Remove os vínculos antes de excluir o tema.
        const { error: erroVinculos } = await supabaseClient
          .from("tema_produtos")
          .delete()
          .eq("tema_id", tema.id);

        if (erroVinculos) {
          console.error("Erro ao remover vínculos:", erroVinculos);
          alert(
            "Não foi possível remover os vínculos deste tema. " +
            "O tema não foi excluído."
          );
          return;
        }

        const { error } = await supabaseClient
          .from("temas")
          .delete()
          .eq("id", tema.id);

        if (error) {
          console.error("Erro ao excluir tema:", error);
          alert("Não foi possível excluir o tema.");
          return;
        }

        alert("Tema excluído com sucesso!");

        await carregarTemasAdmin();
        await carregarProdutosOrcamento();
      })
    );

    area.appendChild(caixa);
  });
}

// ======================================================
// EDITAR TEMA
// ======================================================

function editarTema(tema) {
  document.getElementById("tema-id").value = tema.id;
  document.getElementById("tema-nome").value = tema.nome || "";
  document.getElementById("tema-imagem").value = tema.imagem || "";
  document.getElementById("tema-descricao").value =
    tema.descricao || "";

  document.getElementById("tema-ativo").checked =
    Boolean(tema.ativo);

  document.getElementById("btn-salvar-tema").textContent =
    "Salvar alterações";

  document.getElementById("temas-admin").scrollIntoView({
    behavior: "smooth"
  });
}

// ======================================================
// CANCELAR EDIÇÃO DE TEMA
// ======================================================

document.getElementById("btn-cancelar-tema")
  ?.addEventListener("click", () => {
    document.getElementById("form-tema").reset();

    document.getElementById("tema-id").value = "";

    document.getElementById("btn-salvar-tema").textContent =
      "Salvar tema";

    const mensagem = document.getElementById("mensagem-tema");

    if (mensagem) mensagem.textContent = "";
  });

// ======================================================
// SALVAR TEMA SEM ALTERAR OS VÍNCULOS EXISTENTES
// ======================================================

document.getElementById("form-tema")
  ?.addEventListener("submit", async event => {
    event.preventDefault();

    const campoId = document.getElementById("tema-id");

    const id = campoId.value;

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

    const mensagem = document.getElementById("mensagem-tema");
    const botao = document.getElementById("btn-salvar-tema");

    if (!nome || !imagem) {
      mensagem.textContent =
        "Informe o nome e o emoji do tema.";
      return;
    }

    botao.disabled = true;
    botao.textContent = "Salvando...";

    try {
      const dadosTema = {
        nome,
        imagem,
        descricao,
        ativo
      };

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
        throw resultado.error;
      }

      mensagem.textContent = "Tema salvo com sucesso! 🎀";

      document.getElementById("form-tema").reset();

      campoId.value = "";

      botao.textContent = "Salvar tema";

      await carregarTemasAdmin();
      await carregarProdutosOrcamento();

    } catch (erro) {
      console.error("Erro ao salvar tema:", erro);

      mensagem.textContent =
        `Não foi possível salvar o tema: ${erro.message || "Erro desconhecido"}`;

    } finally {
      botao.disabled = false;

      if (!campoId.value) {
        botao.textContent = "Salvar tema";
      } else {
        botao.textContent = "Salvar alterações";
      }
    }
  });

