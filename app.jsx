import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
const $ = document.querySelector("#root"),
  root = createRoot($),
  [route = "", arg] = location.pathname.slice(1).split("/"),
  query = new URLSearchParams(location.search),
  q = query.get("q") || "",
  go = (url) => (location.href = url),
  refresh = () => location.reload();
function decode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
}
const cats = [
  "Política",
  "Economia",
  "Sociedade",
  "Esportes",
  "Cultura",
  "Brasil",
  "Tecnologia",
  "Saúde",
  "Educação",
  "Lazer",
  "Eventos",
  "Eleições",
  "Trabalho",
  "Meio Ambiente",
  "Direitos Humanos",
  "MPSC",
];
const types = [
  "Texto",
  "Imagem",
  "Imagem + Texto",
  "Carrossel",
  "Vídeo",
  "Áudio",
  "Botão",
  "Anúncio",
];
const url = (s) =>
  /^https:\/\//i.test(s) || /^\/media\/[a-f0-9]+\.\w+$/.test(s) ? s : "";
const norm = (s) =>
    String(s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
  date = (n) =>
    new Date(n).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
  time = (n) =>
    new Date(n).toLocaleTimeString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
    });
const path = (p) =>
    "/post/" + p.id + "/" + norm(p.title).replace(/[^a-z0-9]+/g, "-"),
  cat = (c) => "/categoria/" + encodeURIComponent(c),
  urgent = (p) => p.urgent && Date.now() - p.date < 86400000;
