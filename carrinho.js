
// ENCANTANDO FESTA
// Carrinho, registro de pedidos e WhatsApp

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
  const produto = produtos.find(p => p.id === id);
  if (!produto) return;

  const existente = carrinho.find(item => item.id === id);

  if (existente) {
    existente.quantidade++;
  } else {
    carrinho.push({ ...produto, quantidade: 1 });
  }

  atualizarCarrinho();
}

function removerCarrinho(id) {
  carrinho = carrinho.filter(item => item.id !== id);
  atualizarCarrinho();
}

function alterarQuantidade(id, quantidade) {
  const item = carrinho.find(p => p.id === id);
  if (!item) return;

  if (quantidade <= 0) {
    removerCarrinho(id);
    return;
  }

  item.quantidade = Number(quantidade);
  atualizarCarrinho();
}

function atualizarCarrinho() {
  const lista = document.getElementById("itens-carrinho");
  const total = document.getElementById("total-carrinho");
  const quantidade = document.getElementById("quantidade-carrinho");

  const totalItens = carrinho.reduce(
    (soma, item) => soma + item.quantidade, 0
  );

  const valorTotal = carrinho.reduce(
    (soma, item) => soma + item.preco * item.quantidade, 0
  );

  if (quantidade) quantidade.textContent = totalItens;

  if (total) {
    const consulta = carrinho.some(item => item.preco <= 0);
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
    return;
  }

  lista.innerHTML = carrinho.map(item => `
    <div class="item-carrinho">
      <strong>${escaparHTML(item.nome)}</strong>
      <p>${item.preco > 0
        ? formatarDinheiro(item.preco * item.quantidade)
        : "Preço sob consulta"}</p>
      <p>Quantidade: ${item.quantidade}</p>
      <button onclick="alterarQuantidade(${Number(item.id)}, ${item.quantidade + 1})">+</button>
      <button onclick="alterarQuantidade(${Number(item.id)}, ${item.quantidade - 1})">-</button>
      <button onclick="removerCarrinho(${Number(item.id)})">Remover</button>
    </div>
  `).join("");
}

async function finalizarPedido() {
  if (carrinho.length === 0) {
    alert("Seu carrinho está vazio. Escolha seus produtos!");
    return;
  }

  const nome = document.getElementById("nome-cliente").value.trim();
  const whatsapp = document.getElementById("whatsapp-cliente").value.trim();
  const tema = document.getElementById("tema-festa").value.trim();
  const nomeCrianca = document.getElementById("nome-crianca").value.trim();
  const idade = document.getElementById("idade-crianca").value;
  const dataFesta = document.getElementById("data-festa").value;
  const observacoes = document.getElementById("observacoes").value.trim();

  if (!nome) {
    alert("Informe seu nome.");
    document.getElementById("nome-cliente").focus();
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

  // Abre a janela durante o clique para evitar bloqueio do navegador.
  const janelaWhatsApp = window.open("about:blank", "_blank");

  const total = carrinho.reduce(
    (soma, item) => soma + item.preco * item.quantidade, 0
  );

  const produtosPedido = carrinho.map(item => ({
    id: item.id,
    nome: item.nome,
    quantidade: item.quantidade,
    preco: item.preco,
    subtotal: item.preco * item.quantidade
  }));

  let detalhes = observacoes;

  if (dataFesta) detalhes += `\nData da festa: ${dataFesta}`;

  const pedido = {
    cliente_nome: nome,
    cliente_whatsapp: whatsappLimpo,
    produtos: produtosPedido,
    tema_festa: tema || null,
    nome_crianca: nomeCrianca || null,
    idade_crianca: idade ? Number(idade) : null,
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
      mensagem += `\n  Preço: ${item.preco > 0
        ? formatarDinheiro(item.subtotal)
        : "A combinar"}\n`;
    });

    mensagem += `\n*Total:* ${formatarDinheiro(total)}`;

    mensagem += `\n*WhatsApp da cliente:* ${whatsapp}`;
    if (tema) mensagem += `\n*Tema da festa:* ${tema}`;
    if (nomeCrianca) mensagem += `\n*Nome da criança:* ${nomeCrianca}`;
    if (idade) mensagem += `\n*Idade:* ${idade} anos`;
    if (dataFesta) mensagem += `\n*Data da festa:* ${dataFesta}`;
    if (observacoes) mensagem += `\n*Observações:* ${observacoes}`;

    mensagem += "\n\nAguardo o retorno. Obrigada!";

    const link = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;

    if (janelaWhatsApp && !janelaWhatsApp.closed) {
      janelaWhatsApp.location.href = link;
    } else {
      window.location.href = link;
    }

    alert("Pedido registrado com sucesso! Envie a mensagem pelo WhatsApp.");

  } catch (erro) {
    console.error("Erro ao registrar pedido:", erro);

    if (janelaWhatsApp && !janelaWhatsApp.closed) {
      janelaWhatsApp.close();
    }

    alert("Não foi possível registrar o pedido. Confira sua conexão e tente novamente.");

  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = "Enviar pedido pelo WhatsApp";
    }
  }
}

atualizarCarrinho();
