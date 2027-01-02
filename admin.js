// ENCANTANDO FESTA - PAINEL ADMINISTRATIVO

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
let idsPedidosConhecidos = new Set();
let monitoramentoPedidos = null;
let verificacaoEmAndamento = false;

// FUNÇÕES AUXILIARES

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
  return data ? new Date(data).toLocaleDateString("pt-BR") : "-";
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

// COMPATIBILIDADE COM KITS ANTIGOS E NOVOS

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

// CATEGORIAS E BIBLIOTECA DE DESCRIÇÕES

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
    supabaseClient
      .from("produtos")
      .select("descricao"),

    supabaseClient
      .from("biblioteca_descricoes")
      .select("descricao")
      .order("criado_em", { ascending: false })
  ]);

  if (resultadoProdutos.error) {
    console.error(
      "Erro ao consultar descrições dos produtos:",
      resultadoProdutos.error
    );
  }

  if (resultadoBiblioteca.error) {
    console.error(
      "Erro ao consultar biblioteca:",
      resultadoBiblioteca.error
    );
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
      console.warn(
        "Não foi possível importar algumas descrições antigas:",
        error
      );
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
    console.warn(
      "Não foi possível salvar a descrição na biblioteca:",
      error
    );
    return;
  }

  await carregarDescricoesSalvas();
}

const seletorDescricao = document.getElementById("descricao-salva");

if (seletorDescricao) {
  seletorDescricao.addEventListener("change", function() {
    const campo = document.getElementById("descricao-produto");

    if (campo && this.value) {
      campo.value = this.value;
    }
  });
}

// LOGIN E SEGURANÇA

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

  iniciarMonitoramentoPedidos();

  return true;
}

