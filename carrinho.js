
// ENCANTANDO FESTA
// Sistema de carrinho de compras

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

  item.quantidade = Math.max(1, Number(quantidade));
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
    total.textContent = valorTotal.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
  }

  if (lista) {
    lista.innerHTML = carrinho.map(item => `
      <div class="item-carrinho">
        <strong>${item.nome}</strong>
        <p>Quantidade: ${item.quantidade}</p>
        <button onclick="alterarQuantidade(${item.id}, ${item.quantidade + 1})">+</button>
        <button onclick="alterarQuantidade(${item.id}, ${item.quantidade - 1})">-</button>
        <button onclick="removerCarrinho(${item.id})">Remover</button>
      </div>
    `).join("");
  }
}
