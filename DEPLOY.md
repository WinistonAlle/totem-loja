# Publicar o totem

Servidor `gmserver`, pasta `~/apps/totem-loja`, atrás de https://totem.gostinhomineiro.com.
PM2: `totem-loja-frontend` (porta 4174, nginx na 8081) e `totem-pdv-sync`.

1. Migração nova? Aplicar no Supabase do totem **antes** do código: a tela nova depende da função do banco.
2. No servidor:

```bash
cd ~/apps/totem-loja
cp -r dist dist.anterior
git pull && npm ci && npm run build
pm2 restart totem-loja-frontend totem-pdv-sync
```

3. Conferir: abrir o endereço público, `pm2 logs totem-pdv-sync --lines 20` e a aba Saúde do `/admin`.

O totem ligado troca de versão sozinho, em até 10 minutos, quando estiver na tela de início.

## Voltar atrás

`rm -rf dist && mv dist.anterior dist && pm2 restart totem-loja-frontend`.
A versão anterior a 23/12/2026 não funciona depois da migração `2026-12-23-totem-seguro.sql`.

## Usuário do admin

Criar no Supabase (Authentication, Add user) e dar o papel no SQL Editor:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '...';
```

## Demonstração

`VITE_DEMO=1 npx vite build` gera o totem com o cardápio real, mas sem enviar pedido (a tela da senha avisa).
É o que está publicado desde 23/12/2026, até a migração ser aplicada. **Refazer o build sem a variável antes de usar na loja.**