document.getElementById("form-login")
  .addEventListener("submit", async event => {
    event.preventDefault();

    mensagemLogin.textContent = "Verificando acesso...";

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
  .addEventListener("click", async () => {
    if (monitoramentoPedidos) {
      clearInterval(monitoramentoPedidos);
      monitoramentoPedidos = null;
    }

    verificacaoEmAndamento = false;
    idsPedidosConhecidos.clear();

    const aviso = document.getElementById("aviso-novo-pedido");
    if (aviso) aviso.remove();

    await supabaseClient.auth.signOut();

    painelAdmin.hidden = true;
    areaLogin.hidden = false;

    document.getElementById("form-login").reset();

    mensagemLogin.textContent = "Você saiu do painel.";
  });

// PRODUTOS E KITS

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

// MODELOS DE KITS

async function carregarModelosKits() {
  const { data, error } = await supabaseClient
    .from("modelos_kits")
    .select("*")
    .order("nome");

  if (error) {
    console.error(error);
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
  });

document.getElementById("btn-salvar-modelo-kit")
  .addEventListener("click", async () => {
    const nome = document.getElementById("nome-modelo-kit").value.trim();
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
      .upsert({ nome, opcoes }, { onConflict: "nome" });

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

// CADASTRAR PRODUTO

formularioProduto.addEventListener("submit", async event => {
  event.preventDefault();

  mensagemAdmin.textContent = "Salvando produto...";

  const nome = document.getElementById("nome-produto").value.trim();
  const categoria = document.getElementById("categoria-produto").value.trim();
  const descricao = document.getElementById("descricao-produto").value.trim();
  const arquivo = document.getElementById("foto-produto").files[0];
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

  } catch (erro) {
    console.error(erro);

    mensagemAdmin.textContent =
      "Não foi possível cadastrar. Confira as permissões.";
  }
});

// LISTAR, EDITAR E EXCLUIR PRODUTOS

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

    const foto = document.createElement("img");
    foto.src = produto.imagem || "";
    foto.alt = `Foto de ${produto.nome}`;
    foto.style.width = "150px";
    foto.style.height = "150px";
    foto.style.objectFit = "cover";
    foto.style.borderRadius = "12px";
    foto.style.display = "block";
    foto.style.marginBottom = "12px";
    foto.onerror = () => foto.remove();

    if (produto.imagem) {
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

    tipoEdicao.value = produto.tipo_preco === "kit" ? "kit" : "unidade";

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
          const extensao = novoArquivo.name.split(".").pop()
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
      }
    });

    const excluir = elemento("button", "Excluir produto");
    excluir.type = "button";

    excluir.addEventListener("click", async () => {
      if (!confirm(`Deseja excluir "${produto.nome}"?`)) return;

      const { error } = await supabaseClient
        .from("produtos")
        .delete()
        .eq("id", produto.id);

      if (error) {
        alert("Não foi possível excluir.");
        console.error(error);
      } else {
        await listarProdutosAdmin();
        await carregarSugestoesCategorias();
        await carregarDescricoesSalvas();
        await carregarProdutosOrcamento();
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

// FAZER ORÇAMENTO - USO EXCLUSIVO DO PAINEL ADMINISTRATIVO

let temasOrcamento = [];
let vinculosTemasOrcamento = [];

const seletorProdutoOrcamento =
  document.getElementById("orcamento-produto");

function normalizarPesquisaOrcamento(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// CRIAR CAMPO DE PESQUISA

function criarPesquisaOrcamento() {
  if (!seletorProdutoOrcamento) return;

  let campo = document.getElementById("orcamento-pesquisa-tema");

  if (campo) return;

  campo = document.createElement("input");
  campo.type = "search";
  campo.id = "orcamento-pesquisa-tema";
  campo.placeholder = "🔎 Pesquise e escolha os produtos deste tema";
  campo.setAttribute("aria-label", "Pesquisar produtos por nome ou tema");

  campo.style.width = "100%";
  campo.style.boxSizing = "border-box";
  campo.style.padding = "12px";
  campo.style.marginBottom = "10px";
  campo.style.border = "1px solid #d9c5f0";
  campo.style.borderRadius = "8px";

  seletorProdutoOrcamento.parentNode.insertBefore(
    campo,
    seletorProdutoOrcamento
  );

  campo.addEventListener("input", mostrarProdutosOrcamento);
}

// MOSTRAR PRODUTOS CONFORME A PESQUISA

function mostrarProdutosOrcamento() {
  if (!seletorProdutoOrcamento) return;

  const campo = document.getElementById("orcamento-pesquisa-tema");

  const pesquisa = normalizarPesquisaOrcamento(
    campo ? campo.value : ""
  );

  const produtoSelecionado = seletorProdutoOrcamento.value;

  seletorProdutoOrcamento.replaceChildren();

  const inicial = document.createElement("option");
  inicial.value = "";
  inicial.textContent = pesquisa
    ? "Escolha um produto encontrado"
    : "Escolher produto cadastrado";

  seletorProdutoOrcamento.appendChild(inicial);

  const produtosFiltrados = produtosOrcamento.filter(produto => {
    const nomeProduto = normalizarPesquisaOrcamento(produto.nome);
    const produtoCombina = nomeProduto.includes(pesquisa);

    const temasDoProduto = vinculosTemasOrcamento
      .filter(vinculo =>
        String(vinculo.produto_id) === String(produto.id)
      )
      .map(vinculo =>
        temasOrcamento.find(
          tema => String(tema.id) === String(vinculo.tema_id)
        )
      )
      .filter(Boolean);

    const temaCombina = temasDoProduto.some(tema =>
      normalizarPesquisaOrcamento(tema.nome).includes(pesquisa)
    );

    return !pesquisa || produtoCombina || temaCombina;
  });

  produtosFiltrados.forEach(produto => {
    const opcao = document.createElement("option");

    opcao.textContent =
      `${produto.nome}${produto.ativo ? "" : " (inativo)"}`;

    opcao.value = produto.id;

    seletorProdutoOrcamento.appendChild(opcao);
  });

  if (
    produtosFiltrados.some(
      produto => String(produto.id) === String(produtoSelecionado)
    )
  ) {
    seletorProdutoOrcamento.value = produtoSelecionado;
  } else {
    seletorProdutoOrcamento.value = "";

    const areaKit = document.getElementById("orcamento-area-kit");
    const seletorKit = document.getElementById("orcamento-kit");

    if (areaKit) areaKit.hidden = true;
    if (seletorKit) seletorKit.replaceChildren();
  }
}

// CARREGAR PRODUTOS E TEMAS DO SUPABASE

async function carregarProdutosOrcamento() {
  if (!seletorProdutoOrcamento) return;

  criarPesquisaOrcamento();

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .order("nome");

  if (error) {
    console.error("Erro ao carregar produtos para orçamento:", error);

    seletorProdutoOrcamento.replaceChildren();

    const opcao = document.createElement("option");
    opcao.textContent = "Não foi possível carregar os produtos";

    seletorProdutoOrcamento.appendChild(opcao);
    return;
  }

  produtosOrcamento = data || [];

  const resultadoTemas = await supabaseClient
    .from("temas")
    .select("id, nome");

  if (resultadoTemas.error) {
    console.error("Erro ao carregar temas do orçamento:", resultadoTemas.error);
    temasOrcamento = [];
  } else {
    temasOrcamento = resultadoTemas.data || [];
  }

  const resultadoVinculos = await supabaseClient
    .from("tema_produtos")
    .select("tema_id, produto_id");

  if (resultadoVinculos.error) {
    console.error("Erro ao carregar vínculos dos temas:", resultadoVinculos.error);
    vinculosTemasOrcamento = [];
  } else {
    vinculosTemasOrcamento = resultadoVinculos.data || [];
  }

  mostrarProdutosOrcamento();
}

// ESCOLHA DO PRODUTO E OPÇÕES DE KIT

if (seletorProdutoOrcamento) {
  seletorProdutoOrcamento.addEventListener("change", () => {
    const produto = produtosOrcamento.find(
      item => String(item.id) === seletorProdutoOrcamento.value
    );

    const areaKit = document.getElementById("orcamento-area-kit");
    const seletorKit = document.getElementById("orcamento-kit");

    if (!areaKit || !seletorKit) return;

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
      const opcao = document.createElement("option");

      opcao.textContent =
        `${descricaoOpcaoKit(kit)} — ${dinheiro(kit.preco)}`;

      opcao.value = String(indice);

      seletorKit.appendChild(opcao);
    });

    areaKit.hidden = false;
  });
}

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

// ADICIONAR PRODUTO JÁ CADASTRADO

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

    itensOrcamento.push({
      nome,
      quantidade,
      preco
    });

    document.getElementById("orcamento-quantidade").value = "1";

    atualizarOrcamento();
  });

// ADICIONAR ITEM AVULSO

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

    itensOrcamento.push({
      nome,
      quantidade,
      preco
    });

    document.getElementById("orcamento-item-nome").value = "";
    document.getElementById("orcamento-item-quantidade").value = "1";
    document.getElementById("orcamento-item-preco").value = "";

    atualizarOrcamento();
  });

