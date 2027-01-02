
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

  // Registra os pedidos existentes para não notificar os antigos.
  idsPedidosConhecidos = new Set(
    pedidosCarregados.map(pedido => String(pedido.id))
  );

  // Consulta o Supabase a cada 15 segundos.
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

// O navegador exige uma interação do usuário para liberar o áudio.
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

      // Marca o pedido como conhecido para não repetir o aviso.
      idsPedidosConhecidos.add(id);

      // Orçamentos feitos pelo painel não geram aviso sonoro.
      if (pedido.tema_festa === "Orçamento Encantando Festa") {
        return;
      }

      novosPedidos.push(pedido);
    });

    // Só toca e mostra aviso quando realmente existe pedido novo.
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

// CARREGAR PEDIDOS

// CARREGAR PEDIDOS - VISUALIZAÇÃO RESUMIDA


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

  // RESUMO DE VENDAS E PAGAMENTOS

  const vendasAtivas = pedidosCarregados.filter(p =>
    p.status !== "cancelado" &&
    p.status !== "orcamento"
  );

  const totalVendido = vendasAtivas.reduce(
    (soma, p) => soma + Number(p.valor_total || 0),
    0
  );

  const totalRecebido = vendasAtivas.reduce(
    (soma, p) => soma + Number(p.valor_pago || 0),
    0
  );

  const totalAReceber = Math.max(0, totalVendido - totalRecebido);

  const resumo = document.createElement("div");
  resumo.className = "produto";

  resumo.append(
    elemento("h3", "Resumo dos pedidos"),
    elemento("p", `Total vendido: ${dinheiro(totalVendido)}`),
    elemento("p", `Já recebido: ${dinheiro(totalRecebido)}`),
    elemento("p", `Falta receber: ${dinheiro(totalAReceber)}`)
  );

  area.appendChild(resumo);

  // FILTRO DE PAGAMENTO

  const filtro = document.createElement("select");

  [
    ["todos", "Todos os pagamentos"],
    ["pendente", "Pagamento pendente"],
    ["parcial", "Pagamento parcial"],
    ["pago", "Pagamento completo"]
  ].forEach(([valor, texto]) => {
    const opcao = elemento("option", texto);
    opcao.value = valor;
    filtro.appendChild(opcao);
  });

  const tituloFiltro = elemento("p", "Filtrar pedidos por pagamento:");
  area.append(tituloFiltro, filtro);

  const lista = document.createElement("div");
  area.appendChild(lista);

  function statusPagamento(pedido) {
    const total = Number(pedido.valor_total || 0);
    const pago = Number(pedido.valor_pago || 0);

    if (total > 0 && pago >= total) return "pago";
    if (pago > 0) return "parcial";

    return "pendente";
  }

  function exibirPedidos() {
    lista.replaceChildren();

    const pedidosFiltrados = pedidosCarregados.filter(pedido => {
      return filtro.value === "todos" ||
        statusPagamento(pedido) === filtro.value;
    });

    if (!pedidosFiltrados.length) {
      lista.textContent = "Nenhum pedido encontrado nesse filtro.";
      return;
    }

    pedidosFiltrados.forEach(pedido => {
      const caixa = document.createElement("div");
      caixa.className = "produto";

      const total = Number(pedido.valor_total || 0);
      const pago = Number(pedido.valor_pago || 0);
      const falta = Math.max(0, total - pago);
      const pagamento = statusPagamento(pedido);

      const nomeStatusPagamento = {
        pendente: "Pagamento pendente",
        parcial: "Pagamento parcial",
        pago: "Pagamento completo"
      };

      caixa.append(
        elemento(
          "h3",
          `Pedido #${pedido.numero_pedido || pedido.id}`
        ),
        elemento(
          "p",
          `Cliente: ${pedido.cliente_nome || "Não informado"}`
        ),
        elemento(
          "p",
          `Data: ${dataBR(pedido.criado_em)}`
        ),
        elemento(
          "h3",
          `Total do pedido: ${dinheiro(total)}`
        ),
        elemento(
          "p",
          `Valor recebido: ${dinheiro(pago)}`
        ),
        elemento(
          "p",
          `Falta receber: ${dinheiro(falta)}`
        ),
        elemento(
          "p",
          `Pagamento: ${nomeStatusPagamento[pagamento]}`
        )
      );

      // STATUS DE PRODUÇÃO

      const seletor = document.createElement("select");

      [
        ["orcamento", "Orçamento"],
        ["pedido_feito", "Pedido recebido"],
        ["em_producao", "Em produção"],
        ["finalizado", "Finalizado"],
        ["cancelado", "Cancelado"]
      ].forEach(([valor, texto]) => {
        const opcao = elemento("option", texto);
        opcao.value = valor;
        seletor.appendChild(opcao);
      });

      seletor.value = pedido.status || "pedido_feito";

      seletor.addEventListener("change", async () => {
        const statusAnterior = pedido.status;

        const { error } = await supabaseClient
          .from("pedidos")
          .update({ status: seletor.value })
          .eq("id", pedido.id);

        if (error) {
          alert("Não foi possível atualizar o pedido.");
          console.error(error);
          seletor.value = statusAnterior || "pedido_feito";
          return;
        }

        pedido.status = seletor.value;

        await carregarPedidos();
      });

      caixa.appendChild(seletor);

      // REGISTRAR NOVO PAGAMENTO

      const registrarPagamento = elemento(
        "button",
        "Registrar pagamento"
      );

      registrarPagamento.type = "button";
      registrarPagamento.disabled =
        falta <= 0 || pedido.status === "cancelado";

      registrarPagamento.addEventListener("click", async () => {
        const valorAnterior = Number(pedido.valor_pago || 0);
        const saldoAnterior = Math.max(0, total - valorAnterior);

        if (saldoAnterior <= 0) {
          alert("Este pedido já está totalmente pago.");
          return;
        }

        const respostaValor = prompt(
          `Pedido #${pedido.numero_pedido || pedido.id}\n\n` +
          `Total: ${dinheiro(total)}\n` +
          `Já recebido: ${dinheiro(valorAnterior)}\n` +
          `Falta receber: ${dinheiro(saldoAnterior)}\n\n` +
          "Digite o valor desta parcela:",
          saldoAnterior.toFixed(2)
        );

        if (respostaValor === null) return;

        const valorParcela = Number(
          respostaValor.trim().replace(",", ".")
        );

        if (
          !Number.isFinite(valorParcela) ||
          valorParcela <= 0 ||
          valorParcela > saldoAnterior
        ) {
          alert("Informe um valor válido, maior que zero e não superior ao saldo restante.");
          return;
        }

        const formaPagamento = prompt(
          "Informe a forma de pagamento:\n\n" +
          "Pix\n" +
          "Dinheiro\n" +
          "Cartão",
          "Pix"
        );

        if (!formaPagamento || !formaPagamento.trim()) {
          alert("Informe a forma de pagamento.");
          return;
        }

        const novoValorPago = valorAnterior + valorParcela;

        const novoStatusPagamento =
          novoValorPago >= total ? "pago" : "parcial";

        registrarPagamento.disabled = true;
        registrarPagamento.textContent = "Registrando...";

        // ATUALIZA O PEDIDO

        const { error: erroPedido } = await supabaseClient
          .from("pedidos")
          .update({
            valor_pago: novoValorPago,
            status_pagamento: novoStatusPagamento,
            forma_pagamento: formaPagamento.trim()
          })
          .eq("id", pedido.id);

        if (erroPedido) {
          console.error(erroPedido);
          alert("Não foi possível atualizar o pagamento do pedido.");
          registrarPagamento.disabled = false;
          registrarPagamento.textContent = "Registrar pagamento";
          return;
        }

        // REGISTRA A ENTRADA VINCULADA AO PEDIDO

        const { error: erroFinanceiro } = await supabaseClient
          .from("movimentacoes_financeiras")
          .insert({
            tipo: "entrada",
            descricao:
              `Pagamento do pedido #${pedido.numero_pedido || pedido.id} - ${pedido.cliente_nome || "Cliente"} (${formaPagamento.trim()})`,
            valor: valorParcela,
            pedido_id: pedido.id
          });

        if (erroFinanceiro) {
          console.error(erroFinanceiro);

          // RESTAURA O PEDIDO SE O LANÇAMENTO FINANCEIRO FALHAR

          const { error: erroRestauracao } = await supabaseClient
            .from("pedidos")
            .update({
              valor_pago: valorAnterior,
              status_pagamento: pedido.status_pagamento || "pendente",
              forma_pagamento: pedido.forma_pagamento || null
            })
            .eq("id", pedido.id);

          if (erroRestauracao) {
            console.error("Erro ao restaurar pagamento:", erroRestauracao);
            alert(
              "O lançamento financeiro falhou e não foi possível restaurar automaticamente o pedido. Confira os dados antes de tentar novamente."
            );
          } else {
            alert(
              "O pagamento não foi registrado no financeiro. O pedido foi restaurado. Tente novamente."
            );
          }

          registrarPagamento.disabled = false;
          registrarPagamento.textContent = "Registrar pagamento";
          return;
        }

        alert(
          `Pagamento registrado!\n\n` +
          `Recebido agora: ${dinheiro(valorParcela)}\n` +
          `Total recebido: ${dinheiro(novoValorPago)}\n` +
          `Saldo restante: ${dinheiro(Math.max(0, total - novoValorPago))}`
        );

        await carregarPainel();
      });

      caixa.appendChild(registrarPagamento);

      // EXCLUIR PEDIDO

      const excluirPedido = elemento("button", "Excluir pedido");
      excluirPedido.type = "button";

      excluirPedido.addEventListener("click", async () => {
        const confirmar = confirm(
          `Tem certeza que deseja excluir o pedido #${pedido.numero_pedido || pedido.id}?\n\nEssa ação não poderá ser desfeita.`
        );

        if (!confirmar) return;

        excluirPedido.disabled = true;
        excluirPedido.textContent = "Excluindo...";

        const { error } = await supabaseClient
          .from("pedidos")
          .delete()
          .eq("id", pedido.id);

        if (error) {
          console.error("Erro ao excluir pedido:", error);
          alert("Não foi possível excluir o pedido.");
          excluirPedido.disabled = false;
          excluirPedido.textContent = "Excluir pedido";
          return;
        }

        alert("Pedido excluído com sucesso!");

        await carregarPainel();
      });

      // GERAR PDF

      const pdf = elemento("button", "Gerar PDF");
      pdf.type = "button";

      pdf.addEventListener("click", () => gerarPDF(pedido));

      // ENVIAR PELO WHATSAPP

      const zap = elemento("button", "Enviar pelo WhatsApp");
      zap.type = "button";

      zap.addEventListener("click", () => enviarPedidoWhatsApp(pedido));

      caixa.append(
        excluirPedido,
        pdf,
        zap
      );

      lista.appendChild(caixa);
    });
  }

  filtro.addEventListener("change", exibirPedidos);

  exibirPedidos();

  await atualizarDashboard();
  await atualizarRelatorios();
}
      await atualizarDashboard();
    });

    caixa.appendChild(seletor);

    // EXCLUIR PEDIDO

    const excluirPedido = elemento("button", "Excluir pedido");
    excluirPedido.type = "button";

    excluirPedido.addEventListener("click", async () => {
      const confirmar = confirm(
        `Tem certeza que deseja excluir o pedido #${pedido.numero_pedido || pedido.id}?\n\nEssa ação não poderá ser desfeita.`
      );

      if (!confirmar) return;

      excluirPedido.disabled = true;
      excluirPedido.textContent = "Excluindo...";

      const { error } = await supabaseClient
        .from("pedidos")
        .delete()
        .eq("id", pedido.id);

      if (error) {
        console.error("Erro ao excluir pedido:", error);
        alert("Não foi possível excluir o pedido.");
        excluirPedido.disabled = false;
        excluirPedido.textContent = "Excluir pedido";
        return;
      }

      alert("Pedido excluído com sucesso!");

      await carregarPainel();
    });

    // GERAR PDF

    const pdf = elemento("button", "Gerar PDF");
    pdf.type = "button";

    pdf.addEventListener("click", () => gerarPDF(pedido));

    // ENVIAR PELO WHATSAPP

    const zap = elemento("button", "Enviar pelo WhatsApp");
    zap.type = "button";

    zap.addEventListener("click", () => enviarPedidoWhatsApp(pedido));

    caixa.append(
      excluirPedido,
      pdf,
      zap
    );

    area.appendChild(caixa);
  });

  await atualizarDashboard();
  await atualizarRelatorios();
}

