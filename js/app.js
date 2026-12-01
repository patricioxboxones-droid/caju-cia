/* Caju&Cia — Vanilla JS + Supabase
   A criação de pedidos é feita por RPC (create_order),
   que valida preço e usuário no banco.
*/

(() => {
  const CART_KEY = 'caju_cia_cart_v1';

  const config = {
    url: window.CAJU_SUPABASE_URL,
    key: window.CAJU_SUPABASE_ANON_KEY
  };

  const validConfig =
    typeof config.url === 'string' &&
    typeof config.key === 'string' &&
    config.url.trim() !== '' &&
    config.key.trim() !== '' &&
    !config.url.includes('SEU-PROJETO') &&
    !config.key.includes('SUA-CHAVE');

  /*
   * O SDK do CDN cria window.supabase.
   * O cliente da aplicação é mantido em outra variável
   * para deixar explícito que são objetos diferentes.
   */
  let supabaseClient = null;

  if (validConfig && window.supabase?.createClient) {
    supabaseClient = window.supabase.createClient(
      config.url,
      config.key,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );
  }

  const money = (n) =>
    Number(n || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });

  const safe = (s = '') =>
    String(s).replace(
      /[&<>"']/g,
      c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c])
    );

  const showMessage = (el, text, error = false) => {
    if (!el) return;

    el.textContent = text;
    el.classList.remove('hidden', 'error');

    if (error) {
      el.classList.add('error');
    }
  };

  const hideMessage = (el) =>
    el?.classList.add('hidden');

  const configMessage =
    'Configure a URL e a chave pública do Supabase em js/config.js para habilitar a loja e as contas.';

  /*
   * Normaliza os erros para que tanto erros do Supabase
   * quanto erros de rede/JavaScript possam ser diagnosticados.
   */
  function getErrorInfo(error) {
    const message =
      error?.message ||
      String(error) ||
      'Erro desconhecido';

    const code =
      error?.code ||
      'sem código';

    const details =
      error?.details ||
      'sem detalhes adicionais';

    return {
      message,
      code,
      details
    };
  }

  /*
   * Registra no console exatamente as informações
   * importantes para diagnosticar erros do Supabase.
   */
  function logSupabaseError(context, error) {
    const info = getErrorInfo(error);

    console.error(`[Caju&Cia] ${context}`, {
      message: info.message,
      code: info.code,
      details: info.details,
      error
    });

    return info;
  }

  /*
   * Mensagem amigável + detalhe técnico.
   * Isso evita que um futuro erro vire simplesmente
   * "Falha ao buscar".
   */
  function technicalMessage(prefix, error) {
    const info = getErrorInfo(error);

    return `${prefix} Detalhe técnico: ${info.message} | código: ${info.code} | detalhes: ${info.details}`;
  }

  async function requireClient() {
    if (!validConfig) {
      throw new Error(configMessage);
    }

    if (!window.supabase?.createClient) {
      throw new Error(
        'O SDK do Supabase não foi carregado pelo navegador. Verifique o script CDN em loja.html/conta.html.'
      );
    }

    if (!supabaseClient) {
      throw new Error(
        'O cliente do Supabase não pôde ser inicializado.'
      );
    }

    return supabaseClient;
  }

  function getCart() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(CART_KEY) || '[]'
      );

      if (!Array.isArray(saved)) return [];

      // Descarta itens corrompidos e garante quantidade entre 1 e 99.
      return saved.filter(
        i =>
          i &&
          i.id != null &&
          Number.isInteger(i.qty) &&
          i.qty >= 1 &&
          i.qty <= 99
      );
    } catch {
      return [];
    }
  }

  function setCart(cart) {
    localStorage.setItem(
      CART_KEY,
      JSON.stringify(cart)
    );

    updateCartCount();
  }

  function updateCartCount() {
    const count = getCart().reduce(
      (sum, i) => sum + i.qty,
      0
    );

    document
      .querySelectorAll('.cart-count')
      .forEach(el => {
        el.textContent = count;
      });
  }

  function addToCart(product) {
    const cart = getCart();

    const found = cart.find(
      i => i.id === product.id
    );

    if (found) {
      found.qty = Math.min(
        99,
        found.qty + 1
      );
    } else {
      cart.push({
        id: product.id,
        qty: 1,
        name: product.nome,
        price: Number(product.preco),
        image: product.imagem_url || null
      });
    }

    setCart(cart);
  }

  function updateQty(id, qty) {
    let cart = getCart();

    const item = cart.find(
      i => String(i.id) === String(id)
    );

    if (item) {
      if (qty <= 0) {
        cart = cart.filter(
          i => String(i.id) !== String(id)
        );
      } else {
        item.qty = Math.min(
          99,
          qty
        );
      }
    }

    setCart(cart);
  }

  function removeItem(id) {
    setCart(
      getCart().filter(
        i => String(i.id) !== String(id)
      )
    );
  }

  function productArt(p) {
    return p.imagem_url
      ? `<img src="${safe(p.imagem_url)}" alt="${safe(p.nome)}" loading="lazy">`
      : '<span aria-hidden="true">🍹</span>';
  }

  /*
   * =====================================================
   * PRODUTOS
   * =====================================================
   */
  async function loadProducts() {
    const grid =
      document.getElementById('product-grid');

    if (!grid) return;

    const msg =
      document.getElementById('catalog-message');

    try {
      const client =
        await requireClient();

      const {
        data,
        error
      } = await client
        .from('produtos')
        .select(
          'id,nome,descricao,preco,imagem_url,ativo'
        )
        .eq('ativo', true)
        .order('nome');

      if (error) {
        logSupabaseError(
          'Erro ao carregar produtos',
          error
        );

        throw error;
      }

      if (!data?.length) {
        grid.innerHTML =
          '<div class="empty">Ainda não há produtos cadastrados. Volte em breve!</div>';

        hideMessage(msg);

        return;
      }

      hideMessage(msg);

      grid.innerHTML =
        data
          .map(
            p => `
              <article class="product-card">
                <div class="product-art">
                  ${productArt(p)}
                </div>

                <div class="product-info">
                  <h3>${safe(p.nome)}</h3>

                  <p>
                    ${safe(
                      p.descricao ||
                      'Uma opção deliciosa para refrescar seu dia.'
                    )}
                  </p>

                  <div class="product-buy">
                    <span class="price">
                      ${money(p.preco)}
                    </span>

                    <button
                      class="add-btn"
                      data-add="${safe(p.id)}"
                    >
                      Adicionar +
                    </button>
                  </div>
                </div>
              </article>
            `
          )
          .join('');

      grid
        .querySelectorAll('[data-add]')
        .forEach(btn => {
          btn.addEventListener(
            'click',
            () => {
              const p =
                data.find(
                  x =>
                    String(x.id) ===
                    btn.dataset.add
                );

              if (p) {
                addToCart(p);

                btn.textContent =
                  'Adicionado ✓';

                setTimeout(
                  () => {
                    btn.textContent =
                      'Adicionar +';
                  },
                  1000
                );
              }
            }
          );
        });

    } catch (error) {

      const info =
        logSupabaseError(
          'Falha na operação de produtos',
          error
        );

      grid.innerHTML = `
        <div class="empty">
          Não conseguimos carregar os produtos agora.
        </div>
      `;

      showMessage(
        msg,
        `Não foi possível carregar os produtos. ${info.message} | código: ${info.code} | detalhes: ${info.details}`,
        true
      );
    }
  }

  /*
   * =====================================================
   * CARRINHO
   * =====================================================
   */
  function renderCart() {
    const content =
      document.getElementById(
        'cart-content'
      );

    const summary =
      document.getElementById(
        'cart-summary'
      );

    if (!content || !summary)
      return;    const cart =
      getCart();

    if (!cart.length) {
      content.innerHTML =
        '<div class="empty">Seu carrinho está vazio. <a class="text-link" href="loja.html">Ver produtos</a></div>';

      summary.innerHTML = '';

      return;
    }

    content.innerHTML =
      cart
        .map(
          i => `
            <div class="cart-row">
              <div>
                <div class="cart-item-title">
                  ${safe(
                    i.name || 'Produto'
                  )}
                </div>

                <div class="cart-item-meta">
                  ${money(i.price)} por unidade
                </div>
              </div>

              <div class="quantity">
                <button
                  data-dec="${safe(i.id)}"
                  aria-label="Diminuir quantidade"
                >
                  −
                </button>

                <span>${safe(i.qty)}</span>

                <button
                  data-inc="${safe(i.id)}"
                  aria-label="Aumentar quantidade"
                >
                  +
                </button>
              </div>

              <button
                class="remove-btn"
                data-remove="${safe(i.id)}"
              >
                Remover
              </button>
            </div>
          `
        )
        .join('');

    const total =
      cart.reduce(
        (s, i) =>
          s +
          Number(i.price || 0) *
            i.qty,
        0
      );

    summary.innerHTML = `
      <div class="summary-line">
        <span>Itens</span>
        <span>
          ${cart.reduce(
            (s, i) =>
              s + i.qty,
            0
          )}
        </span>
      </div>

      <div class="summary-line summary-total">
        <span>Total estimado</span>
        <span>${money(total)}</span>
      </div>

      <p class="small-note">
        O preço final é validado no servidor durante a criação do pedido.
      </p>

      <button
        id="checkout-btn"
        class="btn btn-primary"
      >
        Finalizar pedido
      </button>

      <a
        class="btn btn-outline full"
        href="loja.html"
      >
        Continuar comprando
      </a>
    `;

    content
      .querySelectorAll('[data-dec]')
      .forEach(b => {
        b.onclick = () => {
          const i =
            cart.find(
              x =>
                String(x.id) ===
                b.dataset.dec
            );

          if (i) {
            updateQty(
              i.id,
              i.qty - 1
            );

            renderCart();
          }
        };
      });

    content
      .querySelectorAll('[data-inc]')
      .forEach(b => {
        b.onclick = () => {
          const i =
            cart.find(
              x =>
                String(x.id) ===
                b.dataset.inc
            );

          if (i) {
            updateQty(
              i.id,
              i.qty + 1
            );

            renderCart();
          }
        };
      });

    content
      .querySelectorAll('[data-remove]')
      .forEach(b => {
        b.onclick = () => {
          removeItem(
            b.dataset.remove
          );

          renderCart();
        };
      });

    document
      .getElementById(
        'checkout-btn'
      )
      .onclick = checkout;
  }

  async function checkout() {
    const msg =
      document.getElementById(
        'cart-message'
      );

    // Impede pedidos duplicados por cliques repetidos.
    const button =
      document.getElementById(
        'checkout-btn'
      );

    if (button?.disabled) return;
    if (button) button.disabled = true;

    try {
      const client =
        await requireClient();

      const {
        data: { session },
        error: authErr
      } = await client.auth.getSession();

      if (authErr) {
        throw authErr;
      }

      const user = session?.user ?? null;

      if (!user) {
        showMessage(
          msg,
          'Para finalizar o pedido, entre ou crie sua conta.'
        );

        setTimeout(
          () =>
            location.href =
              'conta.html?next=checkout&from=' +
              encodeURIComponent(
                location.pathname
              ),
          800
        );

        return;
      }

      const cart =
        getCart();

      if (!cart.length) {
        renderCart();
        return;
      }

      const items =
        cart.map(i => ({
          produto_id:
            i.id,
          quantidade:
            i.qty
        }));

      const {
        data,
        error
      } =
        await client.rpc(
          'create_order',
          {
            items_json:
              items
          }
        );

      if (error) {
        logSupabaseError(
          'Erro ao criar pedido',
          error
        );

        throw error;
      }

      setCart([]);

      showMessage(
        msg,
        `Pedido #${data} criado com sucesso! Consulte o histórico na sua conta.`
      );

      renderCart();

      setTimeout(
        () =>
          location.href =
            'conta.html',
        1600
      );

    } catch (error) {
      logSupabaseError(
        'Falha ao finalizar pedido',
        error
      );

      if (button) button.disabled = false;

      showMessage(
        msg,
        technicalMessage(
          'Não foi possível finalizar seu pedido.',
          error
        ),
        true
      );
    }
  }

  /*
   * =====================================================
   * AUTENTICAÇÃO
   * =====================================================
   */
  function authInit() {
    const form =
      document.getElementById(
        'auth-form'
      );

    if (!form) return;

    const panel =
      document.getElementById(
        'auth-panel'
      );

    const account =
      document.getElementById(
        'account-panel'
      );

    const msg =
      document.getElementById(
        'auth-message'
      );

    let mode = 'login';

    // Depois do login, volta ao carrinho se o usuário veio do checkout.
    function returnToCheckout() {
      const params =
        new URLSearchParams(location.search);

      if (params.get('next') !== 'checkout')
        return false;

      const from = params.get('from') || '';

      // Aceita somente caminhos do próprio site.
      const target =
        new URL(from || 'loja.html', location.href);

      if (target.origin !== location.origin)
        return false;

      location.href = target.href;
      return true;
    }

    const modeButtons =
      document.querySelectorAll(
        '[data-auth-mode]'
      );

    function setMode(m) {
      mode = m;

      modeButtons.forEach(
        b =>
          b.classList.toggle(
            'active',
            b.dataset.authMode ===
              m
          )
      );

      document
        .getElementById(
          'name-label'
        )
        .classList.toggle(
          'hidden',
          m !== 'signup'
        );

      document
        .getElementById(
          'auth-submit'
        )
        .textContent =
        m === 'signup'
          ? 'Criar cadastro'
          : 'Entrar';

      document
        .getElementById(
          'auth-password'
        )
        .autocomplete =
        m === 'signup'
          ? 'new-password'
          : 'current-password';
    }

    modeButtons.forEach(
      b => {
        b.onclick = () =>
          setMode(
            b.dataset.authMode
          );
      }
    );

    form.onsubmit =
      async e => {
        e.preventDefault();

        hideMessage(msg);

        const submit =
          document.getElementById(
            'auth-submit'
          );

        if (submit.disabled) return;
        submit.disabled = true;

        try {
          const client =
            await requireClient();

          const email =
            document
              .getElementById(
                'auth-email'
              )
              .value
              .trim();

          const password =
            document
              .getElementById(
                'auth-password'
              )
              .value;

          /*
           * CADASTRO
           */
          if (
            mode === 'signup'
          ) {
            const name =
              document
                .getElementById(
                  'auth-name'
                )
                .value
                .trim();

            const {
              data,
              error
            } =
              await client.auth.signUp({
                email,
                password,
                options: {
                  data: {
                    full_name:
                      name
                  }
                }
              });

            if (error) {
              logSupabaseError(
                'Erro no cadastro',
                error
              );

              throw error;
            }

            if (
              data.session
            ) {
              showMessage(
                msg,
                'Cadastro realizado e sessão iniciada.'
              );
            } else {
              showMessage(
                msg,
                'Cadastro enviado! Se a confirmação de e-mail estiver ativa, confira sua caixa de entrada para confirmar a conta.'
              );

              return;
            }

          /*
           * LOGIN
           */
          } else {
            const {
              error
            } =
              await client.auth.signInWithPassword({
                email,
                password
              });

            if (error) {
              logSupabaseError(
                'Erro no login',
                error
              );

              throw error;
            }
          }

          if (!returnToCheckout()) {
            await refreshAccount();
          }

        } catch (error) {

          const info =
            logSupabaseError(
              'Falha na autenticação',
              error
            );

          showMessage(
            msg,
            `Não foi possível concluir a autenticação. ${info.message} | código: ${info.code} | detalhes: ${info.details}`,
            true
          );
        } finally {
          submit.disabled = false;
        }
      };

    document
      .getElementById(
        'logout-btn'
      )
      .onclick =
      async () => {
        try {
          const c =
            await requireClient();

          const {
            error
          } =
            await c.auth.signOut();

          if (error) {
            logSupabaseError(
              'Erro ao sair da conta',
              error
            );

            throw error;
          }

          await refreshAccount();

        } catch (error) {
          showMessage(
            msg,
            technicalMessage(
              'Não foi possível sair da conta.',
              error
            ),
            true
          );
        }
      };    /*
     * Verifica se já existe uma sessão.
     */
    async function refreshAccount() {
      try {
        const c =
          await requireClient();

        const {
          data: { session },
          error
        } = await c.auth.getSession();

        if (error) {
          logSupabaseError(
            'Erro ao verificar sessão',
            error
          );

          throw error;
        }

        // Sem sessão é um estado normal: o visitante verá o formulário.
        const user = session?.user ?? null;

        if (!user) {
          panel.classList.remove(
            'hidden'
          );

          account.classList.add(
            'hidden'
          );

          return;
        }

        panel.classList.add(
          'hidden'
        );

        account.classList.remove(
          'hidden'
        );

        document
          .getElementById(
            'account-email'
          )
          .textContent =
          user.email || '';

        await loadOrders(c);

      } catch (error) {

        logSupabaseError(
          'Falha ao verificar conta',
          error
        );

        panel.classList.remove(
          'hidden'
        );

        account.classList.add(
          'hidden'
        );

        showMessage(
          msg,
          technicalMessage(
            'Não foi possível verificar sua sessão.',
            error
          ),
          true
        );
      }
    }

    /*
     * Carrega pedidos do usuário.
     */
    async function loadOrders(c) {
      const list =
        document.getElementById(
          'orders-list'
        );

      list.innerHTML =
        '<div class="loading">Buscando seus pedidos…</div>';

      try {
        const {
          data,
          error
        } =
          await c
            .from('pedidos')
            .select(
              'id,status,total,created_at,itens_pedido(produto_nome,quantidade,preco_unitario)'
            )
            .order(
              'created_at',
              {
                ascending:
                  false
              }
            );

        if (error) {
          logSupabaseError(
            'Erro ao carregar pedidos',
            error
          );

          throw error;
        }

        if (
          !data?.length
        ) {
          list.innerHTML =
            '<div class="empty">Você ainda não tem pedidos.</div>';

          return;
        }

        list.innerHTML =
          data
            .map(
              o => `
                <article class="order-card">
                  <div class="order-head">
                    <div>
                      <strong>
                        Pedido #${safe(o.id)}
                      </strong>

                      <div class="order-details">
                        ${new Date(
                          o.created_at
                        ).toLocaleString(
                          'pt-BR'
                        )}
                      </div>
                    </div>

                    <span class="order-status">
                      ${safe(
                        o.status
                      )}
                    </span>
                  </div>

                  <ul class="order-items">
                    ${(o.itens_pedido || [])
                      .map(
                        it =>
                          `<li>${safe(
                            it.produto_nome
                          )} — ${
                            safe(it.quantidade)
                          } × ${money(
                            it.preco_unitario
                          )}</li>`
                      )
                      .join('')}
                  </ul>

                  <div class="order-total">
                    Total: ${money(
                      o.total
                    )}
                  </div>
                </article>
              `
            )
            .join('');

      } catch (error) {
        list.innerHTML =
          `
          <div class="notice error">
            ${safe(technicalMessage(
              'Não foi possível carregar seus pedidos.',
              error
            ))}
          </div>
          `;
      }
    }

    refreshAccount();

    clientAuthListener();

    function clientAuthListener() {
      if (
        supabaseClient
      ) {
        supabaseClient.auth.onAuthStateChange(
          () => {
            setTimeout(
              refreshAccount,
              0
            );
          }
        );
      }
    }
  }

  /*
   * =====================================================
   * NAVEGAÇÃO
   * =====================================================
   */
  function initNav() {
    const toggle =
      document.querySelector(
        '.nav-toggle'
      );

    const nav =
      document.querySelector(
        '.nav'
      );

    if (
      toggle &&
      nav
    ) {
      toggle.onclick =
        () => {
          nav.classList.toggle(
            'open'
          );

          toggle.setAttribute(
            'aria-expanded',
            nav.classList.contains(
              'open'
            )
          );
        };
    }

    document
      .querySelectorAll(
        '.year'
      )
      .forEach(
        e =>
          (e.textContent =
            new Date().getFullYear())
      );
  }

  initNav();
  updateCartCount();
  loadProducts();
  renderCart();
  authInit();

})();