// ATUALIZAR MENSAGEM

[
  "orcamento-desconto",
  "orcamento-cliente",
  "orcamento-observacoes"
].forEach(id => {
  document.getElementById(id).addEventListener("input", atualizarOrcamento);
});

// COPIAR MENSAGEM

document.getElementById("orcamento-copiar")
  .addEventListener("click", async () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item ao orçamento.");
      return;
    }

    const mensagem = document.getElementById("orcamento-mensagem").value;

    try {
      await navigator.clipboard.writeText(mensagem);
      alert("Mensagem copiada! 🎀");
    } catch (erro) {
      const campo = document.getElementById("orcamento-mensagem");
      campo.focus();
      campo.select();

      const copiou = document.execCommand("copy");

      if (copiou) {
        alert("Mensagem copiada! 🎀");
      } else {
        alert("Não foi possível copiar automaticamente. Selecione e copie a mensagem.");
      }
    }
  });

// ENVIAR ORÇAMENTO PELO WHATSAPP

document.getElementById("orcamento-whatsapp-enviar")
  .addEventListener("click", () => {
    if (!itensOrcamento.length) {
      alert("Adicione pelo menos um item ao orçamento.");
      return;
    }

    const telefoneInformado = document
      .getElementById("orcamento-whatsapp")
      .value.trim();

    let telefone = telefoneInformado.replace(/\D/g, "");

    if (telefone && telefone.length <= 11) {
      telefone = "55" + telefone;
    }

    if (telefone && (telefone.length < 12 || telefone.length > 13)) {
      alert("Confira o número de WhatsApp do cliente.");
      return;
    }

    const mensagem = document.getElementById("orcamento-mensagem").value;

    const destino = telefone
      ? `https://wa.me/${telefone}`
      : "https://wa.me/";

    const url = `${destino}?text=${encodeURIComponent(mensagem)}`;

    window.open(url, "_blank");
  });

// LIMPAR ORÇAMENTO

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

    document.getElementById("orcamento-area-kit").hidden = true;
    document.getElementById("orcamento-kit").replaceChildren();

    atualizarOrcamento();
  });

// PAINEL: PEDIDOS, CLIENTES, FINANCEIRO E RELATÓRIOS

async function carregarPainel() {
  await Promise.all([
    carregarPedidos(),
    carregarClientes(),
    carregarFinanceiro(),
    carregarVisitas()
  ]);
}

// NOTIFICAÇÕES DE NOVOS PEDIDOS NA LOJA

function iniciarMonitoramentoPedidos() {
  if (monitoramentoPedidos) {
    clearInterval(monitoramentoPedidos);
    monitoramentoPedidos = null;
  }

  idsPedidosConhecidos = new Set(
    pedidosCarregados.map(pedido => String(pedido.id))
  );

  monitoramentoPedidos = setInterval(() => {
    verificarNovosPedidos();
  }, 15000);

  console.log("Monitoramento de novos pedidos iniciado.");
}

// SOM DE NOTIFICAÇÃO

let audioPedidos = null;

function liberarSomPedidos() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    console.warn("Este navegador não oferece suporte ao som.");
    return;
  }

  try {
    if (!audioPedidos) {
      audioPedidos = new AudioContextClass();
    }

    if (audioPedidos.state === "suspended") {
      audioPedidos.resume().catch(erro => {
        console.warn("Não foi possível ativar o som:", erro);
      });
    }
  } catch (erro) {
    console.warn("Não foi possível preparar o som:", erro);
  }
}

document.addEventListener("click", liberarSomPedidos, { once: true });
document.addEventListener("keydown", liberarSomPedidos, { once: true });

function tocarSomNovoPedido() {
  if (!audioPedidos) {
    console.warn("O som ainda não foi liberado pelo navegador.");
    return;
  }

  if (audioPedidos.state === "suspended") {
    audioPedidos.resume().catch(erro => {
      console.warn("Não foi possível ativar o áudio:", erro);
    });
    return;
  }

  if (audioPedidos.state !== "running") return;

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
    console.error("Erro ao tocar som do pedido:", erro);
  }
}

