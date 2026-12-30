# Totem Gostinho Mineiro

Autoatendimento da loja. O cliente monta o pedido na tela, recebe uma senha e paga no caixa.

```
totem (src/totem) → criar_pedido_totem (Supabase do totem) → totem-pdv-sync → pedidos_totem (Supabase do PDV)
                                                                               caixa cobra no PDV → CIGAM
```

O totem não fala com o CIGAM e não recebe pagamento. O `totem-pdv-sync` leva o pedido ao PDV a cada 5 s,
traz de volta o que foi pago a cada minuto e atualiza preço e estoque do CIGAM a cada 5 min. O estoque é o que dá para vender
(físico menos reservado menos vendas do caixa, sem passar do saldo da empresa que emite a nota), e pedido do totem
sem pagar segura os itens por 30 minutos (função `estoque_livre`).

## Pastas

- `src/dominio`: preço, agrupamento de tamanhos, sacola e pedido. Sem tela, tudo testado.
- `src/totem`: telas do cliente. O estado vive só na memória, para um cliente nunca herdar a sacola do outro.
- `src/admin`: `/admin`, com e-mail e senha (Supabase Auth).
- `automation`: robô que liga o totem ao PDV e ao CIGAM, e o vigia que avisa quando algo para.
- `supabase/migrations`: SQL em ordem. `supabase/testes`: roda o SQL de verdade num Postgres em memória.

## Regras que não podem quebrar

- Quem decide preço, estoque e senha é a função `criar_pedido_totem` no banco. A tela só mostra.
- A chave pública lê o cardápio e chama essa função. Mais nada. Escrita exige `app_metadata.role = "admin"`.
- O nome do produto segue o padrão `Pão de Queijo Premium 30g – Pacote 5kg`: é dele que saem os tamanhos.
- O evento `order_failure` alimenta o vigia; não renomear.

## Comandos

```bash
npm run dev        # http://127.0.0.1:4174
npm test           # domínio, robô e banco
npm run build && npm run test:e2e   # percorre totem e admin no navegador, com banco simulado
npm run fotos      # refaz public/fotos a partir das fotos do Supabase
```

Publicar: ver [DEPLOY.md](DEPLOY.md).

## Varejo e atacado

O pedido inteiro passa para o preço de atacado aos **10 kg ou R$ 300** em preço de varejo, o que vier primeiro, misturando produtos. Só com pacotes de 50, são **20 pacotes** e o valor não conta. Pacote de 50 salgados conta 500 g e pacote de 10 grandes conta 2 kg. A regra veio das vendas do PDV (3.992 pedidos, ago a dez/2026) e da decisão do dono em 30/12/2026, e está em dois lugares que precisam andar juntos: `src/dominio/preco.ts` e `criar_pedido_totem` na migração. Os testes comparam os dois com o catálogo inteiro.

A tabela do CIGAM é a `CIGAM_TABELA_PRECO_ATACADO` do `.env` do servidor (padrão `004`, o Atacado 2; a `003` é preço combinado de cliente fixo e se resolve no caixa). Ela define o preço da tela e a tabela que vai no pedido para o PDV.

## Compre 1, leve outro

Vale para os potes de alho em creme (`OMG Pote` no nome), misturando sabores: a cada dois, um sai de graça e o cobrado é o mais barato do par, como o caixa já fazia. A conta está em `src/dominio/promocao.ts` e, igual, em `criar_pedido_totem`.

No caixa e no CIGAM: o brinde vai para a fila do PDV com `bonificacao: true` e preço cheio. O PDV não cobra esse item e, ao fechar a venda, cria sozinho um segundo pedido no CIGAM (tipo de nota B, condição 262, série REC), apontando para o pedido pago. O PDV não precisou mudar.

Liga e desliga no admin, em Temas.

## Sugestões e mais vendidos

`src/dominio/combinacoes.json` guarda o que mais sai e o que sai junto, medido nas vendas do PDV. Dele vêm os Destaques, a ordem das categorias e "Combina com o seu pedido". `npm run combinacoes` refaz (só lê; precisa do `.env` do servidor). Vale rodar a cada dois ou três meses ou quando o mix mudar.

A partir de 60% do caminho a sacola mostra o jeito mais barato de chegar ao atacado. Como o pedido inteiro baixa de preço, às vezes levar mais custa menos.

## Temas

`src/dominio/temas.ts` tem as cores, os enfeites e o calendário (Páscoa, Carnaval, Dia das Mães e Black Friday são calculados para qualquer ano). No automático, troca sozinho à meia-noite de Brasília; no admin dá para fixar um. Na demonstração, `/?tema=junina` mostra qualquer época.

