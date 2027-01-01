
// ENCANTANDO FESTA
// Carrinho, kits, pedidos e confirmação com WhatsApp

const WHATSAPP_NUMERO = "5579996260201";

let carrinho = [];
let modalCarrinho = null;
let linkWhatsAppPedido = "";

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

// DESCRIÇÃO DE KITS NOVOS E ANTIGOS
function descricaoOpcaoCarrinho(opcao) {
  if (opcao?.descricao) return String(opcao.descricao);

  if (opcao?.quantidade !== undefined && opcao?.quantidade !== null) {
    return `${opcao.quantidade} peças`;
  }

  return "Opção de kit";
}

// ADICIONAR PRODUTO OU KIT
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

  const descricaoKit = ehKit
    ? descricaoOpcaoCarrinho(opcaoKit)
    : "";

  const chave = ehKit
    ? `${produto.id}-kit-${descricaoKit}-${preco}`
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
        descricao: descricaoKit,
        quantidade: opcaoKit.quantidade ?? null,
        preco
      } : null
    });
  }

  atualizarCarrinho();
  abrirCarrinho();
}

// ABRIR JANELA DO CARRINHO
function abrirCarrinho() {
  const secao = document.getElementById("carrinho");
  if (!secao) return;

  if (!modalCarrinho) {
    modalCarrinho = document.createElement("div");
    modalCarrinho.id = "modal-carrinho";

    modalCarrinho.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(50, 20, 45, 0.65);
      z-index: 99999;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 12px;
    `;

    const caixa = document.createElement("div");

    caixa.style.cssText = `
      background: #fff8fc;
      border-radius: 18px;
      padding: 20px;
      width: 100%;
      max-width: 650px;
      max-height: 90vh;
      overflow-y: auto;
      position: relative;
      box-shadow: 0 5px 25px rgba(0,0,0,0.2);
    `;

    const fechar = document.createElement("button");
    fechar.type = "button";
    fechar.textContent = "✖ Fechar";

    fechar.style.cssText = `
      display: block;
      margin-left: auto;
      margin-bottom: 15px;
      padding: 10px 15px;
      border: none;
      border-radius: 10px;
      background: #e9b9d8;
      cursor: pointer;
    `;

    fechar.onclick = fecharCarrinho;

    caixa.appendChild(fechar);
    caixa.appendChild(secao);
    modalCarrinho.appendChild(caixa);
    document.body.appendChild(modalCarrinho);

    modalCarrinho.addEventListener("click", evento => {
      if (evento.target === modalCarrinho) fecharCarrinho();
    });
  }

  secao.hidden = false;
  modalCarrinho.style.display = "flex";
  document.body.style.overflow = "hidden";

  atualizarCarrinho();
}

// FECHAR JANELA
function fecharCarrinho() {
  if (!modalCarrinho) return;

  modalCarrinho.style.display = "none";
  document.body.style.overflow = "";

  const secao = document.getElementById("carrinho");
  if (secao) secao.hidden = true;
}

// CONTINUAR COMPRANDO
function continuarComprando() {
  fecharCarrinho();

  const vitrine = document.querySelector(
    "#produtos, #vitrine, .vitrine"
  );

  if (vitrine) {
    vitrine.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  } else {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // Os produtos permanecem guardados no carrinho.
}

// REMOVER PRODUTO
function removerCarrinho(chave) {
  carrinho = carrinho.filter(item => item.chave !== chave);
  atualizarCarrinho();
}

// ALTERAR QUANTIDADE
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

// MOSTRAR DADOS PARA FINALIZAR
function mostrarFinalizacao() {
  if (carrinho.length === 0) {
    alert("Adicione pelo menos um produto ao carrinho.");
    return;
  }

  const dados = document.getElementById("dados-pedido");
  const botao = document.getElementById("botao-continuar");

  if (dados) dados.hidden = false;
  if (botao) botao.hidden = true;

  dados?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// ATUALIZAR CARRINHO
function atualizarCarrinho() {
  const lista = document.getElementById("itens-carrinho");
  const total = document.getElementById("total-carrinho");
  const quantidade = document.getElementById("quantidade-carrinho");
  const dados = document.getElementById("dados-pedido");
  const botaoContinuar = document.getElementById("botao-continuar");

  const totalItens = carrinho.reduce(
    (soma, item) => soma + item.quantidade, 0
  );

  const valorTotal = carrinho.reduce(
    (soma, item) => soma + Number(item.preco || 0) * item.quantidade,
    0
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

    if (dados) dados.hidden = true;
    if (botaoContinuar) botaoContinuar.hidden = false;
    return;
  }

  if (dados && !dados.hidden) {
    // Mantém os dados da cliente visíveis.
  } else {
    if (dados) dados.hidden = true;
    if (botaoContinuar) botaoContinuar.hidden = false;
  }

  lista.innerHTML = carrinho.map(item => {
    const subtotal = Number(item.preco || 0) * item.quantidade;

    return `
      <div class="item-carrinho">
        <strong>${escaparHTML(item.nome)}</strong>

        ${item.opcao_kit ? `
          <p>🎁 ${escaparHTML(descricaoOpcaoCarrinho(item.opcao_kit))}</p>
        ` : ""}

        <p>Preço: ${formatarDinheiro(item.preco)}</p>
        <p>Quantidade: ${item.quantidade}</p>

        <p>Subtotal:
          <strong>${formatarDinheiro(subtotal)}</strong>
        </p>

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
          🗑️ Remover
        </button>
      </div>
    `;
  }).join("");
}

// MOSTRAR CONFIRMAÇÃO DO PEDIDO
function mostrarPedidoFinalizado() {
  const anterior = document.getElementById("confirmacao-pedido");
  if (anterior) anterior.remove();

  const confirmacao = document.createElement("div");
  confirmacao.id = "confirmacao-pedido";

  confirmacao.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 100001;
    background: rgba(50, 20, 45, 0.72);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
  `;

  confirmacao.innerHTML = `
    <div style="
      background: #fff8fc;
      padding: 28px 22px;
      border-radius: 20px;
      max-width: 430px;
      width: 100%;
      text-align: center;
      box-shadow: 0 5px 25px rgba(0,0,0,0.2);
    ">
      <div style="font-size: 48px;">🎀💖</div>

      <h2 style="color: #a33d79;">
        Pedido finalizado com sucesso!
      </h2>

      <p style="color: #60465a; line-height: 1.6;">
        Seu pedido foi registrado na Encantando Festa.
        Agora envie os detalhes pelo WhatsApp para nossa loja
        confirmar seu atendimento.
      </p>

      <a
        href="${linkWhatsAppPedido}"
        target="_blank"
        rel="noopener noreferrer"
        style="
          display: block;
          margin-top: 22px;
          padding: 15px;
          background: #25D366;
          color: white;
          text-decoration: none;
          font-weight: bold;
          border-radius: 12px;
          font-size: 16px;
        "
      >
        📲 Enviar pedido pelo WhatsApp
      </a>

      <button
        type="button"
        id="fechar-confirmacao-pedido"
        style="
          margin-top: 12px;
          padding: 12px 20px;
          background: #e9b9d8;
          color: #542b49;
          border: none;
          border-radius: 10px;
          cursor: pointer;
        "
      >
        Fechar
      </button>
    </div>
  `;

  document.body.appendChild(confirmacao);
  document.body.style.overflow = "hidden";

  document.getElementById("fechar-confirmacao-pedido")
    .addEventListener("click", () => {
      confirmacao.remove();
      document.body.style.overflow = "";
    });
}

// FINALIZAR E REGISTRAR PEDIDO
async function finalizarPedido() {
  if (carrinho.length === 0) {
    alert("Seu carrinho está vazio.");
    return;
  }

  const nome = document.getElementById("nome-cliente")?.value.trim() || "";
  const whatsapp = document.getElementById("whatsapp-cliente")?.value.trim() || "";
  const nomeCrianca = document.getElementById("nome-crianca")?.value.trim() || "";
  const idade = document.getElementById("idade-crianca")?.value || "";
  const tema = document.getElementById("tema-festa")?.value.trim() || "";
  const pagamento = document.getElementById("forma-pagamento")?.value || "";
  const observacoes = document.getElementById("observacoes")?.value.trim() || "";

  if (!nome || !whatsapp) {
    alert("Informe seu nome e WhatsApp para finalizar o pedido.");
    return;
  }

  const whatsappLimpo = whatsapp.replace(/\D/g, "");

  if (whatsappLimpo.length < 10 || whatsappLimpo.length > 13) {
    alert("Informe um WhatsApp válido com DDD.");
    document.getElementById("whatsapp-cliente")?.focus();
    return;
  }

  const botao = document.querySelector(".botao-whatsapp");

  if (botao) {
    botao.disabled = true;
    botao.textContent = "Registrando pedido...";
  }

  const total = carrinho.reduce(
    (soma, item) => soma + Number(item.preco || 0) * item.quantidade,
    0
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
    pagamento ? `Forma de pagamento: ${pagamento}` : "",
    observacoes ? `Observações: ${observacoes}` : ""
  ].filter(Boolean).join("\n");

  const pedido = {
    cliente_nome: nome,
    cliente_whatsapp: whatsappLimpo,
    produtos: produtosPedido,
    tema_festa: tema,
    nome_crianca: nomeCrianca,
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

      if (item.opcao_kit) {
        mensagem += `\n  ${descricaoOpcaoCarrinho(item.opcao_kit)}`;
      }

      mensagem += `\n  Quantidade: ${item.quantidade}`;
      mensagem += `\n  Preço: ${formatarDinheiro(item.preco)}`;
      mensagem += `\n  Subtotal: ${formatarDinheiro(item.subtotal)}\n`;
    });

    mensagem += `\n*Total:* ${formatarDinheiro(total)}`;
    mensagem += `\n*Nome:* ${nome}`;
    mensagem += `\n*WhatsApp:* ${whatsapp}`;

    if (nomeCrianca) mensagem += `\n*Aniversariante:* ${nomeCrianca}`;
    if (idade) mensagem += `\n*Idade:* ${idade} anos`;
    if (tema) mensagem += `\n*Tema:* ${tema}`;
    if (pagamento) mensagem += `\n*Pagamento:* ${pagamento}`;
    if (observacoes) mensagem += `\n*Observações:* ${observacoes}`;

    mensagem += "\n\nAguardo o retorno. Obrigada! 🎀";

    linkWhatsAppPedido =
      `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;

    carrinho = [];
    atualizarCarrinho();
    fecharCarrinho();
    mostrarPedidoFinalizado();

  } catch (erro) {
    console.error("Erro ao registrar pedido:", erro);
    alert("Não foi possível registrar o pedido. Tente novamente.");

  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = "💖 Finalizar pedido";
    }
  }
}

// CLIQUE NO CARRINHO DO MENU
document.addEventListener("DOMContentLoaded", () => {
  const linkCarrinho =
    document.querySelector('.menu a[href="#carrinho"]');

  if (linkCarrinho) {
    linkCarrinho.innerHTML =
      '🛒 Carrinho (<span id="quantidade-carrinho">0</span>)';

    linkCarrinho.addEventListener("click", evento => {
      evento.preventDefault();
      abrirCarrinho();
    });
  }

  // BOTÃO CONTINUAR COMPRANDO
  const botaoContinuar = document.getElementById("botao-continuar");

  if (botaoContinuar) {
    botaoContinuar.textContent = "Continuar comprando";

    botaoContinuar.onclick = evento => {
      evento.preventDefault();
      continuarComprando();
    };
  }

  atualizarCarrinho();
});

atualizarCarrinho();
