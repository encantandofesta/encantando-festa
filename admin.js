```javascript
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
let temasDisponiveis = [];

// TEMAS QUE PODEM SER ASSOCIADOS AOS PRODUTOS

function criarSeletorTemasProduto() {
  if (document.getElementById("seletor-temas-produto")) return;

  const campo = document.createElement("div");
  campo.id = "seletor-temas-produto";
  campo.style.margin = "15px 0";

  campo.innerHTML = `
    <h3>🎈 Escolha os temas deste produto</h3>
    <p>Marque todos os temas aos quais este produto pertence.</p>
    <div id="opcoes-temas-produto">
      Carregando temas...
    </div>
  `;

  const descricao = document.getElementById("descricao-produto");

  if (descricao && descricao.parentElement) {
    descricao.parentElement.insertBefore(campo, descricao);
  }
}

async function carregarTemasNoFormulario() {
  criarSeletorTemasProduto();

  const area = document.getElementById("opcoes-temas-produto");

  const { data, error } = await supabaseClient
    .from("temas")
    .select("id,nome")
    .eq("ativo", true)
    .order("nome");

  if (error) {
    area.textContent = "Não foi possível carregar os temas.";
    console.error(error);
    return;
  }

  temasDisponiveis = data || [];
  area.replaceChildren();

  if (!temasDisponiveis.length) {
    area.textContent = "Cadastre primeiro um tema na seção Temas da Festa.";
    return;
  }

  temasDisponiveis.forEach(tema => {
    const linha = document.createElement("label");
    linha.style.display = "block";
    linha.style.margin = "8px 0";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = tema.id;
    checkbox.className = "tema-produto-checkbox";

    linha.append(checkbox, document.createTextNode(" 🎀 " + tema.nome));
    area.appendChild(linha);
  });
}

function obterTemasSelecionados() {
  return Array.from(
    document.querySelectorAll(".tema-produto-checkbox:checked")
  ).map(campo => Number(campo.value));
}
// ADICIONAR PRODUTOS JÁ CADASTRADOS AOS TEMAS

async function criarAreaVincularProdutos() {
  if (document.getElementById("area-vincular-produtos")) return;

  const area = document.createElement("section");
  area.id = "area-vincular-produtos";
  area.className = "produto";
  area.style.margin = "25px 0";
  area.style.padding = "20px";

  area.innerHTML = `
    <h2>🎀 Adicionar produtos já cadastrados aos temas</h2>
    <p>Escolha um tema e marque os produtos que deseja colocar nele.</p>

    <label for="tema-vincular">Escolha o tema:</label>
    <select id="tema-vincular">
      <option value="">Selecione um tema</option>
    </select>

    <div id="produtos-para-vincular" style="margin:15px 0">
      Escolha um tema para ver os produtos.
    </div>

    <button type="button" id="btn-vincular-produtos">
      🎈 Adicionar produtos ao tema
    </button>

    <p id="mensagem-vincular-produtos"></p>
  `;

  formularioProduto.insertAdjacentElement("afterend", area);

  const seletor = area.querySelector("#tema-vincular");

  temasDisponiveis.forEach(tema => {
    const opcao = elemento("option", tema.nome);
    opcao.value = tema.id;
    seletor.appendChild(opcao);
  });

  seletor.addEventListener("change", carregarProdutosParaVincular);

  area.querySelector("#btn-vincular-produtos")
    .addEventListener("click", salvarVinculosProdutos);
}

async function carregarProdutosParaVincular() {
  const temaId = document.getElementById("tema-vincular").value;
  const area = document.getElementById("produtos-para-vincular");

  area.replaceChildren();

  if (!temaId) {
    area.textContent = "Escolha um tema para ver os produtos.";
    return;
  }

  area.textContent = "Carregando produtos...";

  const { data: produtos, error } = await supabaseClient
    .from("produtos")
    .select("id,nome,categoria,ativo")
    .eq("ativo", true)
    .order("nome");

  if (error) {
    area.textContent = "Não foi possível carregar os produtos.";
    console.error(error);
    return;
  }

  const { data: vinculados, error: erroVinculos } = await supabaseClient
    .from("tema_produtos")
    .select("produto_id")
    .eq("tema_id", Number(temaId));

  if (erroVinculos) {
    area.textContent = "Não foi possível consultar os produtos deste tema.";
    console.error(erroVinculos);
    return;
  }

  const idsVinculados = new Set(
    (vinculados || []).map(item => Number(item.produto_id))
  );

  area.replaceChildren();

  if (!produtos || !produtos.length) {
    area.textContent = "Nenhum produto ativo cadastrado.";
    return;
  }

  produtos.forEach(produto => {
    const linha = document.createElement("label");
    linha.style.display = "block";
    linha.style.margin = "10px 0";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = produto.id;
    checkbox.className = "produto-vincular-checkbox";
    checkbox.checked = idsVinculados.has(Number(produto.id));
    checkbox.disabled = checkbox.checked;

    const texto = document.createTextNode(
      ` 🎁 ${produto.nome} (${produto.categoria || "Sem categoria"})` +
      (checkbox.checked ? " — Já está neste tema" : "")
    );

    linha.append(checkbox, texto);
    area.appendChild(linha);
  });
}

async function salvarVinculosProdutos() {
  const temaId = document.getElementById("tema-vincular").value;
  const mensagem = document.getElementById("mensagem-vincular-produtos");

  if (!temaId) {
    mensagem.textContent = "Escolha um tema primeiro.";
    return;
  }

  const selecionados = Array.from(
    document.querySelectorAll(".produto-vincular-checkbox:checked:not(:disabled)")
  );

  if (!selecionados.length) {
    mensagem.textContent = "Marque pelo menos um produto novo.";
    return;
  }

  const ligacoes = selecionados.map(campo => ({
    tema_id: Number(temaId),
    produto_id: Number(campo.value)
  }));

  mensagem.textContent = "Adicionando produtos ao tema...";

  const { error } = await supabaseClient
    .from("tema_produtos")
    .insert(ligacoes);

  if (error) {
    console.error("Erro ao vincular produtos:", error);
    mensagem.textContent = "Não foi possível adicionar. Confira as permissões.";
    return;
  }

  mensagem.textContent = "Produtos adicionados ao tema com sucesso! 🎀";

  await carregarProdutosParaVincular();
}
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

// TEMAS DA FESTA

const formularioTema = document.getElementById("form-tema");
const listaTemas = document.getElementById("lista-temas");
const avisoTema = document.getElementById("aviso-tema");

async function carregarTemasAdmin() {
  if (!listaTemas) return;

  listaTemas.textContent = "Carregando temas...";

  const { data, error } = await supabaseClient
    .from("temas")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    listaTemas.textContent = "Erro ao carregar temas.";
    console.error("Erro ao carregar temas:", error);
    return;
  }

  listaTemas.replaceChildren();

  if (!data || !data.length) {
    listaTemas.textContent = "Nenhum tema cadastrado ainda.";
    return;
  }

  data.forEach(tema => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    const nome = elemento("h3", tema.nome);
    const descricao = elemento("p", tema.descricao || "");
    const status = elemento("p", tema.ativo ? "Ativo" : "Inativo");

    caixa.appendChild(nome);

    if (tema.imagem) {
      const foto = document.createElement("img");
      foto.src = tema.imagem;
      foto.alt = tema.nome;
      foto.style.maxWidth = "180px";
      foto.style.borderRadius = "10px";
      caixa.appendChild(foto);
    }

    caixa.append(descricao, status);

    const ativar = elemento(
      "button",
      tema.ativo ? "Desativar tema" : "Ativar tema"
    );

    ativar.type = "button";

    ativar.addEventListener("click", async () => {
      const { error } = await supabaseClient
        .from("temas")
        .update({ ativo: !tema.ativo })
        .eq("id", tema.id);

      if (error) {
        alert("Não foi possível alterar o tema.");
        console.error(error);
        return;
      }

      await carregarTemasAdmin();
      await carregarTemasNoFormulario();
    });

    const excluir = elemento("button", "Excluir tema");
    excluir.type = "button";

    excluir.addEventListener("click", async () => {
      if (!confirm(`Deseja excluir o tema "${tema.nome}"?`)) return;

      const { error } = await supabaseClient
        .from("temas")
        .delete()
        .eq("id", tema.id);

      if (error) {
        alert("Não foi possível excluir o tema.");
        console.error(error);
        return;
      }

      await carregarTemasAdmin();
      await carregarTemasNoFormulario();
    });

    caixa.append(ativar, excluir);
    listaTemas.appendChild(caixa);
  });
}

if (formularioTema) {
  formularioTema.addEventListener("submit", async event => {
    event.preventDefault();

    if (!avisoTema) return;

    avisoTema.textContent = "Salvando tema...";

    const nome = document.getElementById("nome-tema").value.trim();
    const arquivo = document.getElementById("foto-tema").files[0];
    const descricao = document.getElementById("mensagem-tema").value.trim();

    if (!nome || !arquivo || !arquivo.type.startsWith("image/")) {
      avisoTema.textContent =
        "Informe o nome e escolha uma imagem válida.";
      return;
    }

    try {
      const extensao = arquivo.name.split(".").pop()
        .replace(/[^a-zA-Z0-9]/g, "");

      const nomeArquivo =
        `tema-${Date.now()}-${crypto.randomUUID()}.${extensao}`;

      const { error: erroFoto } = await supabaseClient.storage
        .from("fotos-produtos")
        .upload(nomeArquivo, arquivo);

      if (erroFoto) throw erroFoto;

      const { data: fotoPublica } = supabaseClient.storage
        .from("fotos-produtos")
        .getPublicUrl(nomeArquivo);

      const { error } = await supabaseClient
        .from("temas")
        .insert({
          nome,
          imagem: fotoPublica.publicUrl,
          descricao,
          ativo: true
        });

      if (error) throw error;

      avisoTema.textContent = "Tema cadastrado com sucesso! 🎀";
      formularioTema.reset();

      await carregarTemasAdmin();
      await carregarTemasNoFormulario();

    } catch (erro) {
      console.error("Erro ao cadastrar tema:", erro);

      avisoTema.textContent =
        "Não foi possível salvar. Confira as permissões de fotos e temas.";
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

  await carregarCategorias();
  await carregarModelosKits();
  await listarProdutosAdmin();
  await carregarTemasAdmin();
  await carregarTemasNoFormulario();
  await carregarPainel();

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
  document.getElementById("preco-produto").required = unidade;
});

function adicionarCampoKit(quantidade = "", preco = "") {
  const linha = document.createElement("div");
  linha.className = "opcao-kit";

  const qtd = document.createElement("input");
  qtd.type = "number";
  qtd.min = "1";
  qtd.placeholder = "Quantidade de peças";
  qtd.value = quantidade;
  qtd.className = "quantidade-kit";
  qtd.required = true;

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

  linha.append(qtd, valor, remover);

  document.getElementById("lista-kits").appendChild(linha);
}

document.getElementById("btn-adicionar-kit")
  .addEventListener("click", () => adicionarCampoKit());

function obterOpcoesKits() {
  const opcoes = [];

  document.querySelectorAll(".opcao-kit").forEach(linha => {
    const quantidade = Number(
      linha.querySelector(".quantidade-kit").value
    );

    const preco = Number(
      linha.querySelector(".preco-kit").value
    );

    if (
      Number.isInteger(quantidade) &&
      quantidade > 0 &&
      preco > 0
    ) {
      opcoes.push({ quantidade, preco });
    }
  });

  return opcoes.sort((a, b) => a.quantidade - b.quantidade);
}

async function carregarCategorias() {
  const { data, error } = await supabaseClient
    .from("categorias")
    .select("nome")
    .order("nome");

  if (error) {
    console.error(error);
    return;
  }

  const lista = document.getElementById("categorias-salvas");
  lista.replaceChildren();

  (data || []).forEach(categoria => {
    const opcao = elemento("option");
    opcao.value = categoria.nome;
    lista.appendChild(opcao);
  });
}

async function salvarCategoria(nome) {
  const { error } = await supabaseClient
    .from("categorias")
    .upsert(
      { nome },
      { onConflict: "nome", ignoreDuplicates: true }
    );

  if (error) throw error;
}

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
      adicionarCampoKit(opcao.quantidade, opcao.preco);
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
  const temasSelecionados = obterTemasSelecionados();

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
      mensagemAdmin.textContent = "Confira as opções de kits.";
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

    // CADASTRAR PRODUTO E RECEBER O ID

    const { data: produtoCriado, error } = await supabaseClient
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
      })
      .select("id")
      .single();

    if (error) throw error;

    // ASSOCIAR O PRODUTO AOS TEMAS ESCOLHIDOS

    if (temasSelecionados.length > 0) {
      const ligacoes = temasSelecionados.map(temaId => ({
        tema_id: temaId,
        produto_id: produtoCriado.id
      }));

      const { error: erroTemas } = await supabaseClient
        .from("tema_produtos")
        .insert(ligacoes);

      if (erroTemas) {
        console.error(
          "Produto criado, mas os temas não foram associados:",
          erroTemas
        );

        mensagemAdmin.textContent =
          "Produto cadastrado, mas não foi possível associar os temas. Não cadastre novamente. Confira as permissões.";

        await listarProdutosAdmin();
        return;
      }
    }

    await salvarCategoria(categoria);

    mensagemAdmin.textContent =
      "Produto cadastrado com sucesso! 🎀";

    formularioProduto.reset();

    document.getElementById("lista-kits").replaceChildren();
    document.getElementById("campo-preco-unidade").hidden = false;
    document.getElementById("campo-kits").hidden = true;
    document.getElementById("preco-produto").required = true;

    await carregarCategorias();
    await listarProdutosAdmin();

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

    const titulo = elemento("h3", produto.nome);
    const detalhes = elemento("p");

    if (produto.tipo_preco === "kit") {
      detalhes.textContent = "Kits: " +
        (produto.opcoes_kit || []).map(kit =>
          `${kit.quantidade} peças: ${dinheiro(kit.preco)}`
        ).join(" | ");
    } else {
      detalhes.textContent =
        `${produto.categoria} — ${dinheiro(produto.preco)} por unidade`;
    }

    const status = elemento(
      "p",
      produto.ativo ? "Ativo" : "Inativo"
    );

    const editar = elemento("button", "Editar nome e descrição");
    editar.type = "button";

    editar.addEventListener("click", async () => {
      const novoNome = prompt("Nome do produto:", produto.nome);

      if (novoNome === null || !novoNome.trim()) return;

      const novaDescricao = prompt(
        "Descrição:",
        produto.descricao || ""
      );

      if (novaDescricao === null) return;

      const { error } = await supabaseClient
        .from("produtos")
        .update({
          nome: novoNome.trim(),
          descricao: novaDescricao.trim()
        })
        .eq("id", produto.id);

      if (error) {
        alert("Não foi possível editar.");
        console.error(error);
      } else {
        await listarProdutosAdmin();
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
      }
    });

    item.append(
      titulo,
      detalhes,
      status,
      editar,
      ativar,
      excluir
    );

    listaProdutos.appendChild(item);
  });
}

// PAINEL: PEDIDOS, CLIENTES, FINANCEIRO E RELATÓRIOS

async function carregarPainel() {
  await Promise.all([
    carregarPedidos(),
    carregarClientes(),
    carregarFinanceiro(),
    carregarVisitas(),
    carregarCupons()
  ]);
}

async function carregarPedidos() {
  const area = document.getElementById("lista-pedidos");
  area.textContent = "Carregando pedidos...";

  const { data, error } = await supabaseClient
    .from("pedidos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    area.textContent =
      "Não foi possível carregar os pedidos.";

    console.error(error);
    return;
  }

  pedidosCarregados = data || [];
  area.replaceChildren();

  if (!pedidosCarregados.length) {
    area.textContent = "Ainda não há pedidos.";
  }

  pedidosCarregados.forEach(pedido => {
    const caixa = document.createElement("div");
    caixa.className = "produto";

    caixa.appendChild(elemento(
      "h3",
      `Pedido #${pedido.numero_pedido || pedido.id}`
    ));

    caixa.appendChild(elemento(
      "p",
      `Cliente: ${pedido.cliente_nome || "Não informado"}`
    ));

    caixa.appendChild(elemento(
      "p",
      `WhatsApp: ${pedido.cliente_whatsapp || "-"}`
    ));

    caixa.appendChild(elemento(
      "p",
      `Data: ${dataBR(pedido.criado_em)}`
    ));

    caixa.appendChild(elemento(
      "p",
      `Tema: ${pedido.tema_festa || "-"}`
    ));

    caixa.appendChild(elemento(
      "p",
      `Total: ${dinheiro(pedido.valor_total)}`
    ));

    caixa.appendChild(elemento(
      "p",
      `Produtos: ${JSON.stringify(pedido.produtos || [])}`
    ));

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
      const { error } = await supabaseClient
        .from("pedidos")
        .update({ status: seletor.value })
        .eq("id", pedido.id);

      if (error) {
        alert("Não foi possível atualizar o pedido.");
        console.error(error);
        seletor.value = pedido.status;
        return;
      }

      pedido.status = seletor.value;

      await carregarPedidos();
      await atualizarRelatorios();
    });

    caixa.appendChild(seletor);

    const pdf = elemento("button", "Gerar PDF");
    pdf.type = "button";
    pdf.addEventListener("click", () => gerarPDF(pedido));

    const zap = elemento("button", "Enviar pelo WhatsApp");
    zap.type = "button";
    zap.addEventListener("click", () => enviarPedidoWhatsApp(pedido));

    caixa.append(pdf, zap);
    area.appendChild(caixa);
  });

  await atualizarDashboard();
  await atualizarRelatorios();
}

async function carregarClientes() {
  const area = document.getElementById("lista-clientes");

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
    area.textContent = "Ainda não há clientes cadastradas.";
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

async function carregarCupons() {
  const area = document.getElementById("lista-cupons");

  const { data, error } = await supabaseClient
    .from("cupons")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    area.textContent = "Não foi possível carregar os cupons.";
    console.error(error);
    return;
  }

  area.replaceChildren();

  if (!data || !data.length) {
    area.textContent = "Nenhum cupom cadastrado.";
    return;
  }

  data.forEach(cupom => {
    area.appendChild(elemento(
      "p",
      `${cupom.codigo} — ${cupom.valor_desconto} — ${cupom.ativo ? "Ativo" : "Inativo"}`
    ));
  });
}

// INDICADORES E RELATÓRIOS

async function atualizarDashboard() {
  const area = document.getElementById("resumo-dashboard");

  const { data, error } = await supabaseClient
    .from("movimentacoes_financeiras")
    .select("tipo,valor,data_movimentacao");

  if (error) {
    console.error(error);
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
      `).join("")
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

// INICIALIZAÇÃO

adicionarCampoKit();
verificarAdministradora();
```
await criarAreaVincularProdutos();
