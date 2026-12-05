/**
 * Validacao e padronizacao de formato dos dados do cliente antes de gravar no banco.
 * Garante que CPF, e-mail, telefone, CEP, UF e cartoes sejam armazenados sempre no mesmo formato:
 *   CPF      -> 000.000.000-00 (com digitos verificadores validos)
 *   Telefone -> DDD com 2 digitos e numero 0000-0000 / 00000-0000 (celular com 9 digitos)
 *   CEP      -> 00000-000
 *   Cartao   -> somente digitos (13 a 19), CVV com 3 ou 4 digitos
 */

export const UFS_VALIDAS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

export const somenteDigitos = (v) => String(v ?? '').replace(/\D/g, '');

export function cpfValido(cpf) {
  const d = somenteDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
    const dv = ((soma * 10) % 11) % 10;
    if (dv !== Number(d[t])) return false;
  }
  return true;
}

export function formatarCpf(cpf) {
  return somenteDigitos(cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

export function emailValido(email) {
  const e = String(email ?? '').trim();
  return e.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function validarTelefone(tel) {
  const erros = [];
  const tipo = String(tel?.tipo ?? '').toUpperCase();
  const ddd = somenteDigitos(tel?.ddd);
  const numero = somenteDigitos(tel?.numero);
  if (!['CELULAR', 'RESIDENCIAL', 'COMERCIAL'].includes(tipo)) {
    erros.push('Tipo de telefone inválido. Permitidos: CELULAR, RESIDENCIAL, COMERCIAL (RN0026).');
  }
  if (!/^[1-9]\d$/.test(ddd)) erros.push('DDD inválido: informe 2 dígitos (ex: 11) (RN0026).');
  if (tipo === 'CELULAR') {
    if (!/^9\d{8}$/.test(numero)) erros.push('Celular inválido: informe 9 dígitos iniciando com 9 (ex: 99999-0000) (RN0026).');
  } else if (!/^\d{8,9}$/.test(numero)) {
    erros.push('Telefone inválido: informe 8 ou 9 dígitos (ex: 3333-0000) (RN0026).');
  }
  return erros;
}

export function formatarTelefone(tel) {
  const numero = somenteDigitos(tel?.numero);
  return {
    tipo: String(tel?.tipo ?? 'CELULAR').toUpperCase(),
    ddd: somenteDigitos(tel?.ddd),
    numero: numero.length === 9
      ? numero.replace(/^(\d{5})(\d{4})$/, '$1-$2')
      : numero.replace(/^(\d{4})(\d{4})$/, '$1-$2')
  };
}

export function cepValido(cep) {
  const d = somenteDigitos(cep);
  return d.length === 8 && d !== '00000000';
}

export function formatarCep(cep) {
  const d = somenteDigitos(cep);
  return d.length === 8 ? d.replace(/^(\d{5})(\d{3})$/, '$1-$2') : String(cep ?? '').trim();
}

/** Valida formato de CEP e UF de cada endereco (campos obrigatorios ja checados no RN0023). */
export function validarFormatoEnderecos(enderecos) {
  const erros = [];
  (enderecos || []).forEach((end, idx) => {
    if (String(end.cep ?? '').trim() && !cepValido(end.cep)) {
      erros.push(`Endereço #${idx + 1}: CEP inválido, informe 8 dígitos no formato 00000-000 (RN0023).`);
    }
    const uf = String(end.estado ?? '').trim().toUpperCase();
    if (uf && !UFS_VALIDAS.includes(uf)) {
      erros.push(`Endereço #${idx + 1}: UF inválida (RN0023).`);
    }
  });
  return erros;
}

/** Numero do cartao armazenado em grupos de 4 digitos (mesmo padrao da carga de dados). */
export function formatarNumeroCartao(numero) {
  const d = somenteDigitos(numero);
  return d ? d.replace(/(\d{4})(?=\d)/g, '$1 ') : String(numero ?? '').trim();
}

/** Valida formato de numero e CVV de cada cartao (campos obrigatorios ja checados no RN0024). */
export function validarFormatoCartoes(cartoes) {
  const erros = [];
  (cartoes || []).forEach((card, idx) => {
    const num = somenteDigitos(card.numero);
    const cvv = somenteDigitos(card.cvv);
    if (String(card.numero ?? '').trim() && !/^\d{13,19}$/.test(num)) {
      erros.push(`Cartão #${idx + 1}: número inválido, informe de 13 a 19 dígitos (RN0024).`);
    }
    if (String(card.cvv ?? '').trim() && !/^\d{3,4}$/.test(cvv)) {
      erros.push(`Cartão #${idx + 1}: CVV inválido, informe 3 ou 4 dígitos (RN0024).`);
    }
  });
  return erros;
}
