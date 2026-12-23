# Totem Gostinho Mineiro

Autoatendimento da loja. O cliente monta o pedido na tela, recebe uma senha e paga no caixa.

```
totem (src/totem) → criar_pedido_totem (Supabase do totem) → totem-pdv-sync → pedidos_totem (Supabase do PDV)
                                                                               caixa cobra no PDV → CIGAM
```

O totem não fala com o CIGAM e não recebe pagamento. O `totem-pdv-sync` leva o pedido ao PDV a cada 5 s,
traz de volta o que foi pago a cada minuto e atualiza preço e estoque do CIGAM a cada 5 min.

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
