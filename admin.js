
// ENCANTANDO FESTA
// Login e gerenciamento de produtos

const areaLogin = document.getElementById("area-login");
const painelAdmin = document.getElementById("painel-admin");
const mensagemLogin = document.getElementById("mensagem-login");
const mensagemAdmin = document.getElementById("mensagem-admin");

// Verifica se o usuário é administradora
async function verificarAdministradora() {
  const { data: { user }, error } = await supabaseClient.auth.getUser();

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
    mensagemLogin.textContent = "Esta conta não tem acesso ao painel.";
    return false;
  }

  areaLogin.hidden = true;
  painelAdmin.hidden = false;

  await listarProdutosAdmin();

  return true;
}

// Entrar no painel
document.getElementById("form-login").addEventListener("submit", async function(event) {
  event.preventDefault();

  mensagemLogin.textContent = "Verificando acesso...";

  const email = document.getElementById("email-login").value.trim();
  const senha = document.getElementById("senha-login").value;

  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password: senha
  });

  if (error) {
    mensagemLogin.textContent = "E-mail ou senha incorretos. Confira e tente novamente.";
    return;
  }

  await verificarAdministradora();
});

// Sair do painel
document.getElementById("btn-sair").addEventListener("click", async function() {
  await supabaseClient.auth.signOut();

  painelAdmin.hidden = true;
  areaLogin.hidden = false;

  document.getElementById("form-login").reset();
  mensagemLogin.textContent = "Você saiu do painel.";
});

// Cadastrar produto
document.getElementById("form-produto").addEventListener("submit", async function(event) {
  event.preventDefault();

  mensagemAdmin.textContent = "Salvando produto...";

  const nome = document.getElementById("nome-produto").value.trim();
  const preco = Number(document.getElementById("preco-produto").value);
  const categoria = document.getElementById("categoria-produto").value.trim();
  const descricao = document.getElementById("descricao-produto").value.trim();
  const arquivo = document.getElementById("foto-produto").files[0];

  if (!arquivo || !arquivo.type.startsWith("image/")) {
    mensagemAdmin.textContent = "Escolha uma imagem válida.";
    return;
  }

  if (!Number.isFinite(preco) || preco < 0) {
    mensagemAdmin.textContent = "Informe um preço válido.";
    return;
  }

  try {
    // Envia a foto para o Supabase Storage
    const nomeArquivo = `${Date.now()}-${arquivo.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;

    const { error: erroFoto } = await supabaseClient
      .storage
      .from("fotos-produtos")
      .upload(nomeArquivo, arquivo);

    if (erroFoto) throw erroFoto;

    // Obtém o endereço público da foto
    const { data: fotoPublica } = supabaseClient
      .storage
      .from("fotos-produtos")
      .getPublicUrl(nomeArquivo);

    // Salva os dados do produto no banco
    const { error: erroProduto } = await supabaseClient
      .from("produtos")
      .insert({
        nome,
        preco,
        categoria,
        descricao,
        imagem: fotoPublica.publicUrl,
        ativo: true
      });

    if (erroProduto) throw erroProduto;

    mensagemAdmin.textContent = "Produto cadastrado com sucesso! 🎀";

    document.getElementById("form-produto").reset();

    await listarProdutosAdmin();

  } catch (erro) {
    console.error(erro);
    mensagemAdmin.textContent = "Não foi possível cadastrar. Verifique as permissões e tente novamente.";
  }
});

// Mostrar produtos cadastrados
async function listarProdutosAdmin() {
  const lista = document.getElementById("lista-admin");

  lista.textContent = "Carregando produtos...";

  const { data, error } = await supabaseClient
    .from("produtos")
    .select("*")
    .order("criado_em", { ascending: false });

  if (error) {
    lista.textContent = "Não foi possível carregar os produtos.";
    console.error(error);
    return;
  }

  lista.replaceChildren();

  if (!data || data.length === 0) {
    lista.textContent = "Ainda não há produtos cadastrados.";
    return;
  }

  data.forEach(produto => {
    const item = document.createElement("div");
    item.className = "produto";

    const titulo = document.createElement("h3");
    titulo.textContent = produto.nome;

    const detalhes = document.createElement("p");
    detalhes.textContent =
      `${produto.categoria} — ${Number(produto.preco).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
      })}`;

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
    lista.appendChild(item);
  });
}

// Verifica se já existe uma sessão ao abrir a página
verificarAdministradora();