// MOSTRAR AVISO NA TELA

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

  const titulo = document.createElement("h3");
  titulo.textContent = "🔔 Novo pedido recebido!";

  const mensagem = document.createElement("p");

  mensagem.textContent = pedidos.map(pedido =>
    `Pedido #${pedido.numero_pedido || pedido.id} — ${pedido.cliente_nome || "Cliente"}`
  ).join(" | ");

  const botao = elemento("button", "Ver pedidos");
  botao.type = "button";

  botao.addEventListener("click", () => {
    mostrarSecaoAdmin("pedidos-admin");
  });

  const fechar = elemento("button", "Fechar aviso");
  fechar.type = "button";

  fechar.addEventListener("click", () => {
    aviso.remove();
  });

  aviso.replaceChildren(
    titulo,
    mensagem,
    botao,
    fechar
  );
}

// VERIFICAR SE CHEGOU PEDIDO NOVO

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
      console.error("Erro ao verificar novos pedidos:", error);
      return;
    }

    const novosPedidos = [];

    (data || []).forEach(pedido => {
      const id = String(pedido.id);

      if (idsPedidosConhecidos.has(id)) {
        return;
      }

      idsPedidosConhecidos.add(id);

      if (pedido.tema_festa === "Orçamento Encantando Festa") {
        return;
      }

      novosPedidos.push(pedido);
    });

    if (novosPedidos.length > 0) {
      tocarSomNovoPedido();
      mostrarNotificacaoNovoPedido(novosPedidos);
      await carregarPainel();
    }

  } catch (erro) {
    console.error("Erro inesperado ao verificar pedidos:", erro);

  } finally {
    verificacaoEmAndamento = false;
  }
}

// PEDIDOS E CONTROLE DE PAGAMENTOS

