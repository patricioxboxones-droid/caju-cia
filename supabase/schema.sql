-- Caju&Cia — Supabase SQL (execute no SQL Editor do projeto)
create extension if not exists pgcrypto;

create table if not exists public.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  preco numeric(10,2) not null check (preco >= 0),
  imagem_url text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.pedidos (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'recebido' check (status in ('recebido','em_preparo','concluido','cancelado')),
  total numeric(10,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.itens_pedido (
  id bigint generated always as identity primary key,
  pedido_id bigint not null references public.pedidos(id) on delete cascade,
  produto_id uuid references public.produtos(id) on delete set null,
  produto_nome text not null,
  quantidade integer not null check (quantidade between 1 and 99),
  preco_unitario numeric(10,2) not null check (preco_unitario >= 0)
);

alter table public.produtos enable row level security;
alter table public.pedidos enable row level security;
alter table public.itens_pedido enable row level security;

drop policy if exists "Produtos ativos são públicos" on public.produtos;
create policy "Produtos ativos são públicos" on public.produtos
  for select to anon, authenticated using (ativo = true);

drop policy if exists "Cliente lê os próprios pedidos" on public.pedidos;
create policy "Cliente lê os próprios pedidos" on public.pedidos
  for select to authenticated using (cliente_id = (select auth.uid()));

drop policy if exists "Cliente lê itens dos próprios pedidos" on public.itens_pedido;
create policy "Cliente lê itens dos próprios pedidos" on public.itens_pedido
  for select to authenticated using (
    exists (select 1 from public.pedidos p where p.id = pedido_id and p.cliente_id = (select auth.uid()))
  );

-- Não conceder insert/update/delete direto para clientes. Pedido é criado via RPC abaixo.
revoke insert, update, delete on public.produtos from anon, authenticated;
revoke insert, update, delete on public.pedidos from anon, authenticated;
revoke insert, update, delete on public.itens_pedido from anon, authenticated;

grant select on public.produtos to anon, authenticated;
grant select on public.pedidos, public.itens_pedido to authenticated;

create or replace function public.create_order(items_json jsonb)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_order_id bigint;
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_product public.produtos%rowtype;
  v_qty int;
begin
  if v_user is null then raise exception 'Faça login para criar um pedido.'; end if;
  if jsonb_typeof(items_json) <> 'array' or jsonb_array_length(items_json) = 0 then
    raise exception 'Carrinho vazio ou inválido.';
  end if;
  if jsonb_array_length(items_json) > 50 then raise exception 'Limite de itens excedido.'; end if;

  -- Calcula preços no banco, sem confiar no preço ou nome enviado pelo navegador.
  for v_item in select value from jsonb_array_elements(items_json) loop
    v_qty := (v_item->>'quantidade')::int;
    if v_qty < 1 or v_qty > 99 then raise exception 'Quantidade inválida.'; end if;
    select * into v_product from public.produtos
      where id = (v_item->>'produto_id')::uuid and ativo = true;
    if not found then raise exception 'Produto não encontrado ou indisponível.'; end if;
    v_total := v_total + v_product.preco * v_qty;
  end loop;

  insert into public.pedidos(cliente_id,total,status)
    values(v_user,v_total,'recebido') returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(items_json) loop
    v_qty := (v_item->>'quantidade')::int;
    select * into v_product from public.produtos
      where id = (v_item->>'produto_id')::uuid and ativo = true;
    insert into public.itens_pedido(pedido_id,produto_id,produto_nome,quantidade,preco_unitario)
      values(v_order_id,v_product.id,v_product.nome,v_qty,v_product.preco);
  end loop;
  return v_order_id;
end;
$$;

revoke all on function public.create_order(jsonb) from public;
grant execute on function public.create_order(jsonb) to authenticated;

-- Produtos iniciais para teste; altere preços e conteúdo antes de publicar.
insert into public.produtos(nome,descricao,preco,ativo)
select seed.nome, seed.descricao, seed.preco, seed.ativo
from (values
('Caju&Cia Original','O sabor clássico do caju para refrescar qualquer momento.',7.90,true),
('Caju&Cia Leve','Uma opção leve e cheia de sabor tropical.',6.90,true),
('Caju&Cia Família','Para compartilhar o sabor com quem você gosta.',14.90,true)
) as seed(nome,descricao,preco,ativo)
where not exists (select 1 from public.produtos p where p.nome = seed.nome);