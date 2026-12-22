# Catálogo com pedidos online e painel de gestão

Cardápio próprio que abre no celular, com painel de pedidos e produtos, e regras de acesso no
PostgreSQL cobertas por testes.

**Este é um projeto demonstrativo.** As duas lojas ("Confeitaria Doce Exemplo" e "Lanches Modelo"),
os clientes, os telefones e os pedidos são fictícios. Não é um trabalho feito para um cliente.

**Demonstração:** https://lucasbissolotti.github.io/pedidos-online-painel/

![Fluxo: pedido na vitrine, confirmação, painel de pedidos e relatório](docs/fluxo.gif)

## O problema

Pedidos soltos em mensagens geram item errado, total errado e nenhuma noção do que mais vende. Aqui
o cliente escolhe num catálogo, o total é calculado a partir do cadastro e o pedido entra num quadro
que a equipe acompanha.

## Roteiro de 1 minuto

1. Na vitrine, abra **Bolo de chocolate**, escolha **2 kg** e um adicional, e adicione ao carrinho.
2. No **Carrinho**, informe um nome e um telefone inventados, escolha **Entrega**, um bairro e um
   endereço inventado (por exemplo, *Rua Exemplo, 42*), e envie.
3. Em **Ver no painel**, mova o pedido de *Novo* para *Em preparo*.
4. Troque o perfil para **Atendente**: a edição de produtos e o relatório ficam bloqueados.
5. Troque a loja para **Lanches Modelo**: os pedidos são outros.
6. Em **Segurança**, carregue o banco no navegador e tente ler os pedidos de outra loja.

Se a loja estiver fechada no horário da visita, o botão **Simular loja aberta** libera o pedido.
**Restaurar dados** volta tudo ao exemplo inicial.

## Telas

![Vitrine da confeitaria, com categorias, busca e status de aberto](docs/vitrine.png)

![Painel de pedidos com as colunas Novo, Em preparo, Pronto, Entregue e Cancelado](docs/painel.png)

<img src="docs/celular.png" alt="Produto no celular, com escolha do ponto da carne e adicionais" width="320">

| Tela | O que faz |
| --- | --- |
| Vitrine | Capa e identidade por loja, categorias fixas no topo, busca (sem exigir acentos), aberto ou fechado |
| Produto | Variações, adicionais, quantidade e observação |
| Carrinho | Retirada ou entrega com taxa por bairro; pagamento apenas informativo |
| Confirmação | Resumo para copiar ou compartilhar, sem telefone |
| Painel de pedidos | Cinco colunas, mudança de status por botões, cancelamento com confirmação; no celular, atalhos com a contagem de cada coluna |
| Produtos | Criar, editar, pausar e reativar (só o dono), com escolha de uma foto ainda não usada; nome único por loja e preço acima de zero |
| Relatório | Vendas por dia, ticket médio, mais pedidos e CSV (só o dono) |
| Segurança | Matriz de permissões, resultado dos testes, SQL e um banco no navegador |
| Créditos | Autor, origem e licença de cada foto, gerados a partir de `CREDITOS.md` |

## Stack

Next.js (App Router, `output: 'export'`), React, TypeScript em modo `strict`, PWA com service worker
próprio, fontes hospedadas no próprio site (Young Serif, Anton e Karla), migrações SQL para Supabase/PostgreSQL, PGlite, Vitest, Playwright, axe, GitHub Actions e
GitHub Pages. Nenhum serviço externo é chamado.

## Modelo de dados

Valores em centavos inteiros. As chaves estrangeiras compostas com `shop_id` impedem que um registro
de uma loja aponte para o de outra.

```mermaid
erDiagram
  shops ||--o{ shop_members : "tem equipe"
  shops ||--o{ categories : organiza
  categories ||--o{ products : agrupa
  products ||--o{ option_groups : oferece
  option_groups ||--o{ options : contem
  shops ||--o{ delivery_zones : atende
  shops ||--o{ opening_hours : abre
  shops ||--o{ orders : recebe
  delivery_zones |o--o{ orders : "taxa de"
  orders ||--|{ order_items : contem
  products ||--o{ order_items : "vendido em"

  shop_members {
    uuid shop_id
    uuid user_id
    text role "owner ou staff"
  }
  products {
    uuid shop_id
    uuid category_id
    text name
    int price_cents
    boolean active
  }
  orders {
    uuid shop_id
    uuid client_order_id "unico por loja"
    text customer_name
    text phone
    text mode "pickup ou delivery"
    uuid zone_id
    int total_cents
    text status
    timestamptz created_at
  }
  order_items {
    uuid order_id
    uuid product_id
    text name_snapshot
    int unit_price_cents
    int qty
    jsonb options_json
    text note
  }
```

## Matriz de permissões

| Ação | Visitante | Atendente | Dono |
| --- | --- | --- | --- |
| Ver o catálogo ativo | Sim | Sim | Sim |
| Ver produtos pausados da loja | Não | Sim | Sim |
| Criar pedido (`create_order`) | Sim | Sim | Sim |
| Ler pedidos da loja | Não | Abertos e encerrados nas últimas 12 h | Todos |
| Mudar status (só transições válidas) | Não | Sim | Sim |
| Alterar o total de um pedido | Não | Não | Não |
| Criar, editar e pausar produtos | Não | Não | Sim |
| Ver faturamento (`sales_by_day`) | Não | Não | Sim |
| Dados privados de outra loja | Não | Não | Não |

