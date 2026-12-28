
// ENCANTANDO FESTA
// Carrinho e finalização de pedidos

// TROQUE PELO SEU WHATSAPP COM DDD E CÓDIGO DO BRASIL.
// Exemplo de formato: 5582999999999
const WHATSAPP_NUMERO = "SEU_NUMERO_COM_DDD";

let carrinho = [];

function adicionarCarrinho(id) {
  const produto = produtos.find(p => p.id === id);

  if (!produto) return;

  const existente = carrinho.find(item => item.id === id);

  if (existente) {
    existente.quantidade++;
  } else {
    carrinho.push({
      ...produto,
      quantidade: 1
    });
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

  if (quantidade) {
    quantidade.textContent = totalItens;
  }

  if (total) {
    const temPrecoSobConsulta = carrinho.some(item => item.preco <= 0);

    total.textContent = temPrecoSobConsulta
      ? valorTotal.toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL"
        }) + " + itens sob consulta"
      : valorTotal.toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL"
        });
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
      <strong>${item.nome}</strong>

      <p>
        ${item.preco > 0
          ? (item.preco * item.quantidade).toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL"
            })
          : "Preço sob consulta"}
      </p>

      <p>Quantidade: ${item.quantidade}</p>

      <button onclick="alterarQuantidade(${item.id}, ${item.quantidade + 1})">+</button>
      <button onclick="alterarQuantidade(${item.id}, ${item.quantidade - 1})">-</button>
      <button onclick="removerCarrinho(${item.id})">Remover</button>
    </div>
  `).join("");
}

function finalizarPedido() {
  if (carrinho.length === 0) {
    alert("Seu carrinho está vazio. Adicione produtos antes de enviar o pedido.");
    return;
  }

  if (WHATSAPP_NUMERO === "SEU_NUMERO_COM_DDD") {
    alert("Antes de finalizar, coloque seu número de WhatsApp no arquivo carrinho.js.");
    return;
  }

  const nome = document.getElementById("nome-cliente").value.trim();
  const dataFesta = document.getElementById("data-festa").value;
  const observacoes = document.getElementById("observacoes").value.trim();

  if (!nome) {
    alert("Por favor, informe seu nome.");
    document.getElementById("nome-cliente").focus();
    return;
  }

  let mensagem = `Olá! Meu nome é ${nome} e gostaria de fazer um pedido na Encantando Festa.\n\n`;
  mensagem += "*MEUS PRODUTOS:*\n";

  carrinho.forEach(item => {
    mensagem += `\n- ${item.nome}`;
    mensagem += `\n  Quantidade: ${item.quantidade}`;
    mensagem += `\n  Preço: ${item.preco > 0
      ? (item.preco * item.quantidade).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL"
        })
      : "A combinar"}\n`;
  });

  const total = carrinho.reduce(
    (soma, item) => soma + item.preco * item.quantidade, 0
  );

  mensagem += `\n*Total dos produtos com preço cadastrado:* ${total.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  })}`;

  if (dataFesta) {
    mensagem += `\n\n*Data da festa:* ${dataFesta}`;
  }

  if (observacoes) {
    mensagem += `\n\n*Observações:* ${observacoes}`;
  }

  mensagem += "\n\nAguardo o retorno. Obrigado(a)!";

  const numero = WHATSAPP_NUMERO.replace(/\D/g, "");
  const link = `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;

  window.open(link, "_blank");
}

atualizarCarrinho();
