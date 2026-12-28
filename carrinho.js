
// ENCANTANDO FESTA
// Carrinho com kits, variações de preço, pedidos e WhatsApp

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

// Adiciona produto ou kit ao carrinho
function adicionarCarrinho(id, quantidade = 1, opcaoKit = null) {
  const produto = produtos.find(p => String(p.id) === String(id));

  if (!produto) {
    alert("Produto não encontrado.");
    return;
  }

  const ehKit = produto.tipo_preco === "kit";

  if (ehKit && !opcaoKit) {
    alert("Escolha uma opção de kit antes de adicionar.");
    return;
  }

  const preco = ehKit
    ? Number(opcaoKit.preco)
    : Number(produto.preco || 0);

  const quantidadePecas = ehKit
    ? Number(opcaoKit.quantidade)
    : null;

  const chave = ehKit
    ? `${produto.id}-kit-${quantidadePecas}`
    : `${produto.id}-unidade`;

  const existente = carrinho.find(item => item.chave === chave);

  if (existente) {
    existente.quantidade += Number(quantidade);
  } else {
    carrinho.push({
      ...produto,
      chave,
      preco,
      quantidade: Number(quantidade),
      opcao_kit: ehKit ? {
        quantidade: quantidadePecas,
        preco
      } : null
    });
  }

  atualizarCarrinho();

  document.getElementById("carrinho")?.scrollIntoView({
    behavior: "smooth"
  });
}

function removerCarrinho(chave) {
  carrinho = carrinho.filter(item => item.chave !== chave);
  atualizarCarrinho();
}

function alterarQuantidade(chave, quantidade) {
  const item = carrinho.find(p => p.chave === chave);
  if (!item) return;

  if (quantidade <= 0) {
    removerCarrinho(chave);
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

  lista.innerHTML = carrinho.map(item => {
    const subtotal = Number(item.preco || 0) * item.quantidade;

    return `
      <div class="item-carrinho">
        <strong>${escaparHTML(item.nome)}</strong>

        ${item.opcao_kit ? `
          <p>Kit com ${item.opcao_kit.quantidade} peças</p>
        ` : ""}

        <p>Preço por ${item.opcao_kit ? "kit" : "unidade"}:
          ${formatarDinheiro(item.preco)}
        </p>

        <p>Quantidade de ${item.opcao_kit ? "kits" : "unidades"}:
          ${item.quantidade}
        </p>

        <p>Subtotal: <strong>${formatarDinheiro(subtotal)}</strong></p>

        <button type="button"
          onclick="alterarQuantidade('${escaparHTML(item.chave)}', ${item.quantidade + 1})">
          +
        </button>

        <button type="button"
          onclick="alterarQuantidade('${escaparHTML(item.chave)}', ${item.quantidade - 1})">
          -
        </button>

        <button type="button"
          onclick="removerCarrinho('${escaparHTML(item.chave)}')">
          Remover
        </button>
      </div>
    `;
  }).join("");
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
    subtotal: Number(item.preco || 0) * item.quantidade,
    opcao_kit: item.opcao_kit
  }));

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

      if (item.opcao_kit) {
        mensagem += `\n  Opção: Kit com ${item.opcao_kit.quantidade} peças`;
      }

      mensagem += `\n  Quantidade: ${item.quantidade}`;
      mensagem += `\n  Preço: ${formatarDinheiro(item.preco)}`;
      mensagem += `\n  Subtotal: ${formatarDinheiro(item.subtotal)}\n`;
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
