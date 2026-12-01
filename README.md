# Caju&Cia — site de produto e loja

Projeto de site institucional + catálogo + carrinho + autenticação e histórico de pedidos, com HTML, CSS, JavaScript puro e Supabase.

## Arquivos
- `index.html`: institucional, história e diferenciais.
- `loja.html`: catálogo de produtos do banco.
- `carrinho.html`: carrinho e checkout.
- `conta.html`: cadastro/login e histórico de pedidos.
- `css/style.css`: estilo responsivo.
- `js/config.js`: URL e chave pública do Supabase.
- `js/app.js`: lógica compartilhada do site.
- `supabase/schema.sql`: tabelas, RLS, RPC e produtos de demonstração.

## Configurar Supabase
1. Crie um projeto no [Supabase](https://supabase.com/).
2. No painel do projeto, abra **Project Settings → API** (ou seção de API Keys, conforme a interface).
3. Copie a **Project URL** e a chave pública **publishable** (`sb_publishable_...`) ou a chave `anon` legacy.
4. Abra `js/config.js` e substitua:
   - `https://SEU-PROJETO.supabase.co` pela Project URL real.
   - `SUA-CHAVE-PUBLICA-ANON-OU-PUBLISHABLE-KEY` pela chave pública.
   Nunca use `service_role`/secret key no navegador.
5. No Supabase, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/schema.sql` e execute.
6. No Supabase, abra **Authentication → Providers → Email** e habilite Email. Configure confirmação de e-mail e SMTP conforme sua política. Para testes, o serviço de e-mail padrão pode ter limites; em produção, configure SMTP próprio.
7. Em **Authentication → URL Configuration**, defina a URL do site publicado e URLs de redirect permitidas. Durante desenvolvimento, inclua seu endereço local de servidor.
8. Hospede os arquivos em um servidor estático com HTTPS. Não abra HTML diretamente por `file://`.

## Visualizar no VS Code (Live Server)
1. Extraia o ZIP para uma pasta normal no computador.
2. No VS Code, escolha **File → Open Folder** e abra a pasta `Caju_Cia` (a pasta que contém `index.html`, `css`, `js` e `supabase`).
3. Instale a extensão **Live Server** (Ritwick Dey), se ainda não estiver instalada.
4. Clique com o botão direito em `index.html` e selecione **Open with Live Server**. O site abre no navegador.
5. Se o CSS não carregar, confirme que existe `css/style.css` e que o HTML contém `<link rel="stylesheet" href="css/style.css">`.

Alternativa sem extensão: abra um terminal na pasta do projeto e rode `python3 -m http.server 8080`; depois acesse `http://localhost:8080` no navegador.

## Cadastrar produtos e imagens
Os produtos de demonstração são inseridos pelo SQL. Para alterar, use Table Editor → `produtos`. Preços são numéricos em reais. Para imagem, informe uma URL HTTPS de imagem pública (ou configure Supabase Storage e suas políticas de acesso). Marque `ativo=false` para ocultar produto sem apagar registros.

## Segurança implementada
- RLS habilitada nas três tabelas.
- Catálogo: leitura somente de produtos ativos, pública.
- Pedidos e itens: leitura apenas para o usuário autenticado dono do pedido.
- Sem escrita direta nas tabelas por usuários.
- RPC `create_order`: exige sessão, valida IDs e quantidades, consulta preços no banco e calcula o total server-side.
- Chaves secret/service-role não são usadas no front-end.

## Antes de produção
- Substitua URL e chave pública.
- Revise textos, preços, imagens, disponibilidade e produtos.
- Configure domínio/redirect, SMTP e confirmação de e-mail.
- Teste cadastro, login, logout, pedido, histórico e políticas com contas diferentes.
- Defina operacionalmente como pedidos serão atendidos e como status serão atualizados no banco pelo painel administrativo (não existe painel de gestão neste escopo).
- Considere integrar checkout/pagamento somente em projeto separado ou extensão explícita: este escopo registra pedido, não cobra pagamentos.
- Configure backups, monitoramento e política de privacidade/termos adequados à sua operação.

## Limitações do escopo
Este site grava pedidos e permite que o cliente acompanhe o histórico. Não integra pagamento, frete, estoque, painel de funcionários, notificações ou atendimento.
