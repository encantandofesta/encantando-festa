
// ENCANTANDO FESTA
// Carrinho, finalização, registro de pedidos e WhatsApp

const WHATSAPP_NUMERO = "5579996260201";

let carrinho = [];

function escaparHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[caractere]);
}

function formatarDinheiro(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function adicionarCarrinho(id) {
  const produto = produtos.find(p => String(p.id) === String(id));

  if (!produto) {
    alert("Produto não encontrado.");
    return;
  }

  const existente = carrinho.find(item => String(item.id) === String(id));

  if (existente) {
    existente.quantidade++;
  } else {
    carrinho.push({ ...produto, quantidade: 1 });
  }

  atualizarCarrinho();

  document.getElementById("carrinho")?.scrollIntoView({
    behavior: "smooth"
  });
}

function removerCarrinho(id) {
  carrinho = carrinho.filter(item => String(item.id) !== String(id));
  atualizarCarrinho();
}

function alterarQuantidade(id, quantidade) {
  const item = carrinho.find(p => String(p.id) === String(id));
  if (!item) return;

  if (quantidade <= 0) {
    removerCarrinho(id);
    return;
  }

  item.quantidade = Number(quantidade);
  atualizarCarrinho();
}

function mostrarFinalizacao() {
  if (carrinho.length === 0) {
    alert("Adicione pelo menos um produto ao carrinho.");
    return;
  }

  const dados = document.getElementById("dados-pedido");
  const botao = document.getElementById("botao-continuar");

  if (dados) dados.hidden = false;
  if (botao) botao.hidden = true;

  dados?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function atualizarCarrinho() {
  const lista = document.getElementById("itens-carrinho");
  const total = document.getElementById("total-carrinho");
  const quantidade = document.getElementById("quantidade-carrinho");
  const secaoCarrinho = document.getElementById("carrinho");
  const dados = document.getElementById("dados-pedido");
  const botaoContinuar = document.getElementById("botao-continuar");

  const totalItens = carrinho.reduce(
    (soma, item) => soma + item.quantidade, 0
  );

  const valorTotal = carrinho.reduce(
    (soma, item) => soma + Number(item.preco || 0) * item.quantidade, 0
  );

  if (quantidade) quantidade.textContent = totalItens;

  if (total) {
    const consulta = carrinho.some(item => Number(item.preco) <= 0);
    total.textContent = formatarDinheiro(valorTotal) +
      (consulta ? " + itens sob consulta" : "");
  }

  if (!lista) return;

  if (carrinho.length === 0) {
    lista.innerHTML = `
      <p class="carrinho-vazio">
        Seu carrinho está vazio. Escolha seus produtos! 🎀
      </p>
    `;

    if (secaoCarrinho) secaoCarrinho.hidden = true;
    if (dados) dados.hidden = true;
    if (botaoContinuar) botaoContinuar.hidden = false;

    return;
  }

  if (secaoCarrinho) secaoCarrinho.hidden = false;
  if (dados) dados.hidden = true;
  if (botaoContinuar) botaoContinuar.hidden = false;

  lista.innerHTML = carrinho.map(item => `
    <div class="item-carrinho">
      <strong>${escaparHTML(item.nome)}</strong>

      <p>
        ${Number(item.preco) > 0
          ? formatarDinheiro(Number(item.preco) * item.quantidade)
          : "Preço sob consulta"}
      </p>

      <p>Quantidade: ${item.quantidade}</p>

      <button type="button"
        onclick="alterarQuantidade('${escaparHTML(item.id)}', ${item.quantidade + 1})">
        +
      </button>

      <button type="button"
        onclick="alterarQuantidade('${escaparHTML(item.id)}', ${item.quantidade - 1})">
        -
      </button>

      <button type="button"
        onclick="removerCarrinho('${escaparHTML(item.id)}')">
        Remover
      </button>
    </div>
  `).join("");
}

async function finalizarPedido() {
  if (carrinho.length === 0) {
    alert("Seu carrinho está vazio.");
    return;
  }

  const nome = document.getElementById("nome-cliente").value.trim();
  const whatsapp = document.getElementById("whatsapp-cliente").value.trim();
  const nomeCrianca = document.getElementById("nome-crianca").value.trim();
  const idade = document.getElementById("idade-crianca").value;
  const tema = document.getElementById("tema-festa").value.trim();
  const pagamento = document.getElementById("forma-pagamento").value;
  const observacoes = document.getElementById("observacoes").value.trim();

  if (!nome || !whatsapp || !nomeCrianca || !idade || !tema || !pagamento) {
    alert("Preencha todos os campos obrigatórios.");
    return;
  }

  const whatsappLimpo = whatsapp.replace(/\D/g, "");

  if (whatsappLimpo.length < 10 || whatsappLimpo.length > 13) {
    alert("Informe um WhatsApp válido com DDD.");
    document.getElementById("whatsapp-cliente").focus();
    return;
  }

  const botao = document.querySelector(".botao-whatsapp");

  if (botao) {
    botao.disabled = true;
    botao.textContent = "Registrando pedido...";
  }

  const janelaWhatsApp = window.open("about:blank", "_blank");

  const total = carrinho.reduce(
    (soma, item) => soma + Number(item.preco || 0) * item.quantidade, 0
  );

  const produtosPedido = carrinho.map(item => ({
    id: item.id,
    nome: item.nome,
    quantidade: item.quantidade,
    preco: Number(item.preco || 0),
    subtotal: Number(item.preco || 0) * item.quantidade
  }));

  // A forma de pagamento fica registrada nas observações
  // porque a tabela pedidos ainda não tem uma coluna própria.
  const detalhes = [
    `Forma de pagamento: ${pagamento}`,
    observacoes ? `Observações: ${observacoes}` : ""
  ].filter(Boolean).join("\n");

  const pedido = {
    cliente_nome: nome,
    cliente_whatsapp: whatsappLimpo,
    produtos: produtosPedido,
    tema_festa: tema,
    nome_crianca: nomeCrianca,
    idade_crianca: Number(idade),
    valor_total: total,
    observacoes: detalhes,
    status: "pedido_feito",
    tipo: "pedido"
  };

  try {
    const { error } = await supabaseClient
      .from("pedidos")
      .insert([pedido]);

    if (error) throw error;

    let mensagem =
      `Olá! Meu nome é ${nome} e gostaria de fazer um pedido na Encantando Festa.\n\n`;

    mensagem += "*MEUS PRODUTOS:*\n";

    produtosPedido.forEach(item => {
      mensagem += `\n- ${item.nome}`;
      mensagem += `\n  Quantidade: ${item.quantidade}`;
      mensagem += `\n  Valor: ${item.preco > 0
        ? formatarDinheiro(item.subtotal)
        : "A combinar"}\n`;
    });

    mensagem += `\n*Total:* ${formatarDinheiro(total)}`;
    mensagem += `\n*WhatsApp:* ${whatsapp}`;
    mensagem += `\n*Aniversariante:* ${nomeCrianca}`;
    mensagem += `\n*Idade:* ${idade} anos`;
    mensagem += `\n*Tema:* ${tema}`;
    mensagem += `\n*Pagamento:* ${pagamento}`;

    if (observacoes) {
      mensagem += `\n*Observações:* ${observacoes}`;
    }

    mensagem += "\n\nAguardo o retorno. Obrigada! 🎀";

    const link = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;

    if (janelaWhatsApp && !janelaWhatsApp.closed) {
      janelaWhatsApp.location.href = link;
    } else {
      window.location.href = link;
    }

    alert("Pedido registrado! Agora envie a mensagem pelo WhatsApp.");

  } catch (erro) {
    console.error("Erro ao registrar pedido:", erro);

    if (janelaWhatsApp && !janelaWhatsApp.closed) {
      janelaWhatsApp.close();
    }

    alert("Não foi possível registrar o pedido. Tente novamente.");
  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = "Enviar pedido pelo WhatsApp";
    }
  }
}

atualizarCarrinho();
