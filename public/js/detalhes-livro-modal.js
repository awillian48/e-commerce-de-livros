const detalhesLivros = {
  '9788535910841': {
    titulo: 'Dom Casmurro (Edição Luxo)',
    autor: 'Machado de Assis',
    isbn: '9788535910841',
    preco: 'R$ 45,90',
    categoria: 'Literatura Brasileira',
    paginas: 256,
    editora: 'Companhia das Letras',
    capa: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&q=80&w=400',
    sinopse: 'Bento Santiago narra a sua história e a sua obsessiva dúvida sobre a fidelidade de Capitu. Um clássico imortal do realismo brasileiro.'
  },
  '9780132350884': {
    titulo: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    autor: 'Robert C. Martin',
    isbn: '9780132350884',
    preco: 'R$ 89,90',
    categoria: 'Engenharia de Software',
    paginas: 464,
    editora: 'Prentice Hall',
    capa: 'https://images.unsplash.com/photo-1532012164546-f432f2e3777a?auto=format&fit=crop&q=80&w=400',
    sinopse: 'Princípios, padrões e práticas para escrever código limpo, legível, testável e de fácil manutenção.'
  }
};

let livroAtualModalDetalhes = null;

document.addEventListener('DOMContentLoaded', () => {
  const containerAcervo = document.querySelector('.book-grid') || document.body;

  containerAcervo.addEventListener('click', (e) => {
    const card = e.target.closest('.book-card');
    if (!card) return;

    if (e.target.closest('.btn-buy-direct, .card-acoes-compra, .btn-add-carrinho, input')) return;

    e.preventDefault();
    const isbn = card.dataset.isbn;
    abrirModalDetalhes(isbn, card);
  });

  const btnAddModal = document.getElementById('btn-detalhe-add-carrinho');
  if (btnAddModal) {
    btnAddModal.addEventListener('click', () => {
      if (!livroAtualModalDetalhes || !window.Carrinho) {
        window.location.href = '/carrinho.html';
        return;
      }
      const res = window.Carrinho.adicionar(livroAtualModalDetalhes, 1);
      if (res.sucesso) {
        const orig = btnAddModal.textContent;
        btnAddModal.textContent = 'Adicionado ao Carrinho';
        btnAddModal.style.background = '#15803d';
        setTimeout(() => {
          btnAddModal.textContent = orig;
          btnAddModal.style.background = 'var(--palette-teal-dark)';
        }, 1600);
      } else {
        btnAddModal.textContent = res.mensagem || 'Indisponível';
        btnAddModal.style.background = '#b91c1c';
        setTimeout(() => {
          btnAddModal.textContent = 'Adicionar ao Carrinho';
          btnAddModal.style.background = 'var(--palette-teal-dark)';
        }, 2000);
      }
    });
  }
});

function abrirModalDetalhes(isbn, cardElemento) {
  const modal = document.getElementById('modal-detalhes-livro');
  if (!modal || !cardElemento) return;

  const tituloDom = cardElemento.querySelector('.book-title')?.textContent?.trim();
  const autorDom = cardElemento.querySelector('.book-author')?.textContent?.trim();
  const precoDom = cardElemento.querySelector('.book-price')?.textContent?.trim();
  const capaDom = cardElemento.querySelector('img')?.src;
  const baseCatalog = (isbn && detalhesLivros[isbn]) ? detalhesLivros[isbn] : null;

  const precoNum = parseFloat(cardElemento.dataset.preco) ||
    parseFloat((precoDom || '45,90').replace(/[^\d,]/g, '').replace(',', '.')) || 45.9;
  const estoqueNum = cardElemento.dataset.estoque !== undefined
    ? parseInt(cardElemento.dataset.estoque, 10)
    : 10;

  const dados = {
    id: cardElemento.dataset.livroId || cardElemento.dataset.codigo || isbn,
    livroId: cardElemento.dataset.livroId || cardElemento.dataset.codigo || isbn,
    codigo: cardElemento.dataset.codigo || cardElemento.dataset.livroId || '',
    titulo: cardElemento.dataset.title || tituloDom || baseCatalog?.titulo || 'Obra do Acervo',
    autor: cardElemento.dataset.author || autorDom || baseCatalog?.autor || 'Autor do Acervo',
    isbn: isbn || baseCatalog?.isbn || '978-85-0000-000-0',
    preco: precoDom || `R$ ${precoNum.toFixed(2).replace('.', ',')}`,
    precoNum,
    estoque: estoqueNum,
    categoria: cardElemento.dataset.categoria || baseCatalog?.categoria || 'Literatura',
    paginas: cardElemento.dataset.paginas || baseCatalog?.paginas || 260,
    editora: cardElemento.dataset.editora || baseCatalog?.editora || 'Livraria Alexandria',
    capa: capaDom || baseCatalog?.capa || '',
    sinopse: cardElemento.dataset.sinopse || baseCatalog?.sinopse ||
      `Edição física selecionada de ${autorDom || 'autor clássico'}, disponível no acervo oficial da Livraria Alexandria.`
  };

  livroAtualModalDetalhes = {
    id: dados.id,
    livroId: dados.livroId,
    codigo: dados.codigo,
    titulo: dados.titulo,
    autor: dados.autor,
    isbn: dados.isbn,
    preco: dados.precoNum,
    precoVenda: dados.precoNum,
    estoque: dados.estoque,
    capa: dados.capa
  };

  document.getElementById('detalhe-capa').src = dados.capa;
  document.getElementById('detalhe-titulo').textContent = dados.titulo;
  document.getElementById('detalhe-autor').textContent = `Por ${dados.autor}`;
  document.getElementById('detalhe-categoria').textContent = dados.categoria;
  document.getElementById('detalhe-isbn').textContent = dados.isbn;
  document.getElementById('detalhe-paginas').textContent = `${dados.paginas} págs.`;
  document.getElementById('detalhe-editora').textContent = dados.editora;
  document.getElementById('detalhe-preco').textContent = dados.preco;
  document.getElementById('detalhe-sinopse').textContent = dados.sinopse;

  const btnAdd = document.getElementById('btn-detalhe-add-carrinho');
  if (btnAdd) {
    if (dados.estoque <= 0) {
      btnAdd.disabled = true;
      btnAdd.textContent = 'Indisponível no Estoque';
      btnAdd.style.background = '#94a3b8';
    } else {
      btnAdd.disabled = false;
      btnAdd.textContent = 'Adicionar ao Carrinho';
      btnAdd.style.background = 'var(--palette-teal-dark)';
    }
  }

  modal.style.display = 'flex';
}

function fecharModalDetalhes() {
  const modal = document.getElementById('modal-detalhes-livro');
  if (modal) modal.style.display = 'none';
}

function abrirLivroNaVitrine(identificador) {
  const alvo = String(identificador || '').trim().toLowerCase();
  if (!alvo) return false;
  const cards = Array.from(document.querySelectorAll('.book-card'));
  const card = cards.find(c =>
    (c.dataset.codigo || '').toLowerCase() === alvo ||
    (c.dataset.livroId || '').toLowerCase() === alvo ||
    (c.dataset.isbn || '').toLowerCase() === alvo ||
    (c.dataset.title || '').toLowerCase().includes(alvo)
  );
  if (!card) return false;

  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.style.outline = '3px solid #1b2a47';
  setTimeout(() => { card.style.outline = ''; }, 2400);
  abrirModalDetalhes(card.dataset.isbn, card);
  return true;
}

window.abrirModalDetalhes = abrirModalDetalhes;
window.fecharModalDetalhes = fecharModalDetalhes;
window.abrirLivroNaVitrine = abrirLivroNaVitrine;
