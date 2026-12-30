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

  // Importa descrições antigas para a biblioteca.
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

// Escolher descrição salva e preencher o campo.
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

  const campoPreco = document.getElementById("preco-produto");
  campoPreco.required = unidade;
  campoPreco.disabled = !unidade;

  document.querySelectorAll(".quantidade-kit, .preco-kit")
    .forEach(campo => {
      campo.required = !unidade;
      campo.disabled = unidade;
    });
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