async function carregarClientes() {
  const area = document.getElementById("lista-clientes");

  if (!area) return;

  const { data, error } = await supabaseClient
    .from("clientes")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    area.textContent =
      "Não foi possível carregar os clientes.";

    console.error(error);
    return;
  }

  area.replaceChildren();

  if (!data || !data.length) {
    area.textContent = "Ainda não há clientes cadastrados.";
    return;
  }

  data.forEach(cliente => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.append(
      elemento("h3", cliente.nome),
      elemento("p", `WhatsApp: ${cliente.whatsapp}`),
      elemento("p", `Cadastro: ${dataBR(cliente.criado_em)}`)
    );

    const historico = pedidosCarregados.filter(p =>
      p.cliente_whatsapp === cliente.whatsapp
    );

    caixa.appendChild(elemento(
      "p",
      `Pedidos registrados: ${historico.length}`
    ));

    const zap = elemento("button", "Conversar no WhatsApp");
    zap.type = "button";

    zap.addEventListener("click", () => {
      const numero = String(cliente.whatsapp).replace(/\D/g, "");
      window.open(`https://wa.me/${numero}`, "_blank");
    });

    caixa.appendChild(zap);
    area.appendChild(caixa);
  });
}

async function carregarFinanceiro() {
  const area = document.getElementById("resumo-financeiro");

  if (!area) return;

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
    <input id="financeiro-valor" type="number" min="0.01" step="0.01" required>
    <button type="submit">Salvar movimentação</button>
  `;

  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    const tipo = formulario.querySelector("#financeiro-tipo").value;
    const descricao = formulario.querySelector("#financeiro-descricao").value.trim();
    const valor = Number(formulario.querySelector("#financeiro-valor").value);

    if (!descricao || !Number.isFinite(valor) || valor <= 0) return;

    const { error } = await supabaseClient
      .from("movimentacoes_financeiras")
      .insert({ tipo, descricao, valor });

    if (error) {
      alert("Não foi possível salvar a movimentação.");
      console.error(error);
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
    area.appendChild(elemento(
      "p",
      "Não foi possível consultar o financeiro."
    ));

    console.error(error);
    return;
  }

  let entradas = 0;
  let saidas = 0;

  (data || []).forEach(mov => {
    if (mov.tipo === "entrada") entradas += Number(mov.valor);
    if (mov.tipo === "saida") saidas += Number(mov.valor);
  });

  area.append(
    elemento("h3", `Entradas: ${dinheiro(entradas)}`),
    elemento("h3", `Despesas: ${dinheiro(saidas)}`),
    elemento("h2", `Saldo: ${dinheiro(entradas - saidas)}`)
  );

  (data || []).forEach(mov => {
    area.appendChild(elemento(
      "p",
      `${dataBR(mov.data_movimentacao)} — ${mov.tipo} — ${mov.descricao}: ${dinheiro(mov.valor)}`
    ));
  });
}

async function carregarVisitas() {
  const area = document.getElementById("resumo-visitas");

  if (!area) return;

  const { data, error } = await supabaseClient
    .from("visitas_loja")
    .select("id,pagina,produto_id,visitado_em");

  if (error) {
    area.textContent =
      "Não foi possível consultar as visitas.";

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

// INDICADORES E RELATÓRIOS

async function atualizarDashboard() {
  const area = document.getElementById("resumo-dashboard");

  if (!area) {
    console.warn("Elemento #resumo-dashboard não encontrado no admin.html.");
    return;
  }

  const { data, error } = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("tipo,valor,data_movimentacao");

  if (error) {
    console.error("Erro ao atualizar o resumo:", error);
    area.textContent = "Não foi possível atualizar o resumo da loja.";
    return;
  }

  const movimentacoes = data || [];
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  const entradas = movimentacoes.filter(m => m.tipo === "entrada");

  const somar = lista => lista.reduce(
    (soma, item) => soma + Number(item.valor),
    0
  );

  const entradasHoje = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= hoje
  ));

  const entradasSemana = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= semana
  ));

  const entradasMes = somar(entradas.filter(m =>
    new Date(m.data_movimentacao) >= mes
  ));

  const pedidosAbertos = pedidosCarregados.filter(p =>
    ["pedido_feito", "em_producao"].includes(p.status)
  ).length;

  area.replaceChildren(
    elemento("h3", `Pedidos em andamento: ${pedidosAbertos}`),
    elemento("h3", `Entradas hoje: ${dinheiro(entradasHoje)}`),
    elemento("h3", `Entradas nesta semana: ${dinheiro(entradasSemana)}`),
    elemento("h3", `Entradas neste mês: ${dinheiro(entradasMes)}`)
  );
}

async function atualizarRelatorios() {
  const area = document.getElementById("relatorio-vendas");

  if (!area) {
    console.warn("Elemento #relatorio-vendas não encontrado no admin.html.");
    return;
  }

  const vendas = pedidosCarregados.filter(pedidoEhVenda);

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const semana = inicioSemana();
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  const contar = lista => lista.length;

  area.replaceChildren(
    elemento("h3", `Pedidos registrados: ${vendas.length}`),
    elemento("p", `Pedidos hoje: ${contar(vendas.filter(p => new Date(p.criado_em) >= hoje))}`),
    elemento("p", `Pedidos nesta semana: ${contar(vendas.filter(p => new Date(p.criado_em) >= semana))}`),
    elemento("p", `Pedidos neste mês: ${contar(vendas.filter(p => new Date(p.criado_em) >= mes))}`),
    elemento("p", "Orçamentos e cancelamentos não são contados como vendas.")
  );
}

// WHATSAPP E PDF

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

  const url =
    `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(mensagem)}`;

  window.open(url, "_blank");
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

// REGISTRAR PEDIDO E PAGAMENTO PELO ORÇAMENTO

const botaoRegistrarPedido = document.createElement("button");

botaoRegistrarPedido.type = "button";
botaoRegistrarPedido.textContent = "Registrar pedido e pagamento";

document
  .getElementById("orcamento-limpar")
  .insertAdjacentElement("beforebegin", botaoRegistrarPedido);

botaoRegistrarPedido.addEventListener("click", registrarPedidoOrcamento);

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
    total.toFixed(2)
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
    valorPago >= total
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
        produtos: produtos,
        status: "pedido_feito",
        observacoes: observacoes
      })
      .select()
      .single();

    if (error) throw error;

    if (valorPago > 0) {
      const { error: erroFinanceiro } = await supabaseClient
        .from("movimentacoes_financeiras")
        .insert({
          tipo: "entrada",
          descricao: `Pagamento do pedido #${pedido.numero_pedido || pedido.id} - ${cliente} (${formaPagamento})`,
          valor: valorPago
        });

      if (erroFinanceiro) {
        console.error("Erro ao lançar pagamento:", erroFinanceiro);

        alert(
          "O pedido foi registrado, mas o pagamento não entrou no Financeiro. Registre essa entrada manualmente para não perder o controle."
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

// GERENCIAMENTO DE TEMAS DE PRODUTOS

const formularioTema = document.getElementById("form-tema");
const listaTemas = document.getElementById("lista-temas");
const mensagemTema = document.getElementById("mensagem-tema");
const seletorProdutosTema = document.getElementById("tema-produtos");
const pesquisaProdutosTema = document.getElementById("tema-pesquisa-produtos");

let produtosDisponiveisTemas = [];
let produtosSelecionadosTema = new Set();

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
      .from("tema_produtos")
      .select("tema_id, produto_id");

  if (erroRelacionamentos) {
    console.error("Erro ao carregar produtos dos temas:", erroRelacionamentos);
    mensagemTema.textContent =
      "Não foi possível carregar os produtos vinculados aos temas. Confira as permissões da tabela tema_produtos.";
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

    const produtosDoTema = (relacionamentos || []).filter(
      rel => String(rel.tema_id) === String(tema.id)
    );

    const nomesProdutos = produtosDoTema.map(rel => {
      const produto = produtosDisponiveisTemas.find(
        item => String(item.id) === String(rel.produto_id)
      );

      return produto ? produto.nome : `Produto #${rel.produto_id}`;
    });

    const listaProdutos = elemento(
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

      const { error: erroVinculos } = await supabaseClient
        .from("tema_produtos")
        .delete()
        .eq("tema_id", tema.id);

      if (erroVinculos) {
        console.error("Erro ao remover vínculos:", erroVinculos);
        alert("Não foi possível remover os produtos vinculados.");
        excluir.disabled = false;
        return;
      }

      const { error: erroExclusao } = await supabaseClient
        .from("temas")
        .delete()
        .eq("id", tema.id);

      if (erroExclusao) {
        console.error("Erro ao excluir tema:", erroExclusao);
        alert("Não foi possível excluir o tema.");
        excluir.disabled = false;
        return;
      }

      limparFormularioTema();
      await carregarTemasAdmin();
      mensagemTema.textContent = "Tema excluído com sucesso!";
    });

    caixa.append(
      emoji,
      titulo,
      descricao,
      status,
      listaProdutos,
      editar,
      ativar,
      excluir
    );

    listaTemas.appendChild(caixa);
  });

  mensagemTema.textContent = "";
}

