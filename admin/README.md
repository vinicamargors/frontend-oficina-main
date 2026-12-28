# admin.mecanify.com.br

Backoffice da equipe do Mecanify. É um Worker da Cloudflare (tela + API), fora da Oracle: se as VMs caírem, ele continua no ar.

```
Celular → Cloudflare Access → Worker mecanify-admin ─┬→ Supabase (leituras, planos, equipe, SQL só leitura)
                                                     └→ app.mecanify.com.br/api/v1/admin (oficinas, usuários, cobrança)
```

- **Duas portas:** o Worker confere o JWT do Access e depois o login do Supabase + `admin_equipe`. Sem `ACCESS_*` configurado, a API recusa tudo.
- **Trilha:** toda ação grava em `admin_audit_logs` antes de acontecer. A tabela não aceita UPDATE nem DELETE.
- **Cliente real:** oficina com `empresa_teste = false` só muda depois de "Destravar edição".
- **SQL:** roda como `admin_leitura`, que só tem SELECT no schema `public` (migration 121 do backend).

- **Servidor:** um agente em cada VM (backend, `deploy/agente.py`) manda as métricas e busca pedidos de uma lista fechada. O painel nunca se conecta à VM. Exige a migration 122.
- **Cofre:** o Worker fala direto com o OCI Vault. Os valores não passam pelo Supabase nem pela trilha, que guarda só o nome da variável.

## Publicar (uma vez)

1. Backend com `/api/v1/admin/empresas` em produção e migration 121 aplicada.
2. Zero Trust > Access > Applications: *Self-hosted*, domínio `admin.mecanify.com.br`, política Allow só com os e-mails da equipe.
   Copie o *AUD tag* e o domínio do time para `ACCESS_AUD` e `ACCESS_TEAM_DOMAIN` (`https://<time>.cloudflareaccess.com`) em `wrangler.jsonc`.
3. `npm ci && npm ci --prefix admin && npm run admin:check && npm run deploy --prefix admin`
4. `cd admin && npx wrangler secret put SUPABASE_SERVICE_KEY`

Depois disso, com `CLOUDFLARE_API_TOKEN` nos secrets do GitHub Actions, cada merge na `main` publica sozinho.

Pessoa nova: adicionar em Equipe, no painel, **e** liberar o mesmo e-mail na política do Access.

## Ligar o Cofre (uma vez)

O painel usa um usuário próprio na Oracle, que só alcança o segredo `autotec-env`: lê e cria versões, não apaga nada e não vê o resto da conta.

1. **Grupo e usuário:** Identity & Security > Domains > Default. Crie o grupo `mecanify-cofre` e o usuário `mecanify-painel` dentro dele.
   No usuário, em *Edit user capabilities*, deixe só **API keys**.
2. **Política** (Identity & Security > Policies, compartment `mecanify`, *manual editor*), com o OCID do segredo:
   `Allow group mecanify-cofre to use secret-family in compartment mecanify where target.secret.id = '<OCID do segredo>'`
3. **Chave:** no usuário, API keys > Add API key > Generate > baixe a chave privada. A Oracle mostra um trecho `[DEFAULT] user=... region=...`.
4. **Cloudflare:** Workers & Pages > mecanify-admin > Settings > Variables and Secrets, três do tipo **Secret**:
   `OCI_CONFIG` (o trecho do passo 3 inteiro), `OCI_PRIVATE_KEY` (o conteúdo do `.pem` inteiro) e `OCI_SECRET_OCID` (o OCID do segredo).

Para desligar: apague a API key do usuário na Oracle.