async function carregarPedidos() {
  const area = document.getElementById("lista-pedidos");

  if (!area) {
    console.warn("Elemento #lista-pedidos não encontrado.");
    return;
  }

  area.textContent = "Carregando pedidos...";

  const { data, error } = await supabaseClient
    .from("pedidos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar pedidos:", error);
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
    console.error(
      "Erro ao carregar histórico de pagamentos:",
      resultadoMovimentos.error
    );
  }

  area.replaceChildren();

  const filtro = document.getElementById("filtro-pagamento-pedidos");

  let pedidosExibidos = [...pedidosCarregados];

  if (filtro && filtro.value) {
    pedidosExibidos = pedidosExibidos.filter(pedido => {
      const status = statusPagamentoPedido(pedido);
      return status === filtro.value;
    });
  }

  const resumo = document.createElement("div");
  resumo.className = "resumo-pedidos";

  const pedidosAtivos = pedidosCarregados.filter(pedido =>
    pedidoEhVenda(pedido)
  );

  const totalVendas = pedidosAtivos.reduce(
    (soma, pedido) => soma + Number(pedido.valor_total || 0),
    0
  );

  const totalRecebido = pedidosAtivos.reduce(
    (soma, pedido) => soma + Number(pedido.valor_pago || 0),
    0
  );

  const totalFalta = pedidosAtivos.reduce(
    (soma, pedido) =>
      soma + Math.max(
        0,
        Number(pedido.valor_total || 0) -
        Number(pedido.valor_pago || 0)
      ),
    0
  );

  resumo.append(
    elemento("p", `Vendas: ${dinheiro(totalVendas)}`),
    elemento("p", `Recebido: ${dinheiro(totalRecebido)}`),
    elemento("p", `Falta receber: ${dinheiro(totalFalta)}`)
  );

  area.appendChild(resumo);

  if (!pedidosExibidos.length) {
    area.appendChild(
      elemento("p", "Nenhum pedido encontrado.")
    );
    return;
  }

  pedidosExibidos.forEach(pedido => {
    const caixa = document.createElement("div");
    caixa.className = "produto pedido-admin";
    caixa.style.marginBottom = "15px";
    caixa.style.padding = "14px";

    const numero = pedido.numero_pedido || pedido.id;
    const total = Number(pedido.valor_total || 0);
    const pago = Number(pedido.valor_pago || 0);
    const falta = Math.max(0, total - pago);
    const statusPagamento = statusPagamentoPedido(pedido);

    const titulo = elemento(
      "h3",
      `Pedido #${numero} — ${pedido.cliente_nome || "Cliente"}`
    );

    const informacoes = document.createElement("div");

    informacoes.append(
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

    const historicoTitulo = elemento("h4", "Histórico de pagamentos");

    const historico = document.createElement("div");

    const movimentosPedido = movimentos.filter(movimento =>
      String(movimento.pedido_id) === String(pedido.id)
    );

    if (movimentosPedido.length) {
      movimentosPedido.forEach(movimento => {
        historico.appendChild(
          elemento(
            "p",
            `${dataBR(movimento.data_movimentacao)} — ${
              dinheiro(movimento.valor)
            } — ${movimento.descricao || "Pagamento recebido"}`
          )
        );
      });
    } else {
      historico.appendChild(
        elemento("p", "Nenhum pagamento registrado no histórico.")
      );
    }

    const botaoPagamento = elemento("button", "Registrar pagamento");
    botaoPagamento.type = "button";

    botaoPagamento.addEventListener("click", async () => {
      if (falta <= 0) {
        alert("Este pedido já está totalmente pago.");
        return;
      }

      const valorDigitado = prompt(
        `Valor que a cliente pagou agora:\nSaldo restante: ${dinheiro(falta)}`,
        falta.toFixed(2)
      );

      if (valorDigitado === null) return;

      const valorRecebido = Number(
        valorDigitado.replace(",", ".")
      );

      if (
        !Number.isFinite(valorRecebido) ||
        valorRecebido <= 0 ||
        valorRecebido > falta
      ) {
        alert("Informe um valor válido, maior que zero e até o saldo restante.");
        return;
      }

      const forma = prompt(
        "Forma de pagamento (Pix, cartão, dinheiro etc.):",
        "Pix"
      );

      if (forma === null) return;

      const novoValorPago = pago + valorRecebido;
      const novoStatusPagamento =
        novoValorPago >= total ? "pago" : "parcial";

      const { error: erroPedido } = await supabaseClient
        .from("pedidos")
        .update({
          valor_pago: novoValorPago,
          status_pagamento: novoStatusPagamento,
          forma_pagamento: forma.trim() || "Não informado"
        })
        .eq("id", pedido.id);

      if (erroPedido) {
        console.error(erroPedido);
        alert("Não foi possível atualizar o pagamento do pedido.");
        return;
      }

      const { error: erroMovimento } = await supabaseClient
        .from("movimentacoes_financeiras")
        .insert({
          tipo: "entrada",
          descricao: `Pagamento do pedido #${numero}`,
          valor: valorRecebido,
          pedido_id: pedido.id,
          data_movimentacao: new Date().toISOString()
        });

      if (erroMovimento) {
        console.error(erroMovimento);

        await supabaseClient
          .from("pedidos")
          .update({
            valor_pago: pago,
            status_pagamento: statusPagamentoPedido(pedido)
          })
          .eq("id", pedido.id);

        alert(
          "O pagamento não foi registrado no financeiro. Confira a tabela movimentacoes_financeiras."
        );
        return;
      }

      alert(
        novoStatusPagamento === "pago"
          ? "Pedido totalmente pago! 🎉"
          : `Pagamento registrado! Ainda falta ${dinheiro(total - novoValorPago)}.`
      );

      await carregarPainel();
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

    const salvarStatus = elemento("button", "Atualizar status");
    salvarStatus.type = "button";

    salvarStatus.addEventListener("click", async () => {
      const { error } = await supabaseClient
        .from("pedidos")
        .update({ status: seletorStatus.value })
        .eq("id", pedido.id);

      if (error) {
        console.error(error);
        alert("Não foi possível atualizar o status.");
        return;
      }

      alert("Status do pedido atualizado.");
      await carregarPainel();
    });

    const botaoWhatsApp = elemento("button", "Falar com a cliente no WhatsApp");
    botaoWhatsApp.type = "button";

    botaoWhatsApp.addEventListener("click", () => {
      const telefone = String(pedido.cliente_whatsapp || "")
        .replace(/\D/g, "");

      if (!telefone) {
        alert("Este pedido não possui WhatsApp cadastrado.");
        return;
      }

      const numeroWhatsApp = telefone.startsWith("55")
        ? telefone
        : `55${telefone}`;

      const mensagem =
        `Olá, ${pedido.cliente_nome || "tudo bem"}! ` +
        `Estou entrando em contato sobre o pedido #${numero}.`;

      window.open(
        `https://wa.me/${numeroWhatsApp}?text=${encodeURIComponent(mensagem)}`,
        "_blank"
      );
    });

    caixa.append(
      titulo,
      informacoes,
      historicoTitulo,
      historico,
      botaoPagamento,
      elemento("p", "Alterar andamento do pedido:"),
      seletorStatus,
      salvarStatus,
      botaoWhatsApp
    );

    area.appendChild(caixa);
  });
}

const filtroPagamentoPedidos = document.getElementById(
  "filtro-pagamento-pedidos"
);

if (filtroPagamentoPedidos) {
  filtroPagamentoPedidos.addEventListener("change", carregarPedidos);
}

// CLIENTES

async function carregarClientes() {
  const area = document.getElementById("lista-clientes");

  if (!area) {
    console.warn("Elemento #lista-clientes não encontrado.");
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

// FINANCEIRO

async function carregarFinanceiro() {
  const area = document.getElementById("lista-financeiro");

  const resultado = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*")
    .order("data_movimentacao", { ascending: false });

  if (resultado.error) {
    console.error("Erro ao carregar financeiro:", resultado.error);

    if (area) {
      area.textContent = "Não foi possível carregar o financeiro.";
    }

    return;
  }

  const movimentos = resultado.data || [];

  const entradas = movimentos
    .filter(item => item.tipo === "entrada")
    .reduce((soma, item) => soma + Number(item.valor || 0), 0);

  const saidas = movimentos
    .filter(item => item.tipo === "saida")
    .reduce((soma, item) => soma + Number(item.valor || 0), 0);

  const saldo = entradas - saidas;

  const resumo = document.getElementById("resumo-financeiro");

  if (resumo) {
    resumo.replaceChildren(
      elemento("p", `Total recebido: ${dinheiro(entradas)}`),
      elemento("p", `Total de despesas: ${dinheiro(saidas)}`),
      elemento("h3", `Saldo financeiro: ${dinheiro(saldo)}`)
    );
  }

  if (!area) return;

  area.replaceChildren();

  if (!movimentos.length) {
    area.textContent = "Nenhuma movimentação financeira registrada.";
  } else {
    movimentos.forEach(movimento => {
      const caixa = document.createElement("div");
      caixa.className = "produto";

      const tipo = movimento.tipo === "entrada"
        ? "ENTRADA"
        : "SAÍDA";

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
}

// CADASTRAR ENTRADA OU DESPESA MANUAL

const formularioFinanceiro = document.getElementById("form-financeiro");

if (formularioFinanceiro) {
  formularioFinanceiro.addEventListener("submit", async event => {
    event.preventDefault();

    const tipo = document.getElementById("tipo-movimentacao").value;
    const descricao = document
      .getElementById("descricao-movimentacao")
      .value.trim();

    const valor = Number(
      document.getElementById("valor-movimentacao").value
    );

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

    formularioFinanceiro.reset();

    await carregarPainel();
  });
}

// VISITAS DA LOJA

async function carregarVisitas() {
  const area = document.getElementById("total-visitas");

  const { count, error } = await supabaseClient
    .from("visitas_loja")
    .select("*", { count: "exact", head: true });

  if (error) {
    console.error("Erro ao carregar visitas:", error);
    if (area) area.textContent = "Não disponível";
    return;
  }

  if (area) {
    area.textContent = String(count || 0);
  }
}

// DASHBOARD

async function atualizarDashboard() {
  const agora = new Date();

  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();

  const inicioMes = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    1
  );

  const { data, error } = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("*");

  if (error) {
    console.error("Erro ao atualizar dashboard:", error);
    return;
  }

  const movimentos = data || [];

  const entradas = movimentos.filter(item => item.tipo === "entrada");
  const saidas = movimentos.filter(item => item.tipo === "saida");

  function somarPeriodo(lista, inicio) {
    return lista
      .filter(item => new Date(item.data_movimentacao) >= inicio)
      .reduce((soma, item) => soma + Number(item.valor || 0), 0);
  }

  const entradasHoje = somarPeriodo(entradas, hoje);
  const entradasSemana = somarPeriodo(entradas, semana);
  const entradasMes = somarPeriodo(entradas, inicioMes);
  const saidasMes = somarPeriodo(saidas, inicioMes);

  const pedidosAndamento = pedidosCarregados.filter(pedido =>
    ["pedido_feito", "em_producao"].includes(pedido.status)
  ).length;

  const atualizarTexto = (id, valor) => {
    const campo = document.getElementById(id);
    if (campo) campo.textContent = valor;
  };

  atualizarTexto("entradas-hoje", dinheiro(entradasHoje));
  atualizarTexto("entradas-semana", dinheiro(entradasSemana));
  atualizarTexto("entradas-mes", dinheiro(entradasMes));
  atualizarTexto("saidas-mes", dinheiro(saidasMes));
  atualizarTexto("pedidos-andamento", String(pedidosAndamento));
  atualizarTexto(
    "saldo-mes",
    dinheiro(entradasMes - saidasMes)
  );
}

// RELATÓRIOS MENSAIS

async function atualizarRelatorios() {
  const area = document.getElementById("relatorio-mensal");

  const [resultadoPedidos, resultadoMovimentos] = await Promise.all([
    supabaseClient
      .from("pedidos")
      .select("id,valor_total,valor_pago,status,criado_em"),

    supabaseClient
      .from("movimentacoes_financeiras")
      .select("tipo,valor,data_movimentacao")
  ]);

  if (resultadoPedidos.error) {
    console.error("Erro ao consultar pedidos para relatório:", resultadoPedidos.error);
  }

  if (resultadoMovimentos.error) {
    console.error("Erro ao consultar financeiro para relatório:", resultadoMovimentos.error);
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

  pedidos
    .filter(pedido => pedidoEhVenda(pedido))
    .forEach(pedido => {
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

  const mesesOrdenados = [...meses.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]));

  if (!area) {
    console.warn("Elemento #relatorio-mensal não encontrado.");
    return;
  }

  area.replaceChildren();

  if (!mesesOrdenados.length) {
    area.textContent = "Ainda não há dados para gerar relatórios.";
    return;
  }

  const titulo = elemento("h3", "Relatório de faturamento por mês");
  area.appendChild(titulo);

  mesesOrdenados.forEach(([chave, dados]) => {
    const saldo = dados.recebido - dados.despesas;
    const faltaReceber = Math.max(0, dados.vendas - dados.recebido);

    const caixa = document.createElement("div");
    caixa.className = "produto";
    caixa.style.marginBottom = "12px";

    caixa.append(
      elemento("h4", nomeMes(chave)),
      elemento("p", `Pedidos registrados: ${dados.pedidos}`),
      elemento("p", `Faturamento em vendas: ${dinheiro(dados.vendas)}`),
      elemento("p", `Dinheiro recebido: ${dinheiro(dados.recebido)}`),
      elemento("p", `Despesas: ${dinheiro(dados.despesas)}`),
      elemento("p", `Saldo recebido menos despesas: ${dinheiro(saldo)}`),
      elemento("p", `Vendas ainda não recebidas: ${dinheiro(faltaReceber)}`)
    );

    area.appendChild(caixa);
  });

  const maiorFaturamento = [...mesesOrdenados]
    .sort((a, b) => b[1].vendas - a[1].vendas)[0];

  const maiorDespesa = [...mesesOrdenados]
    .sort((a, b) => b[1].despesas - a[1].despesas)[0];

  const comparativo = document.createElement("div");
  comparativo.className = "produto";

  comparativo.append(
    elemento(
      "h3",
      "Comparativo dos meses"
    ),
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

// ATUALIZAR O PAINEL COMPLETO

async function atualizarPainelCompleto() {
  await carregarPainel();
  await atualizarDashboard();
  await atualizarRelatorios();
}

// WHATSAPP E PDF DOS PEDIDOS

function abrirWhatsAppPedido(pedido) {
  const telefone = String(pedido.cliente_whatsapp || "")
    .replace(/\D/g, "");

  if (!telefone) {
    alert("Este pedido não possui WhatsApp cadastrado.");
    return;
  }

  const numero = telefone.startsWith("55")
    ? telefone
    : `55${telefone}`;

  const mensagem =
    `Olá, ${pedido.cliente_nome || "tudo bem"}! ` +
    `Estou entrando em contato sobre seu pedido na Encantando Festa.`;

  window.open(
    `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`,
    "_blank"
  );
}

function gerarPDFPedido(pedido) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("A biblioteca de PDF não está carregada nesta página.");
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
  pdf.text(`Pedido: #${pedido.numero_pedido || pedido.id}`, 15, y);

  y += 8;
  pdf.text(`Cliente: ${pedido.cliente_nome || "-"}`, 15, y);

  y += 8;
  pdf.text(`WhatsApp: ${pedido.cliente_whatsapp || "-"}`, 15, y);

  y += 8;
  pdf.text(`Data: ${dataBR(pedido.criado_em)}`, 15, y);

  y += 12;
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

  pdf.setFontSize(12);
  pdf.text(`Total: ${dinheiro(total)}`, 15, y);

  y += 8;
  pdf.text(`Valor recebido: ${dinheiro(pago)}`, 15, y);

  y += 8;
  pdf.text(`Falta receber: ${dinheiro(falta)}`, 15, y);

  y += 12;
  pdf.text(
    `Status do pagamento: ${statusPagamentoPedido(pedido)}`,
    15,
    y
  );

  pdf.save(`pedido-${pedido.numero_pedido || pedido.id}.pdf`);
}

// REGISTRAR ORÇAMENTO COMO PEDIDO

async function registrarPedidoOrcamento() {
  if (!itensOrcamento.length) {
    alert("Adicione pelo menos um item ao orçamento.");
    return;
  }

  const cliente = document
    .getElementById("orcamento-cliente")
    .value.trim();

  const whatsapp = document
    .getElementById("orcamento-whatsapp")
    .value.trim()
    .replace(/\D/g, "");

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
    alert("O valor total do pedido precisa ser maior que zero.");
    return;
  }

  const sugestaoEntrada = (total * 0.5).toFixed(2);

  const valorDigitado = prompt(
    `Informe quanto a cliente está pagando agora.\n` +
    `Entrada sugerida de 50%: ${dinheiro(sugestaoEntrada)}\n` +
    `Total do pedido: ${dinheiro(total)}`,
    sugestaoEntrada
  );

  if (valorDigitado === null) return;

  const valorPago = Number(
    valorDigitado.replace(",", ".")
  );

  if (
    !Number.isFinite(valorPago) ||
    valorPago < 0 ||
    valorPago > total
  ) {
    alert("Informe um valor entre zero e o total do pedido.");
    return;
  }

  const observacoes = document
    .getElementById("orcamento-observacoes")
    .value.trim();

  const produtos = itensOrcamento.map(item => ({
    nome: item.nome,
    quantidade: item.quantidade,
    preco: item.preco,
    subtotal: item.quantidade * item.preco
  }));

  const statusPagamento =
    valorPago >= total
      ? "pago"
      : valorPago > 0
        ? "parcial"
        : "pendente";

  const novoPedido = {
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
  };

  const { data, error } = await supabaseClient
    .from("pedidos")
    .insert(novoPedido)
    .select()
    .single();

  if (error) {
    console.error("Erro ao registrar pedido do orçamento:", error);
    alert("Não foi possível registrar o pedido. Confira os dados e tente novamente.");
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
      console.error("Erro ao registrar entrada do orçamento:", erroMovimento);

      alert(
        "O pedido foi criado, mas não foi possível registrar a entrada no financeiro. Confira o financeiro antes de lançar novamente."
      );
    }
  }

  alert(
    `Pedido registrado com sucesso!\n` +
    `Total: ${dinheiro(total)}\n` +
    `Recebido: ${dinheiro(valorPago)}\n` +
    `Falta receber: ${dinheiro(total - valorPago)}`
  );

  itensOrcamento = [];

  document.getElementById("orcamento-cliente").value = "";
  document.getElementById("orcamento-whatsapp").value = "";
  document.getElementById("orcamento-desconto").value = "0";
  document.getElementById("orcamento-observacoes").value = "";

  atualizarOrcamento();
  await atualizarPainelCompleto();
}

const botaoRegistrarOrcamento = document.getElementById(
  "orcamento-registrar-pedido"
);

if (botaoRegistrarOrcamento) {
  botaoRegistrarOrcamento.addEventListener(
    "click",
    registrarPedidoOrcamento
  );
}

// NAVEGAÇÃO DO PAINEL

function mostrarSecaoAdmin(id) {
  document.querySelectorAll(".secao-admin").forEach(secao => {
    secao.hidden = secao.id !== id;
  });

  document.querySelectorAll("[data-secao]").forEach(botao => {
    botao.classList.toggle(
      "ativo",
      botao.dataset.secao === id
    );
  });

  if (id === "pedidos-admin") {
    carregarPedidos();
  }

  if (id === "clientes-admin") {
    carregarClientes();
  }

  if (id === "financeiro-admin") {
    carregarFinanceiro();
    atualizarDashboard();
  }

  if (id === "relatorios-admin") {
    atualizarRelatorios();
  }

  if (id === "temas-admin") {
    carregarTemasAdmin();
  }
}

document.querySelectorAll("[data-secao]").forEach(botao => {
  botao.addEventListener("click", () => {
    mostrarSecaoAdmin(botao.dataset.secao);
  });
});

// TEMAS JÁ PRODUZIDOS

async function carregarTemasAdmin() {
  const area = document.getElementById("lista-temas-admin");

  const { data, error } = await supabaseClient
    .from("temas")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar temas:", error);

    if (area) {
      area.textContent = "Não foi possível carregar os temas.";
    }

    return;
  }

  if (!area) return;

  area.replaceChildren();

  if (!data || !data.length) {
    area.textContent = "Nenhum tema já produzido cadastrado.";
    return;
  }

  data.forEach(tema => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    if (tema.imagem) {
      const imagem = document.createElement("img");
      imagem.src = tema.imagem;
      imagem.alt = tema.nome || "Tema já produzido";
      imagem.style.width = "150px";
      imagem.style.height = "150px";
      imagem.style.objectFit = "cover";
      imagem.style.borderRadius = "12px";
      imagem.onerror = () => imagem.remove();

      caixa.appendChild(imagem);
    }

    caixa.append(
      elemento("h3", tema.nome || "Tema sem nome"),
      elemento("p", tema.descricao || ""),
      elemento("p", tema.ativo ? "Ativo na loja" : "Inativo na loja")
    );

    const alternar = elemento(
      "button",
      tema.ativo ? "Desativar tema" : "Ativar tema"
    );

    alternar.type = "button";

    alternar.addEventListener("click", async () => {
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
    });

    const excluir = elemento("button", "Excluir tema");
    excluir.type = "button";

    excluir.addEventListener("click", async () => {
      if (!confirm(`Deseja excluir o tema "${tema.nome}"?`)) {
        return;
      }

      const { error: erroVinculos } = await supabaseClient
        .from("tema_produtos")
        .delete()
        .eq("tema_id", tema.id);

      if (erroVinculos) {
        console.error(erroVinculos);
        alert("Não foi possível remover os vínculos deste tema.");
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
    });

    caixa.append(alternar, excluir);
    area.appendChild(caixa);
  });
}

// CADASTRAR TEMA JÁ PRODUZIDO

const formularioTema = document.getElementById("form-tema");

if (formularioTema) {
  formularioTema.addEventListener("submit", async event => {
    event.preventDefault();

    const nome = document.getElementById("nome-tema").value.trim();
    const descricao = document.getElementById("descricao-tema").value.trim();
    const imagem = document.getElementById("imagem-tema").value.trim();

    if (!nome) {
      alert("Informe o nome do tema.");
      return;
    }

    const { error } = await supabaseClient
      .from("temas")
      .insert({
        nome,
        descricao,
        imagem,
        ativo: true
      });

    if (error) {
      console.error(error);
      alert("Não foi possível cadastrar o tema.");
      return;
    }

    alert("Tema cadastrado com sucesso! 🎀");

    formularioTema.reset();

    await carregarTemasAdmin();
    await carregarProdutosOrcamento();
  });
}

// ATUALIZAÇÃO INICIAL E VERIFICAÇÃO DE LOGIN

async function iniciarPainelAdmin() {
  if (typeof supabaseClient === "undefined") {
    console.error("O Supabase não foi inicializado.");
    return;
  }

  await verificarAdministradora();
}

iniciarPainelAdmin();