// CARREGAR PRODUTOS DISPONÍVEIS PARA TEMAS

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

// MOSTRAR PRODUTOS COM PESQUISA E CAIXINHAS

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

if (pesquisaProdutosTema) {
  pesquisaProdutosTema.addEventListener(
    "input",
    mostrarProdutosParaTemas
  );
}

// EDITAR TEMA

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

// LIMPAR FORMULÁRIO DE TEMA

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

// SALVAR TEMA E PRODUTOS VINCULADOS

formularioTema.addEventListener("submit", async event => {
  event.preventDefault();

  const id = document.getElementById("tema-id").value;
  const nome = document.getElementById("tema-nome").value.trim();
  const imagem = document.getElementById("tema-imagem").value.trim();
  const descricao = document.getElementById("tema-descricao").value.trim();
  const ativo = document.getElementById("tema-ativo").checked;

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

      const { error: erroRemocao } = await supabaseClient
        .from("tema_produtos")
        .delete()
        .eq("tema_id", temaSalvo.id);

      if (erroRemocao) throw erroRemocao;

    } else {
      const { data, error } = await supabaseClient
        .from("temas")
        .insert(dadosTema)
        .select()
        .single();

      if (error) throw error;

      temaSalvo = data;
    }

    if (produtosSelecionados.length) {
      const relacionamentos = produtosSelecionados.map(produtoId => ({
        tema_id: temaSalvo.id,
        produto_id: produtoId
      }));

      const { error: erroVinculos } = await supabaseClient
        .from("tema_produtos")
        .insert(relacionamentos);

      if (erroVinculos) throw erroVinculos;
    }

    limparFormularioTema();
    await carregarTemasAdmin();

    mensagemTema.textContent = "Tema salvo com sucesso! 🎀";

  } catch (erro) {
    console.error("Erro ao salvar tema:", erro);

    mensagemTema.textContent =
      "Não foi possível salvar o tema. Confira as permissões das tabelas e tente novamente.";

  } finally {
    botao.disabled = false;

    if (!document.getElementById("tema-id").value) {
      botao.textContent = "Salvar tema";
    }
  }
});

// CANCELAR EDIÇÃO DE TEMA

document.getElementById("btn-cancelar-tema")
  .addEventListener("click", () => {
    limparFormularioTema();
    mensagemTema.textContent = "Edição cancelada.";
  });

// INICIALIZAÇÃO

adicionarCampoKit();

tipoPreco.dispatchEvent(new Event("change"));

mostrarSecaoAdmin("inicio-admin");

atualizarOrcamento();

verificarAdministradora();