async function api(action, data = {}) {
  let r = await fetch("/api/" + action, {
    method: "POST",
    headers: { "X-Vozes": "1" },
    body: data instanceof File ? data : JSON.stringify(data),
  });
  let j = await r.json();
  if (!r.ok) throw Error(j.error);
  return j;
}
async function send(a, b, next = refresh) {
  try {
    let j = await api(a, b);
    next(j);
  } catch (e) {
    alert(e.message);
  }
}
const values = (e) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
};
function Logo() {
  return (
    <a className="logo" href="/">
      VOZES
      <span>
        DA RESISTÊNCIA
        <br />E DA REVOLUÇÃO
      </span>
    </a>
  );
}
function WhatsAppFloat({ cfg }) {
  const number = (cfg.whatsapp_number || "5549991869696").replace(/\D/g, "");
  const message =
    cfg.whatsapp_message ||
    "Olá, Julio! Vim pelo site Vozes da Resistência e da Revolução e gostaria de falar com você.";
  return (
    <a
      className="whatsapp-float"
      href={"https://wa.me/" + number + "?text=" + encodeURIComponent(message)}
      target="_blank"
      rel="noreferrer"
      aria-label="Falar com Julio pelo WhatsApp"
    >
      WhatsApp
    </a>
  );
}
function Cover({ src, title }) {
  return /^demo[0-3]$/.test(src) || url(src) ? (
    <img
      className="cover"
      src={url(src) || "/" + src + ".jpg"}
      alt={title || ""}
    />
  ) : (
    <div className="cover empty">VOZES</div>
  );
}
function Head({ children }) {
  return <h2 className="head">{children}</h2>;
}
function Card({ p, mini = false }) {
  return (
    <a className={"card " + (mini ? "mini" : "")} href={path(p)}>
      <Cover src={p.cover} />
      <div>
        <b>
          {p.category} {p.type === "Opinião" ? " · Opinião" : ""}
        </b>
        <h3>{p.title}</h3>
        {!mini && <p>{p.summary}</p>}
        <small>
          {p.author} · {date(p.date)}
        </small>
      </div>
    </a>
  );
}
function Carousel({ items, render }) {
  let [i, set] = state(0);
  if (!items.length) return null;
  return (
    <div className="slider">
      {render(items[i % items.length])}
      {items.length > 1 && (
        <div className="controls">
          <button
            aria-label="Anterior"
            onClick={() => set((i + items.length - 1) % items.length)}
          >
            ‹
          </button>{" "}
          {i + 1} / {items.length}{" "}
          <button
            aria-label="Próximo"
            onClick={() => set((i + 1) % items.length)}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
function Hero({ items }) {
  return (
    <Carousel
      items={items}
      render={(p) => (
        <a href={path(p)} className="hero">
          <Cover src={p.cover} />
          <div>
            <b>
              {p.category} &nbsp; / &nbsp; {p.type}
            </b>
            <h1>{p.title}</h1>
            <p>{p.summary}</p>
            <small>
              {p.author} · {date(p.date)}
            </small>
          </div>
        </a>
      )}
    />
  );
}
function List({ items, filters = false }) {
  let [sort, S] = state("recentes"),
    [count, C] = state(6),
    list = [...items];
  if (sort === "antigas") list.reverse();
  if (sort === "alfabética")
    list.sort((a, b) => a.title.localeCompare(b.title));
  return (
    <>
      {filters && (
        <div className="row">
          <span>{items.length} publicação(ões)</span>
          <select value={sort} onChange={(e) => S(e.target.value)}>
            <option>recentes</option>
            <option>antigas</option>
            <option>alfabética</option>
          </select>
        </div>
      )}
      <div className="grid">
        {list.slice(0, count).map((p) => (
          <Card key={p.id} p={p} />
        ))}
      </div>
      {!list.length && <p>Nenhuma publicação disponível.</p>}
      {count < list.length && (
        <button onClick={() => C(count + 6)}>Carregar mais</button>
      )}
    </>
  );
}
function Message({ kind, pid }) {
  let news = kind === "Newsletter",
    [ok, O] = state(false);
  return ok ? (
    <p role="status">
      {news
        ? "Inscrição registrada."
        : pid
          ? "Comentário enviado para moderação."
          : "Mensagem enviada à redação."}
    </p>
  ) : (
    <form
      className="box"
      onSubmit={(e) =>
        send("message", { ...values(e), kind, pid }, () => O(true))
      }
    >
      <h3>
        {news
          ? "Receba as notícias por e-mail"
          : pid
            ? "Deixe seu comentário"
            : "Fale com a redação"}
      </h3>
      {!news && <input name="name" placeholder="Nome" required />}
      <input name="email" placeholder="Seu e-mail" type="email" required />
      {!news && (
        <textarea
          required
          name="text"
          placeholder={pid ? "Comentário" : "Mensagem"}
          maxLength={2000}
        />
      )}
      <label>
        <input type="checkbox" required /> Concordo com a{" "}
        <a href="/privacidade">política de privacidade</a>.
      </label>
      <button>{news ? "Inscrever-se" : "Enviar"}</button>
    </form>
  );
}
function Inline({ s }) {
  return s
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https:\/\/[^)]+\))/g)
    .map((t, i) =>
      t.startsWith("**") ? (
        <strong key={i}>{t.slice(2, -2)}</strong>
      ) : t.startsWith("*") ? (
        <em key={i}>{t.slice(1, -1)}</em>
      ) : t.startsWith("[") && t.includes("](https://") ? (
        <a key={i} href={url(t.split("](")[1].slice(0, -1))}>
          {t.slice(1, t.indexOf("]"))}
        </a>
      ) : (
        t
      ),
    );
}
function Blocks({ blocks }) {
  return (
    <div className="prose">
      {blocks.map(({ type, text, url: src }, i) => {
        let link = url(src),
          yt = src.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
        return (
          <section key={i}>
            {type === "Texto" ? (
              text.split("\n").map((s, j) => {
                let T = s.startsWith("### ")
                  ? "h3"
                  : s.startsWith("## ")
                    ? "h2"
                    : s.startsWith("- ")
                      ? "li"
                      : "p";
                return (
                  <T key={j}>
                    <Inline s={s.replace(/^(### |## |- )/, "")} />
                  </T>
                );
              })
            ) : type === "Botão" ? (
              <a className="btn" href={link}>
                {text}
              </a>
            ) : (
              <>
                {type === "Carrossel" ? (
                  <Carousel
                    items={src
                      .split("\n")
                      .map((x) => url(x.trim()))
                      .filter(Boolean)}
                    render={(s) => <img src={s} alt={text} />}
                  />
                ) : type === "Vídeo" ? (
                  yt ? (
                    <iframe
                      title={text || "Vídeo"}
                      src={"https://www.youtube-nocookie.com/embed/" + yt[1]}
                      allowFullScreen
                    />
                  ) : (
                    <video controls src={link || undefined} />
                  )
                ) : type === "Áudio" ? (
                  <audio controls src={link || undefined} />
                ) : link ? (
                  <img src={link} alt={text} />
                ) : null}
                {type === "Anúncio" && <b>Publicidade</b>}
                <p>{text}</p>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
function Article({ p, site }) {
  let href = encodeURIComponent(location.href);
  return (
    <article>
      {p.sample === 1 && <b>DEMONSTRAÇÃO</b>}
      <p>
        <b>
          {p.category} / {p.type}
        </b>
      </p>
      <h1>{p.title}</h1>
      <p className="lead">{p.summary}</p>
      <a href={"/autor/" + p.uid}>{p.author}</a> · {date(p.date)} às{" "}
      {time(p.date)}
      <br />
      {site && (
        <div className="row">
          <a href={"https://wa.me/?text=" + href}>WhatsApp ↗</a>
          <a href={"https://www.facebook.com/sharer/sharer.php?u=" + href}>
            Facebook ↗
          </a>
          <button
            onClick={() =>
              navigator.clipboard
                ?.writeText(location.href)
                .then(() => alert("Link copiado")) ||
              prompt("Link", location.href)
            }
          >
            Copiar link
          </button>
        </div>
      )}
      {p.cover && <Cover src={p.cover} />}
      <Blocks blocks={p.blocks} />
      <p>{p.tags}</p>
      {site && (
        <>
          <Head>Comentários</Head>
          {site.comments
            .filter((c) => c.pid === p.id)
            .map((c) => (
              <p key={c.id}>
                <strong>{c.name}</strong> · {c.text}
              </p>
            ))}
          <Message kind="Comentário" pid={p.id} />
          <Head>Matérias relacionadas</Head>
          <List
            items={site.posts
              .filter((x) => x.id !== p.id)
              .sort(
                (a, b) =>
                  Number(b.category === p.category) -
                  Number(a.category === p.category),
              )
              .slice(0, 3)}
          />
        </>
      )}
    </article>
  );
}
function Poll({ cfg, votes }) {
  let [done, D] = state(false);
  return (
    cfg.poll && (
      <div className="box">
        <b>ENQUETE</b>
        <h3>{cfg.poll}</h3>
        {[cfg.a, cfg.b, cfg.c].filter(Boolean).map((s) => (
          <button
            key={s}
            onClick={() =>
              send("vote", { answer: s }, async () =>
                D((await api("site")).votes),
              )
            }
            disabled={!!done}
          >
            {s} {done && " · " + (done.find((v) => v.answer === s)?.n || 0)}
          </button>
        ))}
      </div>
    )
  );
}
function Site({ site }) {
  let { posts, cfg, authors, adverts = [] } = site,
    news = posts.filter((p) => p.type === "Notícia"),
    opinions = posts.filter((p) => p.type === "Opinião"),
    hot = posts.filter(urgent),
    feat = posts.filter((p) => p.featured),
    author = authors.find((x) => x.id == arg),
    p = posts.find((x) => x.id == arg),
    [search, F] = state(false);
  useEffect(() => {
    if (adverts[0])
      api("advert_metric", { id: adverts[0].id, kind: "view" }).catch((e) =>
        console.error(e),
      );
  }, [adverts[0]?.id]);
  let ad =
    adverts[0] ? (
      <a
        className="ad"
        href={url(adverts[0].link) || "/contato"}
        onClick={() =>
          api("advert_metric", { id: adverts[0].id, kind: "click" }).catch(
            (e) => console.error(e),
          )
        }
      >
        <small>PUBLICIDADE</small>
        <img src={adverts[0].banner} alt={adverts[0].name} />
        {adverts[0].name}
      </a>
    ) : cfg.ad || url(cfg.banner) ? (
      <a className="ad" href={url(cfg.link) || "/contato"}>
        <small>PUBLICIDADE</small>
        {url(cfg.banner) && <img src={cfg.banner} alt="Publicidade" />}
        {cfg.ad}
      </a>
    ) : (
      <a className="ad" href="/contato">
        Anuncie no Vozes ↗
      </a>
    );
  let options = {
    opiniao: ["Artigos de opinião", opinions],
    eleicoes: [
      "Eleições",
      posts.filter(
        (p) => p.category === "Eleições" || norm(p.tags).includes("eleicoes"),
      ),
    ],
    brasil: ["Brasil", posts.filter((p) => p.category === "Brasil")],
    urgentes: ["Plantão urgente", hot],
    autor: [
      author?.name || p?.author || "Arquivo do autor",
      posts.filter((p) => p.uid == arg),
    ],
    categoria: [
      arg ? decode(arg) : "Todas as categorias",
      posts.filter((p) => !arg || p.category === decode(arg)),
    ],
    busca: [
      "Busca por “" + q + "”",
      posts.filter((p) =>
        norm(
          [p.title, p.summary, p.author, p.tags, p.category].join(" "),
        ).includes(norm(q)),
      ),
    ],
  };
  let page = Object.hasOwn(options, route) ? options[route] : null,
    legal = {
      sobre: [
        "Sobre o Vozes",
        cfg.about ||
          "Vozes da Resistência e da Revolução é um portal independente de notícias e opinião com foco no Brasil.",
      ],
      privacidade: [
        "Política de privacidade",
        cfg.privacy ||
          "Guardamos o nome, o e-mail e o conteúdo enviados nos formulários. Somente o nome e o texto dos comentários aprovados são exibidos publicamente. A newsletter guarda seu e-mail. Enquetes usam um identificador derivado do endereço de rede. Para solicitar remoção, fale com a redação.",
      ],
      termos: [
        "Termos de uso",
        cfg.terms ||
          "Respeite a autoria dos textos e as pessoas que participam do debate. Comentários passam por moderação. Artigos de opinião expressam a visão dos autores.",
      ],
    }[route];
  const inst = (
    <>
      <a href="/sobre">Sobre nós</a>
      <a href="/contato">Contato</a>
      <a href="/anuncios">Anuncie</a>
      <a href="/privacidade">Privacidade</a>
      <a href="/termos">Termos de uso</a>
    </>
  );
  return (
    <>
      <header>
        <div className="top">
          <div className="wrap row">
            {new Date().toLocaleDateString("pt-BR", {
              dateStyle: "full",
              timeZone: "America/Sao_Paulo",
            })}
            <a href="/contato">Envie sua pauta ↗</a>
          </div>
        </div>
        <div className="wrap row mast">
          <Logo />
          <button className="find" onClick={() => F(!search)}>
            ⌕ Buscar
          </button>
        </div>
        <nav>
          <div className="wrap row">
            {[
              ["", "Início"],
              ["opiniao", "Opinião"],
              ["eleicoes", "Eleições"],
              ["brasil", "Brasil"],
              ["categoria", "Categorias"],
              ["colunistas", "Colunistas"],
              ["urgentes", "Urgentes"],
            ].map(([r, n]) => (
              <a className={r === route ? "on" : ""} key={r} href={"/" + r}>
                {n}
              </a>
            ))}
            <details>
              <summary>Institucional</summary>
              <div>{inst}</div>
            </details>
          </div>
        </nav>
        {search && (
          <form className="wrap row" action="/busca">
            <input
              autoFocus
              name="q"
              placeholder="Buscar notícias..."
              required
            />
            <button>Pesquisar</button>
          </form>
        )}
        {hot.length > 0 && (
          <div className="urgent">
            <div className="wrap row">
              <a href="/urgentes">● URGENTE</a>
              <a href={path(hot[0])}>{hot[0].title}</a>
            </div>
          </div>
        )}
      </header>
      <main className="wrap">
        {posts.some((x) => x.sample === 1) && (
          <small>EDIÇÃO DE DEMONSTRAÇÃO · Conteúdo ilustrativo</small>
        )}
        {url(cfg.banner) && !route && ad}
        <div className="layout">
          <div>
            {!route ? (
              <>
                {posts.length ? (
                  <Hero items={feat.length ? feat : posts.slice(0, 5)} />
                ) : (
                  <div className="welcome">
                    <b>JORNALISMO INDEPENDENTE</b>
                    <h1>Vozes da Resistência e da Revolução</h1>
                    <p>Em breve, notícias e opiniões de todo o Brasil.</p>
                  </div>
                )}
                <Head>Últimas notícias</Head>
                <List items={news.slice(0, 3)} />
                {news.length > 3 && (
                  <>
                    <Head>Mais notícias</Head>
                    <List items={news.slice(3)} />
                  </>
                )}
                <Head>Artigos de opinião</Head>
                <List items={opinions} />
              </>
            ) : page ? (
              <>
                <h1>{page[0]}</h1>
                {route === "autor" && <p>{author?.bio}</p>}
                {route === "categoria" && (
                  <div className="chips desk-menu">
                    {cats.map((c) => (
                      <a key={c} href={cat(c)}>
                        {c} ({posts.filter((p) => p.category === c).length})
                      </a>
                    ))}
                  </div>
                )}
                <List items={page[1]} filters />
              </>
            ) : route === "post" && p ? (
              <Article site={site} p={p} />
            ) : route === "colunistas" ? (
              <>
                <Head>Colunistas</Head>
                {authors.map((x) => (
                  <a key={x.id} className="box" href={"/autor/" + x.id}>
                    <h3>{x.name} ↗</h3>
                    {x.bio}
                  </a>
                ))}
              </>
            ) : Array.isArray(legal) ? (
              <>
                <h1>{legal[0]}</h1>
                <p className="prose">{legal[1]}</p>
              </>
            ) : route === "contato" ? (
              <>
                <h1>Contato</h1>
                {cfg.email}
                <Message kind="Contato" />
              </>
            ) : route === "anuncios" ? (
              <>
                <h1>Nossos parceiros</h1>
                {ad}
                <a href="/contato">Solicitar espaço publicitário</a>
              </>
            ) : (
              <h1>Página indisponível</h1>
            )}
          </div>
          <aside>
            {posts.length > 0 && (
              <>
                <Head>Mais lidas</Head>
                {[...posts]
                  .sort((a, b) => b.views - a.views)
                  .slice(0, 5)
                  .map((p, i) => (
                    <a key={p.id} className="rank" href={path(p)}>
                      <em>0{i + 1}</em>
                      <strong>{p.title}</strong>
                    </a>
                  ))}
              </>
            )}
            <Poll {...site} />
            {ad}
            {url(cfg.community) && (
              <a className="btn" href={cfg.community}>
                Comunidade no WhatsApp ↗
              </a>
            )}
            <Message kind="Newsletter" />
          </aside>
        </div>
      </main>
      <WhatsAppFloat cfg={cfg} />
      <footer>
        <div className="wrap">
          <Logo />
          <div className="row">
            {inst}
            {["instagram", "facebook", "whatsapp"].map(
              (k) =>
                url(cfg[k]) && (
                  <a key={k} href={cfg[k]}>
                    {k} ↗
                  </a>
                ),
            )}
          </div>
          <a className="admin-link" href="/ceo">
            Área Administrativa
          </a>{" "}
          © {new Date().getFullYear()} Vozes da Resistência e da Revolução ·{" "}
          {cfg.footer}
        </div>
      </footer>
    </>
  );
}
function Field({
  name,
  label,
  type = "text",
  value = "",
  required = false,
  ...rest
}) {
  let T = type === "area" ? "textarea" : "input";
  return (
    <label>
      {label}
      <T
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        {...rest}
      />
    </label>
  );
}
function PasswordField({
  label = "Senha · 11 a 128 caracteres",
  name = "password",
  required = true,
}) {
  let [show, S] = state(false);
  return (
    <div className="password-field">
      <Field
        label={label}
        name={name}
        type={show ? "text" : "password"}
        minLength={11}
        maxLength={128}
        required={required}
      />
      <button type="button" className="alt" onClick={() => S(!show)}>
        {show ? "Ocultar senha" : "Mostrar senha"}
      </button>
    </div>
  );
}
function Login({ setup }) {
  let init = route === "instalar",
    boss = route === "ceo",
    [recover, R] = state(false),
    [factor, F] = state(false),
    [pending, P] = state(null);
  if (recover)
    return (
      <div className="login">
        <form
          className="box"
          onSubmit={(e) =>
            send("recover", values(e), () => {
              alert("Senha do CEO redefinida.");
              R(false);
            })
          }
        >
          <Logo />
          <h2>Recuperar acesso do CEO</h2>
          <Field label="E-mail do CEO" name="login" required />
          <Field label="Código de recuperação" name="key" required />
          <PasswordField label="Nova senha" />
          <button>Redefinir senha</button>
          <button type="button" className="alt" onClick={() => R(false)}>
            Voltar
          </button>
        </form>
      </div>
    );
  if (factor)
    return (
      <div className="login">
        <form
          className="box"
          onSubmit={(e) =>
            send("login", { ...pending, code: values(e).code }, (j) =>
              go(j.role === "ceo" ? "/ceo" : "/painel"),
            )
          }
        >
          <Logo />
          <h2>Autenticação em dois fatores</h2>
          <Field label="Código de 6 dígitos" name="code" required />
          <button>Confirmar</button>
        </form>
      </div>
    );
  return (
    <div className="login">
      <form
        className="box"
        onSubmit={(e) => {
          let b = values(e);
          send(
            init ? "setup" : "login",
            { ...b, role: boss ? "ceo" : "colunista" },
            (j) => {
              if (j.requires_2fa) {
                P({ ...b, role: boss ? "ceo" : "colunista" });
                F(true);
              } else go(j.role === "ceo" ? "/ceo" : "/painel");
            },
          );
        }}
      >
        <Logo />
        <h2>
          {init
            ? "Criar acesso exclusivo do CEO"
            : boss
              ? "Acesso do CEO"
              : "Acesso do colunista"}
        </h2>
        {setup && !init ? (
          <a href="/instalar">Configurar primeiro acesso do CEO →</a>
        ) : init && !setup ? (
          <a href="/ceo">CEO já configurado. Entrar →</a>
        ) : (
          <>
            {init && (
              <>
                <Field label="Código exibido no terminal" name="key" required />
                <Field label="Nome público" name="name" required />
              </>
            )}
            <Field label="Usuário ou e-mail" name="login" required />
            <PasswordField />
            <button>{init ? "Criar conta CEO" : "Entrar"}</button>
            {boss && (
              <button type="button" className="alt" onClick={() => R(true)}>
                Esqueci minha senha
              </button>
            )}
          </>
        )}
        <a href="/">← Voltar ao portal</a>
      </form>
    </div>
  );
}
function Account({ x = {}, cancel }) {
  return (
    <form
      className="box"
      onSubmit={(e) => send("user", { ...values(e), id: x.id })}
    >
      <h2>{x.id ? "Editar colunista" : "Criar colunista"}</h2>
      <Field name="full_name" label="Nome completo" value={x.full_name || x.name} required />
      <Field name="public_name" label="Nome público" value={x.public_name || x.name} required />
      <Field name="email" label="E-mail" type="email" value={x.email || x.login} required />
      <Field name="login" label="Nome de usuário" value={x.login} required />
      <PasswordField
        label={
          x.id
            ? "Nova senha (deixe vazio para manter)"
            : "Senha inicial · mínimo de 11 caracteres"
        }
        required={!x.id}
      />
      <Field name="bio" type="area" label="Biografia" value={x.bio} />
      <Field name="photo" label="Fotografia de perfil · URL HTTPS" value={x.photo} />
      <div className="row">
        <Field name="city" label="Cidade" value={x.city} />
        <Field name="state" label="Estado (UF)" value={x.state} />
      </div>
      <Field name="social" type="area" label="Redes sociais · uma por linha" value={x.social} />
      <Field
        name="weekly_limit"
        type="number"
        label="Novas publicações por semana · 0 para ilimitadas"
        min="0"
        max="999"
        value={x.weekly_limit ?? x.quota ?? 3}
        required
      />
      <Field name="monthly_limit" type="number" label="Limite mensal" min="0" max="999" value={x.monthly_limit ?? 0} required />
      <Field name="monthly_fee" type="number" label="Mensalidade (R$)" min="0" step="0.01" value={(x.monthly_fee || 0) / 100} required />
      <Field name="due_day" type="number" label="Dia de vencimento" min="1" max="28" value={x.due_day ?? 10} required />
      <label>
        Situação financeira
        <select name="financial_status" defaultValue={x.financial_status || "em dia"}>
          <option>em dia</option>
          <option>pendente</option>
          <option>atrasado</option>
        </select>
      </label>
      <label>
        Status da conta
        <select name="status" defaultValue={x.status || "ativo"}>
          <option>ativo</option>
          <option>suspenso</option>
          <option>arquivado</option>
        </select>
      </label>
      <label><input type="checkbox" name="active" defaultChecked={x.id ? x.active : true} /> Conta ativa</label>
      <label><input type="checkbox" name="can_publish" defaultChecked={x.id ? x.can_publish : true} /> Publicação direta</label>
      <label><input type="checkbox" name="can_schedule" defaultChecked={x.id ? x.can_schedule : true} /> Agendamento</label>
      <label><input type="checkbox" name="requires_review" defaultChecked={!!x.requires_review} /> Exigir aprovação editorial</label>
      <button>Salvar credenciais</button>
      <button type="button" className="alt" onClick={cancel}>
        Cancelar
      </button>
    </form>
  );
}
function Config({ cfg }) {
  return (
    <>
      <form className="box" onSubmit={(e) => send("config", values(e))}>
        <h2>Configurar portal</h2>
        {Object.entries({
          about: "Sobre nós",
          privacy: "Privacidade",
          terms: "Termos de uso",
          footer: "Rodapé",
          email: "Contato da redação",
          whatsapp: "WhatsApp",
          whatsapp_number: "Número do WhatsApp (somente dígitos)",
          whatsapp_message: "Mensagem automática do WhatsApp",
          community: "Comunidade do WhatsApp",
          instagram: "Instagram",
          facebook: "Facebook",
          ad: "Chamada publicitária",
          link: "Destino do anúncio",
          banner: "Imagem do banner",
          poll: "Pergunta da enquete",
          a: "Resposta A",
          b: "Resposta B",
          c: "Resposta C (opcional)",
        }).map(([k, v]) => (
          <Field
            key={k}
            name={k}
            label={v}
            type={
              ["about", "privacy", "terms"].includes(k)
                ? "area"
                : [
                      "whatsapp",
                      "community",
                      "instagram",
                      "facebook",
                      "link",
                      "banner",
                    ].includes(k)
                  ? "url"
                  : "text"
            }
            placeholder={
              [
                "whatsapp",
                "community",
                "instagram",
                "facebook",
                "link",
                "banner",
              ].includes(k)
                ? "https://…"
                : ""
            }
            value={cfg[k]}
          />
        ))}
        <button>Salvar configuração</button>
      </form>
      <div className="box">
        <h2>Conteúdo de demonstração</h2>
        <p>
          Os exemplos ficam visíveis no portal. Esta ação substitui ou remove
          todos os exemplos, inclusive aqueles editados. As suas matérias são
          mantidas.
        </p>
        {[true, false].map((add) => (
          <button
            key={String(add)}
            onClick={() =>
              confirm("Confirmar alteração dos exemplos públicos?") &&
              send("demo", { add })
            }
          >
            {add ? "Carregar exemplos" : "Remover exemplos"}
          </button>
        ))}
      </div>
    </>
  );
}
function Upload({ done }) {
  return (
    <label>
      Enviar imagem · até 5 MB
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          let f = e.target.files[0];
          if (f) send("upload", f, (j) => done(j.url));
        }}
      />
    </label>
  );
}
function Editor({ initial, back, me }) {
  let [p, P] = state({
      title: "",
      summary: "",
      type: "Notícia",
      category: "",
      cover: "",
      blocks: [],
      ...initial,
    }),
    [preview, V] = state(false);
  let edit = (o) => P({ ...p, ...o }),
    field = (k, label, maxLength = 1500, T = "input") => (
      <label>
        {label}{" "}
        {maxLength <= 100 && (
          <small>
            {(p[k] || "").length}/{maxLength}
          </small>
        )}
        <T
          maxLength={maxLength}
          value={p[k] || ""}
          onChange={(e) => edit({ [k]: e.target.value })}
        />
      </label>
    );
  function block(i, changes) {
    let blocks = p.blocks.slice();
    blocks[i] = { ...blocks[i], ...changes };
    edit({ blocks });
  }
  function move(i, n) {
    let blocks = p.blocks.slice();
    let x = blocks.splice(i, 1)[0];
    if (n !== null) blocks.splice(i + n, 0, x);
    edit({ blocks });
  }
  function save(status) {
    if (!p.title.trim()) return alert("Informe um título.");
    send("save", { ...p, status });
  }
  return (
    <>
      <div className="row stick">
        <button
          className="alt"
          onClick={() => confirm("Sair sem salvar?") && back()}
        >
          Voltar
        </button>
        <button className="alt" onClick={() => V(!preview)}>
          {preview ? "Editar" : "Visualizar"}
        </button>
        <button
          onClick={() => {
            if (
              p.status !== "Publicado" ||
              confirm("Retirar a publicação do ar e salvar rascunho?")
            )
              save("Rascunho");
          }}
        >
          Salvar rascunho
        </button>
        {me.role === "colunista" && (
          <button onClick={() => save("Aguardando revisão")}>
            Enviar para revisão
          </button>
        )}
        {p.date > Date.now() && (
          <button onClick={() => save("Agendado")}>Agendar publicação</button>
        )}
        <button onClick={() => save("Publicado")}>
          {p.status === "Publicado" ? "Atualizar publicação" : "Publicar"}
        </button>
      </div>
      {preview ? (
        <Article
          p={{ ...p, author: p.author || me.name, date: p.date || Date.now() }}
        />
      ) : (
        <>
          <div className="box">
            <h2>{p.id ? "Editar matéria" : "Nova matéria"}</h2>
            {field("title", "Título *", 85)}
            {field("subtitle", "Subtítulo", 160)}
            {field("summary", "Resumo *", 100, "textarea")}
            <label>
              Categoria
              <select
                value={p.category}
                onChange={(e) => edit({ category: e.target.value })}
              >
                <option value="">Selecione</option>
                {cats.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Tipo
              <select
                value={p.type}
                onChange={(e) => edit({ type: e.target.value })}
              >
                <option>Notícia</option>
                <option>Opinião</option>
              </select>
            </label>
            Autor · {p.author || me.name}
            {field("tags", "Tags separadas por vírgula", 400)}
            {field("cover", "Capa · URL HTTPS ou envio de arquivo")}
            <Upload done={(cover) => edit({ cover })} />
            {p.cover && <Cover src={p.cover} />}
            {field("photo_credit", "Créditos da fotografia", 300)}
            {field("photo_caption", "Legenda da fotografia", 300)}
          </div>
          <Head>Editor de conteúdo</Head>
          {p.blocks.map((x, i) => (
            <div className="box" key={i}>
              <div className="row">
                <b>
                  {i + 1} · {x.type}
                </b>
                <button disabled={!i} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  disabled={i === p.blocks.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button onClick={() => edit({ blocks: [...p.blocks, x] })}>
                  Duplicar
                </button>
                <button onClick={() => move(i, null)}>Remover</button>
              </div>
              {x.type !== "Texto" && (
                <textarea
                  placeholder={
                    x.type === "Carrossel"
                      ? "Uma URL HTTPS por linha"
                      : "URL HTTPS do arquivo ou destino"
                  }
                  value={x.url}
                  onChange={(e) => block(i, { url: e.target.value })}
                />
              )}
              {["Imagem", "Imagem + Texto", "Anúncio", "Carrossel"].includes(
                x.type,
              ) && (
                <Upload
                  done={(s) =>
                    block(i, {
                      url:
                        x.type === "Carrossel" && x.url ? x.url + "\n" + s : s,
                    })
                  }
                />
              )}
              {x.type === "Texto" && (
                <div className="tools">
                  {[
                    "## Título",
                    "### Subtítulo",
                    "**Negrito**",
                    "*Itálico*",
                    "- Item",
                    "[Link](https://exemplo.com)",
                  ].map((s) => (
                    <button
                      key={s}
                      onClick={() => block(i, { text: x.text + "\n" + s })}
                    >
                      {s.split("(")[0]}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                rows={x.type === "Texto" ? 10 : 3}
                placeholder="Conteúdo, legenda ou nome do botão"
                value={x.text}
                onChange={(e) => block(i, { text: e.target.value })}
              />
            </div>
          ))}
          <div className="chips">
            {types.map((type) => (
              <button
                key={type}
                onClick={() =>
                  edit({ blocks: [...p.blocks, { type, text: "", url: "" }] })
                }
              >
                + {type}
              </button>
            ))}
          </div>
          <div className="box">
            <h3>SEO e publicação</h3>
            {p.review_note && (
              <p role="alert">
                <b>Observação editorial:</b> {p.review_note}
              </p>
            )}
            {field("seo", "Título para buscadores (opcional)", 100)}
            {field("description", "Descrição (usa o resumo se vazia)", 180)}
            <label>
              Data e hora local · em branco para agora
              <input
                type="datetime-local"
                value={
                  p.date
                    ? new Date(
                        p.date - new Date(p.date).getTimezoneOffset() * 60000,
                      )
                        .toISOString()
                        .slice(0, 16)
                    : ""
                }
                onChange={(e) =>
                  edit({ date: Date.parse(e.target.value) || null })
                }
              />
            </label>
            {[
              ["featured", "Destacar na capa"],
              ["urgent", "Urgente por 24 horas após a data de publicação"],
            ].map(([k, v]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!!p[k]}
                  onChange={(e) => edit({ [k]: e.target.checked })}
                />{" "}
                {v}
              </label>
            ))}
          </div>
        </>
      )}
    </>
  );
}
function AdminTools({ tab, d, edit }) {
  const { posts, users, messages, cfg, stats, finances, adverts, media, activity, me } = d;
  const [twoFactor, T] = state(null);
  if (tab === "Visão geral" || tab === "Estatísticas")
    return (
      <>
        <h2>{tab}</h2>
        <div className="grid">
          {[
            [stats.total, "Total de matérias"],
            [stats.published, "Publicadas"],
            [stats.drafts, "Rascunhos"],
            [stats.scheduled, "Agendadas"],
            [stats.active, "Colunistas ativos"],
            [stats.suspended, "Colunistas suspensos"],
            [stats.views, "Visualizações"],
            [stats.revenue / 100, "Receita registrada (R$)"],
            [stats.pending, "Mensalidades pendentes"],
          ].map(([n, t]) => (
            <div className="box" key={t}><b>{t}</b><h2>{n}</h2></div>
          ))}
        </div>
        <Head>Matérias mais acessadas</Head>
        {[...posts].sort((a,b)=>b.views-a.views).slice(0,10).map((p)=>(
          <div className="box" key={p.id}><b>{p.views} visualizações</b><h3>{p.title}</h3></div>
        ))}
      </>
    );
  if (tab === "Financeiro")
    return (
      <>
        <h2>Financeiro</h2>
        <form className="box" onSubmit={(e)=>{
          const v=values(e);
          v.date=Date.parse(v.date)||Date.now();
          send("finance",{...v,action:"add"});
        }}>
          <Field name="description" label="Descrição" required />
          <label>Tipo<select name="kind"><option value="income">Receita</option><option value="expense">Despesa</option></select></label>
          <Field name="amount" label="Valor (R$)" type="number" step="0.01" min="0" required />
          <Field name="reference" label="Referência" />
          <Field name="date" label="Data" type="datetime-local" />
          <label>Colunista<select name="uid"><option value="0">Geral</option>{users.filter(x=>x.role==="colunista").map(x=><option key={x.id} value={x.id}>{x.public_name||x.name}</option>)}</select></label>
          <button>Registrar</button>
        </form>
        {finances.map((f)=>(
          <div className="box" key={f.id}>
            <b>{f.type} · R$ {(f.amount/100).toFixed(2)}</b>
            <p>{f.description} · {date(f.date)} · {f.reference}</p>
            <button onClick={()=>confirm("Excluir registro?")&&send("finance",{action:"delete",id:f.id})}>Excluir</button>
          </div>
        ))}
      </>
    );
  if (tab === "Anunciantes")
    return (
      <>
        <h2>Anunciantes e publicidade</h2>
        <form className="box" onSubmit={(e)=>{
          const v=values(e);
          v.start_at=Date.parse(v.start_at)||Date.now();
          v.end_at=Date.parse(v.end_at)||Date.now()+86400000;
          send("advert",v);
        }}>
          <Field name="name" label="Empresa" required />
          <Field name="link" label="Link de destino" type="url" required />
          <Field name="banner" label="Banner · URL HTTPS" type="url" required />
          <label>Posição<select name="position"><option>Topo</option><option>Lateral</option><option>Rodapé</option></select></label>
          <Field name="start_at" label="Início" type="datetime-local" required />
          <Field name="end_at" label="Encerramento" type="datetime-local" required />
          <Field name="amount" label="Valor contratado (R$)" type="number" step="0.01" min="0" required />
          <label><input type="checkbox" name="active" defaultChecked /> Ativo</label>
          <button>Cadastrar anúncio</button>
        </form>
        {adverts.map((a)=>(
          <div className="box" key={a.id}>
            <h3>{a.name}</h3>
            <p>{a.position} · {a.views} visualizações · {a.clicks} cliques · R$ {(a.amount/100).toFixed(2)}</p>
            <p>{date(a.start_at)} até {date(a.end_at)}</p>
          </div>
        ))}
      </>
    );
  if (tab === "Biblioteca")
    return (
      <>
        <h2>Biblioteca de imagens</h2>
        {media.map((m)=><div className="box" key={m.id}><img className="cover" src={m.url} alt={m.name}/><small>{m.url} · {Math.round(m.size/1024)} KB</small></div>)}
      </>
    );
  if (tab === "Histórico")
    return (
      <>
        <h2>Histórico de atividades</h2>
        {activity.map((x)=><div className="box" key={x.id}><b>{x.action}</b><p>{x.detail} · {date(x.at)} às {time(x.at)}</p></div>)}
      </>
    );
  if (tab === "Backup")
    return (
      <>
        <h2>Backup e restauração</h2>
        <button onClick={async()=>{const j=await api("backup");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(j,null,2)],{type:"application/json"}));a.download="vozes-backup-"+new Date().toISOString().slice(0,10)+".json";a.click();URL.revokeObjectURL(a.href);}}>Baixar backup completo</button>
        <label>Restaurar backup JSON<input type="file" accept="application/json" onChange={(e)=>{const f=e.target.files[0];if(f){const r=new FileReader();r.onload=()=>{try{send("restore",{data:JSON.parse(r.result).data})}catch{alert("Backup inválido.")}};r.readAsText(f)}}}/></label>
      </>
    );
  if (tab === "Segurança")
    return (
      <>
        <h2>Segurança</h2>
        <div className="box"><b>Status aplicado</b><p>Senhas com hash scrypt, cookies HttpOnly/SameSite, expiração de sessão, CSRF por origem, limite de tentativas, validação de uploads e permissões no servidor.</p></div>
        <div className="box">
          <b>Autenticação em dois fatores</b>
          {me.totp_enabled ? (
            <form onSubmit={(e)=>send("totp",{action:"disable",password:values(e).password},()=>T(null))}>
              <PasswordField label="Senha atual" />
              <button>Desativar 2FA</button>
            </form>
          ) : twoFactor ? (
            <form onSubmit={(e)=>send("totp",{action:"enable",secret:twoFactor,code:values(e).code})}>
              <p>Cadastre esta chave em seu aplicativo autenticador: <code>{twoFactor}</code></p>
              <Field name="code" label="Código de 6 dígitos" required />
              <button>Ativar 2FA</button>
            </form>
          ) : (
            <button onClick={()=>send("totp",{action:"setup"},(j)=>T(j.secret))}>Configurar 2FA</button>
          )}
        </div>
      </>
    );
  if (tab === "Categorias")
    return (
      <>
        <h2>Categorias</h2>
        {cats.map((c)=><div className="box" key={c}><b>{c}</b><p>{posts.filter(p=>p.category===c).length} matérias</p></div>)}
      </>
    );
  if (["Destaques","Notícias urgentes"].includes(tab))
    return (
      <>
        <h2>{tab}</h2>
        {posts.filter(p=>tab==="Destaques"?p.featured:p.urgent).map(p=><div className="box" key={p.id}><h3>{p.title}</h3><button onClick={()=>edit(p)}>Editar</button></div>)}
      </>
    );
  if (["Comentários","Newsletter","Mensagens recebidas"].includes(tab)) {
    const kind = tab==="Comentários"?"Comentário":tab==="Newsletter"?"Newsletter":null;
    const list=messages.filter(m=>!kind||m.kind===kind);
    return (
      <>
        <h2>{tab}</h2>
        {list.map(m=><div className="box" key={m.id}><b>{m.kind}</b><p>{m.name} {m.email} · {m.text}</p>{m.kind==="Comentário"&&<button onClick={()=>send("moderate",{id:m.id,visible:!m.visible})}>{m.visible?"Ocultar":"Aprovar"}</button>}<button onClick={()=>send("moderate",{id:m.id,remove:true})}>Excluir</button></div>)}
      </>
    );
  }
  if (["Enquetes","Publicidade"].includes(tab))
    return <Config cfg={cfg}/>;
  return null;
}
function Desk({ d }) {
  let { me, posts, users, messages, cfg } = d,
    boss = me.role === "ceo",
    [tab, T] = state(boss ? "Visão geral" : "Matérias"),
    [current, C] = state(null),
    [term, Q] = state(""),
    [filter, F] = state("Todos"),
    [sort, S] = state("Mais recentes"),
    [page, N] = state(0),
    [dark, D] = state(false),
    [selected, B] = state([]);
  let list = posts.filter(
    (p) =>
      norm(p.title + " " + p.author).includes(norm(term)) &&
      (["Todos", p.status, p.type].includes(filter) ||
        (filter === "Agendadas" &&
          p.date > Date.now() &&
          p.status === "Publicado")),
  );
  if (sort === "Mais antigas") list.reverse();
  if (sort === "Título") list.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Status") list.sort((a, b) => a.status.localeCompare(b.status));
  const live = posts.filter(
      (p) => p.status === "Publicado" && p.date <= Date.now(),
    ),
    menu = boss
      ? [
          "Visão geral","Matérias","Nova matéria","Colunistas","Categorias",
          "Biblioteca","Notícias urgentes","Destaques","Comentários","Enquetes",
          "Publicidade","Anunciantes","Newsletter","Mensagens recebidas",
          "Financeiro","Estatísticas","Histórico","Configurações","Segurança",
          "Backup","Minha conta","Sair"
        ]
      : ["Matérias","Nova matéria","Minha conta","Sair"];
  return (
    <div className={"desk " + (dark ? "dark" : "")}>
      <div className="wrap">
        <div className="row">
          <Logo />
          <b>
            {boss ? "CEO" : "Colunista"} · {me.name}
          </b>
          <a href="/" target="_blank">
            Ver portal ↗
          </a>
          <button onClick={() => D(!dark)}>◐ Tema</button>
          <button onClick={() => send("logout", {}, () => go("/"))}>
            Sair
          </button>
        </div>
        {!current && (
          <div className="chips">
            {menu.map((t) => (
              <button
                key={t}
                className={tab === t ? "" : "alt"}
                onClick={() => {
                  if (t === "Nova matéria") {
                    C({});
                    T("Matérias");
                  } else if (t === "Sair")
                    send("logout", {}, () => go("/"));
                  else T(t);
                }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        <div className={"desk-content " + (current ? "wide" : "")}>
        {tab === "Matérias" ? (
          current ? (
            <Editor initial={current} back={() => C(null)} me={me} />
          ) : (
            <>
              <div className="grid">
                {[
                  [posts.length, "Matérias"],
                  [live.length, "No ar"],
                  [
                    posts.filter((p) => p.status === "Rascunho").length,
                    "Rascunhos",
                  ],
                  [posts.reduce((a, p) => a + p.views, 0), "Visualizações"],
                ].map(([n, t]) => (
                  <div className="box" key={t}>
                    <b>{t}</b>
                    <h2>{n}</h2>
                  </div>
                ))}
              </div>
              <div className="row">
                <h2>Gerenciar matérias</h2>
                <span>
                  Semana · {me.used} / {me.quota || "sem limite"}
                </span>
                <button onClick={() => C({})}>+ Nova matéria</button>
              </div>
              <div className="row">
                <input
                  placeholder="Buscar título ou autor"
                  onChange={(e) => {
                    Q(e.target.value);
                    N(0);
                  }}
                />
                {[
                  [
                    F,
                    [
                      "Todos",
                      "Publicado",
                      "Rascunho",
                      "Notícia",
                      "Opinião",
                      "Agendadas",
                    ],
                  ],
                  [S, ["Mais recentes", "Mais antigas", "Título", "Status"]],
                ].map(([f, opts]) => (
                  <select
                    key={opts[0]}
                    onChange={(e) => {
                      f(e.target.value);
                      N(0);
                    }}
                  >
                    {opts.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ))}
              </div>
              <div className="chips">
                <button
                  className="alt"
                  onClick={() => B(list.slice(page * 10, page * 10 + 10))}
                >
                  Selecionar página
                </button>
                {selected.length > 0 && (
                  <>
                    <button onClick={() => B([])}>Limpar seleção</button>
                    <button
                      onClick={async () => {
                        if (
                          !confirm(
                            "Retirar do ar " +
                              selected.length +
                              " matéria(s) selecionada(s)?",
                          )
                        )
                          return;
                        try {
                          for (let p of selected)
                            await api("save", { ...p, status: "Rascunho" });
                        } catch (e) {
                          alert(e.message);
                        }
                        refresh();
                      }}
                    >
                      Mover para rascunhos ({selected.length})
                    </button>
                  </>
                )}
                </div>
              {list.slice(page * 10, page * 10 + 10).map((p) => (
                <div key={p.id} className="box">
                  <b>
                    <input
                      type="checkbox"
                      aria-label={"Selecionar " + p.title}
                      checked={selected.includes(p)}
                      onChange={(e) =>
                        B(
                          e.target.checked
                            ? [...selected, p]
                            : selected.filter((x) => x !== p),
                        )
                      }
                    />{" "}
                    {p.status === "Publicado" && p.date > Date.now()
                      ? "Agendada"
                      : p.status}{" "}
                    · {p.category} · {p.type} {p.sample ? "· Exemplo" : ""}
                  </b>
                  <h3>{p.title}</h3>
                  <small>
                    {p.author} · {date(p.date)} · {p.views} visualizações
                  </small>
                  <div className="chips">
                    <button onClick={() => C(p)}>Editar</button>
                    {live.includes(p) && (
                      <a target="_blank" href={path(p)}>
                        Visualizar
                      </a>
                    )}
                    {[
                      [
                        "status",
                        p.status === "Publicado" ? "Despublicar" : "Publicar",
                      ],
                      [
                        "urgent",
                        p.urgent ? "Retirar urgência" : "Marcar urgente",
                      ],
                      [
                        "featured",
                        p.featured ? "Retirar destaque" : "Destacar",
                      ],
                    ].map(([k, v]) => (
                      <button
                        className="alt"
                        key={k}
                        onClick={() =>
                          confirm(v + "?") &&
                          send("save", {
                            ...p,
                            [k]:
                              k === "status"
                                ? p.status === "Publicado"
                                  ? "Rascunho"
                                  : "Publicado"
                                : !p[k],
                          })
                        }
                      >
                        {v}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        confirm("Excluir definitivamente esta matéria?") &&
                        send("delete", p)
                      }
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))}
              <div className="row">
                <button disabled={!page} onClick={() => N(page - 1)}>
                  Anterior
                </button>
                {list.length} resultados · Página {page + 1}
                <button
                  disabled={(page + 1) * 10 >= list.length}
                  onClick={() => N(page + 1)}
                >
                  Próxima
                </button>
              </div>
            </>
          )
        ) : tab === "Colunistas" ? (
          current ? (
            <Account x={current} cancel={() => C(null)} />
          ) : (
            <>
              <button onClick={() => C({})}>+ Criar colunista</button>
              {users
                .filter((x) => x.role === "colunista")
                .map((x) => (
                  <div className="box" key={x.id}>
                    <h3>
                      {x.name} · {x.active ? "Ativo" : "Suspenso"}
                    </h3>
                    {x.login} · Semana {x.used}/{x.quota || "∞"} ·{" "}
                    {posts.filter((p) => p.uid === x.id).length} matérias
                    <button onClick={() => C(x)}>Editar acesso</button>
                  </div>
                ))}
            </>
          )
        ) : tab === "Configurações" ? (
          <Config cfg={cfg} />
        ) : tab === "Mensagens" ? (
          <>
            {!messages.length && <p>Caixa vazia.</p>}
            {["Contato", "Comentário", "Newsletter"].map((kind) => (
              <section key={kind}>
                <Head>{kind}</Head>
                {kind === "Newsletter" && (
                  <button
                    onClick={() => {
                      let a = document.createElement("a");
                      a.href = URL.createObjectURL(
                        new Blob(
                          [
                            "email\n" +
                              messages
                                .filter((m) => m.kind === kind)
                                .map(
                                  (m) =>
                                    '"' +
                                    m.email
                                      .replace(/^[=+@-]/, "'$&")
                                      .replaceAll('"', '""') +
                                    '"',
                                )
                                .join("\n"),
                          ],
                          { type: "text/csv" },
                        ),
                      );
                      a.download = "inscritos.csv";
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                  >
                    Exportar inscritos CSV
                  </button>
                )}
                {messages
                  .filter((m) => m.kind === kind)
                  .map((m) => (
                    <div className="box" key={m.id}>
                      {date(m.date)} · {m.name} {m.email}
                      <p>{m.text}</p>
                      {m.pid && (
                        <>
                          <a href={"/post/" + m.pid}>Matéria #{m.pid}</a>
                          <button
                            onClick={() =>
                              send("moderate", {
                                id: m.id,
                                visible: !m.visible,
                              })
                            }
                          >
                            {m.visible ? "Ocultar" : "Aprovar"}
                          </button>
                        </>
                      )}
                      <button
                        onClick={() =>
                          confirm("Excluir registro?") &&
                          send("moderate", { id: m.id, remove: true })
                        }
                      >
                        Excluir
                      </button>
                    </div>
                  ))}
              </section>
            ))}
          </>
        ) : tab === "Minha conta" ? (
          <form
            className="box"
            onSubmit={(e) =>
              send("password", values(e), () => go(boss ? "/ceo" : "/login"))
            }
          >
            <Field label="Senha atual" name="old" type="password" required />
            <PasswordField />
            <button>Alterar senha e sair</button>
          </form>
        ) : (
          <AdminTools tab={tab} d={d} edit={C} />
        )}
      </div>
    </div>
    </div>
  );
}
async function start() {
  if (["ceo", "login", "painel", "instalar"].includes(route)) {
    let d = await api("session");
    root.render(d.me ? <Desk d={d} /> : <Login setup={d.setup} />);
  } else root.render(<Site site={await api("site")} />);
}
start().catch((e) => ($.textContent = e.message));
