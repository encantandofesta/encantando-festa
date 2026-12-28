
// ENCANTANDO FESTA
// Login, produtos, categorias e modelos de kits

const areaLogin = document.getElementById("area-login");
const painelAdmin = document.getElementById("painel-admin");
const mensagemLogin = document.getElementById("mensagem-login");
const mensagemAdmin = document.getElementById("mensagem-admin");

const formularioProduto = document.getElementById("form-produto");
const listaProdutos = document.getElementById("lista-admin");

let modelosKits = [];

// Formatar valores em reais
function dinheiro(valor) {
  return Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

// Verificar se é administradora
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

  return true;
}

// Login
document.getElementById("form-login")
  .addEventListener("submit", async function(event) {
    event.preventDefault();

    mensagemLogin.textContent = "Verificando acesso...";

    const email =
      document.getElementById("email-login").value.trim();

    const senha =
      document.getElementById("senha-login").value;

    const { error } = await supabaseClient.auth
      .signInWithPassword({
        email,
        password: senha
      });

    if (error) {
      mensagemLogin.textContent =
        "E-mail ou senha incorretos.";
      return;
    }

    await verificarAdministradora();
  });

// Sair
document.getElementById("btn-sair")
  .addEventListener("click", async function() {
    await supabaseClient.auth.signOut();

    painelAdmin.hidden = true;
    areaLogin.hidden = false;

    document.getElementById("form-login").reset();
    mensagemLogin.textContent = "Você saiu do painel.";
  });

// Mostrar ou esconder campos de preço
const tipoPreco = document.getElementById("tipo-preco");

tipoPreco.addEventListener("change", function() {
  const porUnidade = tipoPreco.value === "unidade";

  document.getElementById("campo-preco-unidade").hidden =
    !porUnidade;

  document.getElementById("campo-kits").hidden =
    porUnidade;

  document.getElementById("preco-produto").required =
    porUnidade;
});

// Criar uma opção de kit
function adicionarCampoKit(quantidade = "", preco = "") {
  const lista = document.getElementById("lista-kits");

  const linha = document.createElement("div");
  linha.className = "opcao-kit";

  const campoQuantidade = document.createElement("input");
  campoQuantidade.type = "number";
  campoQuantidade.min = "1";
  campoQuantidade.placeholder = "Quantidade de peças";
  campoQuantidade.value = quantidade;
  campoQuantidade.className = "quantidade-kit";
  campoQuantidade.required = true;

  const campoPreco = document.createElement("input");
  campoPreco.type = "number";
  campoPreco.min = "0.01";
  campoPreco.step = "0.01";
  campoPreco.placeholder = "Preço do kit (R$)";
  campoPreco.value = preco;
  campoPreco.className = "preco-kit";
  campoPreco.required = true;

  const remover = document.createElement("button");
  remover.type = "button";
  remover.textContent = "Remover";

  remover.addEventListener("click", function() {
    linha.remove();
  });

  linha.append(
    campoQuantidade,
    campoPreco,
    remover
  );

  lista.appendChild(linha);
}

// Botão para adicionar kits
document.getElementById("btn-adicionar-kit")
  .addEventListener("click", function() {
    adicionarCampoKit();
  });

// Ler opções de kits preenchidas
function obterOpcoesKits() {
  const linhas = document.querySelectorAll(".opcao-kit");

  const opcoes = [];

  linhas.forEach(linha => {
    const quantidade = Number(
      linha.querySelector(".quantidade-kit").value
    );

    const preco = Number(
      linha.querySelector(".preco-kit").value
    );

    if (
      Number.isInteger(quantidade) &&
      quantidade > 0 &&
      Number.isFinite(preco) &&
      preco > 0
    ) {
      opcoes.push({ quantidade, preco });
    }
  });

  return opcoes.sort(
    (a, b) => a.quantidade - b.quantidade
  );
}

// Carregar categorias salvas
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

  data.forEach(categoria => {
    const opcao = document.createElement("option");
    opcao.value = categoria.nome;
    lista.appendChild(opcao);
  });
}

// Salvar categoria para reutilizar
async function salvarCategoria(nome) {
  const { error } = await supabaseClient
    .from("categorias")
    .upsert(
      { nome },
      { onConflict: "nome", ignoreDuplicates: true }
    );

  if (error) throw error;
}

// Carregar modelos de kits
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

  const inicial = document.createElement("option");
  inicial.value = "";
  inicial.textContent = "Escolher modelo salvo";
  seletor.appendChild(inicial);

  modelosKits.forEach(modelo => {
    const opcao = document.createElement("option");
    opcao.value = modelo.id;
    opcao.textContent = modelo.nome;
    seletor.appendChild(opcao);
  });
}

// Escolher modelo de kit salvo
document.getElementById("modelo-kit")
  .addEventListener("change", function() {
    const modelo = modelosKits.find(
      item => String(item.id) === this.value
    );

    if (!modelo) return;

    const lista = document.getElementById("lista-kits");
    lista.replaceChildren();

    modelo.opcoes.forEach(opcao => {
      adicionarCampoKit(
        opcao.quantidade,
        opcao.preco
      );
    });
  });

