/** Os mesmos códigos são lançados pela função SQL create_order. */
export const ERROR_MESSAGES = {
  invalid_shop: 'Loja não encontrada.',
  invalid_order_id: 'Pedido sem identificador.',
  invalid_name: 'Informe seu nome (de 2 a 80 caracteres).',
  invalid_phone: 'Informe um telefone com pelo menos 8 dígitos, em até 20 caracteres.',
  invalid_mode: 'Escolha retirada ou entrega.',
  invalid_payment: 'Escolha a forma de pagamento.',
  shop_closed: 'A loja está fechada agora.',
  invalid_zone: 'Escolha um bairro atendido.',
  invalid_address: 'Informe o endereço de entrega (de 5 a 160 caracteres).',
  invalid_items: 'O carrinho precisa ter de 1 a 30 itens.',
  invalid_quantity: 'A quantidade deve ficar entre 1 e 50.',
  invalid_note: 'A observação pode ter até 200 caracteres.',
  product_unavailable: 'Há um produto indisponível no carrinho.',
  invalid_option: 'Há uma opção que não pertence ao produto.',
  option_count: 'Revise as escolhas obrigatórias do produto.',
  invalid_transition: 'Essa mudança de status não é permitida.',
  invalid_product: 'Revise nome, categoria e preço (maior que zero) do produto.',
  duplicate_product: 'Já existe um produto com esse nome nesta loja.',
  forbidden: 'Seu perfil não tem permissão para isso.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export class DomainError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = 'DomainError';
    this.code = code;
  }
}
