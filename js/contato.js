/* Agência HGM: formulário de contato, enviado pelo Web3Forms (chave em js/config.js). */
(function () {
  'use strict';

  const form = document.querySelector('[data-formulario]');
  if (!form) return;
  const retorno = form.querySelector('[data-retorno]');
  const botao = form.querySelector('button[type="submit"]');
  const rotuloBotao = botao.querySelector('span');
  const CONFIG = window.CONFIG || {};

  const ICONE = {
    ok: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>',
    aviso: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 6v5M10 13.5v.5"/></svg>',
  };

  const regras = {
    primeiro_nome: (v) => (v.length >= 2 ? '' : 'Escreva o seu primeiro nome.'),
    ultimo_nome: (v) => (v.length >= 2 ? '' : 'Escreva o seu último nome.'),
    email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Escreva um e-mail válido, como nome@empresa.com.br.'),
    celular: (v) => {
      const d = v.replace(/\D/g, '');
      return d.length >= 10 && d.length <= 13 ? '' : 'Escreva o celular com DDD, como (11) 91234-5678.';
    },
    empresa: (v) => (v.length >= 2 ? '' : 'Escreva o nome da empresa.'),
    mensagem: (v) => (v.length >= 3 ? '' : 'Escreva a sua mensagem.'),
  };
  const valor = (n) => form.elements[n].value.trim();

  function conferir(n) {
    const msg = regras[n](valor(n));
    const campo = form.elements[n];
    campo.setAttribute('aria-invalid', msg ? 'true' : 'false');
    document.getElementById(campo.getAttribute('aria-describedby')).textContent = msg;
    return !msg;
  }

  // Depois da primeira tentativa, cada campo se confere ao sair dele e enquanto se corrige.
  let tentou = false;
  Object.keys(regras).forEach((n) => {
    form.elements[n].addEventListener('blur', () => { if (tentou || valor(n)) conferir(n); });
    form.elements[n].addEventListener('input', () => { if (form.elements[n].getAttribute('aria-invalid') === 'true') conferir(n); });
  });

  function mostrar(estado, texto) {
    retorno.dataset.estado = estado;
    retorno.innerHTML = (estado === 'ok' ? ICONE.ok : ICONE.aviso) + '<p></p>';
    retorno.querySelector('p').textContent = texto;
  }

  function ocupado(sim) {
    botao.setAttribute('aria-busy', String(sim));
    botao.disabled = sim;
    rotuloBotao.textContent = sim ? 'Enviando' : 'Enviar';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    tentou = true;
    delete retorno.dataset.estado;
    const invalidos = Object.keys(regras).filter((n) => !conferir(n));
    if (invalidos.length) {
      form.elements[invalidos[0]].focus();
      return;
    }
    if (form.elements.botcheck.checked) return;
    if (!CONFIG.WEB3FORMS) {
      mostrar('desligado', 'O envio pelo site ainda não está ligado, e a sua mensagem não foi enviada. Os campos continuam preenchidos.');
      return;
    }
    ocupado(true);
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 15000);
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controle.signal,
      body: JSON.stringify({
        access_key: CONFIG.WEB3FORMS,
        subject: CONFIG.ASSUNTO,
        from_name: CONFIG.REMETENTE,
        replyto: valor('email'),
        'Primeiro nome': valor('primeiro_nome'),
        'Último nome': valor('ultimo_nome'),
        Email: valor('email'),
        Celular: valor('celular'),
        'Nome da empresa': valor('empresa'),
        Mensagem: valor('mensagem'),
      }),
    })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (!d.success) throw new Error(d.message || 'falha');
        form.reset();
        tentou = false;
        mostrar('ok', 'Mensagem enviada. Obrigado pelo contato.');
      })
      .catch(() => {
        mostrar('erro', 'Não foi possível enviar agora. Confira a conexão e tente de novo; os campos continuam preenchidos.');
      })
      .finally(() => {
        clearTimeout(limite);
        ocupado(false);
        retorno.scrollIntoView({ block: 'nearest', behavior: window.HGM.comMovimento() ? 'smooth' : 'auto' });
      });
  });
})();