O atendente vê o valor de cada pedido do turno, porque precisa cobrar. Ele conseguiria somar o turno
à mão; o que o banco impede é o acesso ao histórico e ao relatório.

Transições: Novo → Em preparo → Pronto → Entregue. Qualquer pedido em aberto pode ser cancelado.

## Como os testes de RLS funcionam

Os testes em [`tests/db`](tests/db) sobem um PostgreSQL 17 dentro do Node com o
[PGlite](https://pglite.dev) e aplicam as migrações de [`supabase/migrations`](supabase/migrations).

- [`supabase/testing/supabase_stub.sql`](supabase/testing/supabase_stub.sql) cria os papéis `anon` e
  `authenticated`, um `auth.uid()` que lê o id do JWT e os mesmos privilégios padrão amplos do
  Supabase, para provar que as migrações os revogam.
- As consultas que testam uma regra de acesso rodam numa transação com `SET LOCAL ROLE`. Isso é
  indispensável: como superusuário a RLS é ignorada e os testes passariam em falso. Um teste confere
  o `current_user`. Já a preparação dos dados e a conferência do que ficou gravado usam o
  superusuário.
- São verificados o isolamento entre lojas, o visitante sem leitura de pedidos, os limites do
  atendente, o preço adulterado ignorado, o pedido repetido sem duplicar, cada validação da função
  `create_order`, o faturamento sem pedidos cancelados e o `search_path` fixo nas funções
  `security definer`.
- Um teste de paridade sorteia 200 pedidos, parte deles propositalmente inválidos, e exige o mesmo
  total (ou o mesmo erro) no TypeScript e na função SQL. Outros repetem a comparação em casos de
  borda (como nome só com quebras de linha ou telefone sem dígitos) e na regra de horário a cada 15
  minutos de uma semana.

A tela Segurança mostra o resultado gerado durante o build. Se um teste falhar, o build para.

## O que é simulado

- **Armazenamento:** as telas usam uma implementação de `OrderRepository` em `localStorage`. O site
  publicado é estático e não grava nada em servidor.
- **Login:** o seletor de loja e de perfil é uma simulação. As restrições que ele mostra na interface
  repetem as do banco, mas quem protege dados de verdade são as migrações.
- **Banco da tela Segurança:** um PGlite separado, em memória, com dados de exemplo. Ele não se
  conecta aos pedidos feitos nas outras telas.
- **Pagamento e mensagens:** nada é cobrado nem enviado.
- **Fotos:** são imagens de bancos livres, só para ilustrar o cardápio. A lista com autor, origem e
  licença de cada uma está em [`CREDITOS.md`](CREDITOS.md) e na página `/creditos/` do site. No
  painel, um produto recebe uma das fotos do projeto ou fica sem foto, com o nome sobre a imagem da
  loja; não há envio de arquivo.

Os dados de exemplo são gerados em relação à data atual. Sem alterações, são renovados depois de
12 horas; depois de alguma mudança em pedidos ou produtos, só após 48 horas sem mexer.

## O que falta para produção

- Autenticação real e convite de membros.
- Um projeto Supabase e um adaptador de `OrderRepository` para ele. Esse adaptador **não foi
  escrito**, e as migrações foram testadas no PGlite, não em um projeto Supabase hospedado.
- Pagamento.
- Limite de abuso na criação de pedidos (taxa por origem, captcha) e política de retenção de dados
  pessoais.
- Telas para editar categorias, variações, adicionais, bairros e horários (hoje vêm dos dados de
  exemplo; produtos novos são criados sem opções).
- Atualização do painel em tempo real entre aparelhos (hoje, só entre abas do mesmo navegador).

## Rodando localmente

Requer Node 22.12 ou mais recente na linha 22, Node 24, ou 26 em diante.

```bash
npm ci
npm run dev        # http://localhost:3000/pedidos-online-painel/
npm run lint
npm run typecheck
npm test           # domínio, repositório e banco
npm run e2e        # build de produção + Playwright na porta 4313
npm run build      # gera a pasta out/
npm start          # serve out/ em http://localhost:4313/pedidos-online-painel/
npm run media      # refaz as imagens do README (depois do build)
```

Fora da CI, o Playwright usa o Google Chrome instalado (ou o Microsoft Edge, num Windows sem Chrome).

## Organização

```
src/domain          regras puras: preço, horário, status, relatório, CSV
src/data            dados de exemplo e repositório em localStorage
src/db              montagem do PGlite (testes e tela Segurança)
src/app, components telas
supabase/           migrações e substituto do Supabase para testes
tests/, e2e/        Vitest e Playwright
scripts/            relatório de segurança, pós-build, servidor estático e imagens
```

## Licença

Código sob licença [MIT](LICENSE). As fotos seguem as licenças indicadas em
[`CREDITOS.md`](CREDITOS.md).