// Salvar modelo de kits
document.getElementById("btn-salvar-modelo-kit")
  .addEventListener("click", async function() {
    const nome = document
      .getElementById("nome-modelo-kit")
      .value.trim();

    const opcoes = obterOpcoesKits();

    if (!nome) {
      mensagemAdmin.textContent =
        "Digite um nome para o modelo.";
      return;
    }

    if (!opcoes.length) {
      mensagemAdmin.textContent =
        "Adicione pelo menos uma opção de kit.";
      return;
    }

    mensagemAdmin.textContent = "Salvando modelo...";

    const { error } = await supabaseClient
      .from("modelos_kits")
      .upsert(
        { nome, opcoes },
        { onConflict: "nome" }
      );

    if (error) {
      console.error(error);
      mensagemAdmin.textContent =
        "Não foi possível salvar o modelo.";
      return;
    }

    mensagemAdmin.textContent =
      "Modelo salvo com sucesso! 🎀";

    document.getElementById("nome-modelo-kit").value = "";

    await carregarModelosKits();
  });

// Cadastrar produto
formularioProduto.addEventListener(
  "submit",
  async function(event) {
    event.preventDefault();

    mensagemAdmin.textContent = "Salvando produto...";

    const nome = document
      .getElementById("nome-produto").value.trim();

    const categoria = document
      .getElementById("categoria-produto").value.trim();

    const descricao = document
      .getElementById("descricao-produto").value.trim();

    const arquivo = document
      .getElementById("foto-produto").files[0];

    const tipo = tipoPreco.value;

    let preco = 0;
    let opcoesKit = [];

    if (!nome || !categoria) {
      mensagemAdmin.textContent =
        "Preencha o nome e a categoria.";
      return;
    }

    if (!arquivo || !arquivo.type.startsWith("image/")) {
      mensagemAdmin.textContent =
        "Escolha uma imagem válida.";
      return;
    }

    if (tipo === "unidade") {
      preco = Number(
        document.getElementById("preco-produto").value
      );

      if (!Number.isFinite(preco) || preco <= 0) {
        mensagemAdmin.textContent =
          "Informe um preço válido por unidade.";
        return;
      }
    } else {
      opcoesKit = obterOpcoesKits();

      if (!opcoesKit.length) {
        mensagemAdmin.textContent =
          "Adicione pelo menos uma opção de kit válida.";
        return;
      }

      if (
        document.querySelectorAll(".opcao-kit").length !==
        opcoesKit.length
      ) {
        mensagemAdmin.textContent =
          "Confira as quantidades e preços dos kits.";
        return;
      }

      preco = Math.min(
        ...opcoesKit.map(opcao => opcao.preco)
      );
    }

    try {
      const extensao =
        arquivo.name.split(".").pop().replace(/[^a-zA-Z0-9]/g, "");

      const nomeArquivo =
        `${Date.now()}-${crypto.randomUUID()}.${extensao}`;

      const { error: erroFoto } = await supabaseClient
        .storage
        .from("fotos-produtos")
        .upload(nomeArquivo, arquivo);

      if (erroFoto) throw erroFoto;

      const { data: fotoPublica } = supabaseClient
        .storage
        .from("fotos-produtos")
        .getPublicUrl(nomeArquivo);

      const { error: erroProduto } = await supabaseClient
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

      if (erroProduto) throw erroProduto;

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
        "Não foi possível cadastrar. Confira as permissões e tente novamente.";
    }
  }
);

// Listar produtos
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

    const titulo = document.createElement("h3");
    titulo.textContent = produto.nome;

    const detalhes = document.createElement("p");

    if (produto.tipo_preco === "kit") {
      const kits = Array.isArray(produto.opcoes_kit)
        ? produto.opcoes_kit
        : [];

      detalhes.textContent =
        `${produto.categoria} — Kits: ` +
        kits.map(kit =>
          `${kit.quantidade} peças: ${dinheiro(kit.preco)}`
        ).join(" | ");
    } else {
      detalhes.textContent =
        `${produto.categoria} — ${dinheiro(produto.preco)} por unidade`;
    }

    const status = document.createElement("p");
    status.textContent = produto.ativo ? "Ativo" : "Inativo";

    const excluir = document.createElement("button");
    excluir.type = "button";
    excluir.textContent = "Excluir produto";

    excluir.addEventListener("click", async function() {
      if (!confirm(`Deseja excluir "${produto.nome}"?`)) return;

      const { error: erroExcluir } = await supabaseClient
        .from("produtos")
        .delete()
        .eq("id", produto.id);

      if (erroExcluir) {
        alert("Não foi possível excluir o produto.");
        console.error(erroExcluir);
        return;
      }

      alert("Produto excluído!");
      await listarProdutosAdmin();
    });

    item.append(titulo, detalhes, status, excluir);
    listaProdutos.appendChild(item);
  });
}

// Adicionar primeira opção de kit
adicionarCampoKit();

// Verificar sessão ao abrir
verificarAdministradora();
