const http = require("node:http");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

process.chdir(__dirname);
const root = process.env.DATA_DIR || "dados";
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const origin = process.env.ORIGIN || "http://localhost:" + port;
const CEO_EMAIL = "julioaguiarpt@gmail.com";
const CEO_NAME = "Julio Aguiar";
fs.mkdirSync(root + "/media", { recursive: true });
const db = new DatabaseSync(root + "/vozes.sqlite");

db.exec(`
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT UNIQUE COLLATE NOCASE,
 name TEXT, hash TEXT, role TEXT, active INTEGER, quota INTEGER,
 bio TEXT, ver INTEGER
);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS posts(
 id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, body TEXT,status TEXT,
 date INTEGER,views INTEGER DEFAULT 0,stamp INTEGER,sample INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,body TEXT,visible INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,body TEXT);
CREATE TABLE IF NOT EXISTS votes(poll TEXT,visitor TEXT,answer TEXT,PRIMARY KEY(poll,visitor));
CREATE TABLE IF NOT EXISTS publications(uid INTEGER,pid INTEGER UNIQUE,at INTEGER);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,action TEXT,detail TEXT,at INTEGER);
CREATE TABLE IF NOT EXISTS finances(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,type TEXT,description TEXT,amount INTEGER,date INTEGER,reference TEXT);
CREATE TABLE IF NOT EXISTS adverts(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,link TEXT,banner TEXT,position TEXT,start_at INTEGER,end_at INTEGER,amount INTEGER,views INTEGER DEFAULT 0,clicks INTEGER DEFAULT 0,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS media(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,url TEXT,name TEXT,mime TEXT,size INTEGER,at INTEGER);
CREATE TABLE IF NOT EXISTS reset_codes(code TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS post_versions(id INTEGER PRIMARY KEY AUTOINCREMENT,pid INTEGER,uid INTEGER,body TEXT,status TEXT,date INTEGER,at INTEGER);
`);

function ensureColumn(table, column, type) {
  const cols = db.prepare("PRAGMA table_info(" + table + ")").all();
  if (!cols.some((x) => x.name === column))
    db.exec("ALTER TABLE " + table + " ADD COLUMN " + column + " " + type);
}

ensureColumn("users", "email", "TEXT");
ensureColumn("users", "full_name", "TEXT");
ensureColumn("users", "public_name", "TEXT");
ensureColumn("users", "photo", "TEXT");
ensureColumn("users", "city", "TEXT");
ensureColumn("users", "state", "TEXT");
ensureColumn("users", "social", "TEXT");
ensureColumn("users", "created_at", "INTEGER");
ensureColumn("users", "weekly_limit", "INTEGER");
ensureColumn("users", "monthly_limit", "INTEGER");
ensureColumn("users", "monthly_fee", "INTEGER");
ensureColumn("users", "due_day", "INTEGER");
ensureColumn("users", "financial_status", "TEXT");
ensureColumn("users", "status", "TEXT");
ensureColumn("users", "can_publish", "INTEGER");
ensureColumn("users", "can_schedule", "INTEGER");
ensureColumn("users", "requires_review", "INTEGER");
ensureColumn("users", "archived", "INTEGER");
ensureColumn("users", "totp_secret", "TEXT");
ensureColumn("users", "totp_enabled", "INTEGER");
ensureColumn("posts", "review_note", "TEXT");
ensureColumn("posts", "version", "INTEGER");
ensureColumn("posts", "scheduled_at", "INTEGER");

const one = (q, ...p) => db.prepare(q).get(...p);
const all = (q, ...p) => db.prepare(q).all(...p);
const run = (q, ...p) => db.prepare(q).run(...p);
const now = () => Date.now();
const day = 86400000;
const random = () => crypto.randomBytes(24).toString("hex");
const digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
const derive = (s, salt) => crypto.scryptSync(s, salt, 64);
const base32 = (buf) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "", out = "";
  for (const b of buf) bits += b.toString(2).padStart(8,"0");
  for (let i = 0; i < bits.length; i += 5) out += alphabet[parseInt(bits.slice(i,i+5).padEnd(5,"0"),2)];
  return out;
};
function decodeBase32(s) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.toUpperCase()) {
    const n = alphabet.indexOf(c);
    if (n < 0) continue;
    bits += n.toString(2).padStart(5,"0");
  }
  const bytes=[];
  for(let i=0;i+8<=bits.length;i+=8) bytes.push(parseInt(bits.slice(i,i+8),2));
  return Buffer.from(bytes);
}
function totp(secret, time=now()) {
  const counter = Math.floor(time/30000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", decodeBase32(secret)).update(buffer).digest();
  const offset = hmac[hmac.length-1]&15;
  const value = (hmac.readUInt32BE(offset)&0x7fffffff)%1000000;
  return String(value).padStart(6,"0");
}
function verifyTotp(secret, code) {
  const c = String(code||"").replace(/\D/g,"").slice(0,6);
  return [-1,0,1].some((x)=>totp(secret,now()+x*30000)===c);
}
function check(ok, msg = "Acesso negado.", code = 403) {
  if (!ok) throw Object.assign(new Error(msg), { code });
}
function hash(s) {
  check(typeof s === "string" && s.length >= 11 && s.length <= 128, "A senha deve ter de 11 a 128 caracteres.", 400);
  const salt = random();
  return salt + ":" + derive(s, salt).toString("hex");
}
function verify(s, stored) {
  const [salt, h] = (stored || ":").split(":");
  if (!salt || !h) return false;
  const value = derive(String(s).slice(0, 128), salt);
  const wanted = Buffer.from(h, "hex");
  return value.length === wanted.length && crypto.timingSafeEqual(value, wanted);
}
const str = (v, n = 200) => String(v ?? "").trim().slice(0, n);
const req = (v, n = 200) => {
  const x = str(v, n);
  check(x, "Preencha os campos obrigatórios.", 400);
  return x;
};
const login = (v) => {
  const x = req(v, 150).toLowerCase();
  check(/^[a-z0-9._@+-]{3,150}$/.test(x), "Login ou e-mail inválido.", 400);
  return x;
};
const settings = () => JSON.parse(one("select body from settings where id=1")?.body || "{}");
const hasCEO = () => one("select id from users where role='ceo'");
const setupKey = random().slice(0, 20);

if (!hasCEO() && process.env.CEO_INITIAL_PASSWORD) {
  const password = process.env.CEO_INITIAL_PASSWORD;
  check(password.length >= 11 && password.length <= 128, "CEO_INITIAL_PASSWORD deve ter 11 a 128 caracteres.", 500);
  run("insert into users(login,name,hash,role,active,quota,bio,ver,email,full_name,public_name,created_at,status,can_publish,can_schedule,requires_review,archived) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    CEO_EMAIL, CEO_NAME, hash(password), "ceo", 1, 0, "Administrador geral", 1,
    CEO_EMAIL, CEO_NAME, CEO_NAME, now(), "ativo", 1, 1, 0, 0);
}
const ceo = hasCEO();
if (ceo) {
  run("update users set login=?,name=?,email=?,full_name=?,public_name=?,active=1,role='ceo',status=coalesce(status,'ativo'),archived=0,can_publish=1,can_schedule=1,requires_review=0 where id=?",
    CEO_EMAIL, CEO_NAME, CEO_EMAIL, CEO_NAME, CEO_NAME, ceo.id);
}

const userColumns = "id,login,name,role,active,quota,bio,ver,email,full_name,public_name,photo,city,state,social,created_at,weekly_limit,monthly_limit,monthly_fee,due_day,financial_status,status,can_publish,can_schedule,requires_review,archived,totp_enabled";
const selectPost = "select p.*,u.name author,u.public_name from posts p join users u on p.uid=u.id ";
const canRead = (id) => one(selectPost + "where p.status='Publicado' and p.date<=? and p.id=?", now(), id);
const post = (p) => {
  const { body, ...rest } = p;
  return { ...JSON.parse(body), ...rest };
};
function weekStart() {
  const d = new Date(now() - 3 * 3600000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7), 3);
}
function used(id, period = "week") {
  const from = period === "month" ? new Date().setUTCDate(1) : weekStart();
  return one("select count(*) n from publications where uid=? and at>=?", id, from).n;
}
const limits = new Map();
function rate(k, n) {
  let r = limits.get(k);
  if (!r || now() > r.until) r = { n: 0, until: now() + 600000 }, limits.set(k, r);
  check(++r.n <= n, "Muitas tentativas. Aguarde dez minutos.", 429);
}
function transaction(f) {
  db.exec("BEGIN IMMEDIATE");
  try { f(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
}
function activity(uid, action, detail = "") {
  run("insert into activity(uid,action,detail,at) values(?,?,?,?)", uid, action, detail, now());
}

function api(a, b, u, token, ip, res) {
  const boss = u?.role === "ceo";
  const cfg = settings();
  function cookie(t, age) {
    res.setHeader("Set-Cookie", "voz=" + t + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + age + (origin.startsWith("https:") ? "; Secure" : ""));
  }

  if (a === "site") {
    const posts = all(selectPost + "where p.status='Publicado' and p.date<=? order by p.date desc", now()).map(post);
    return {
      cfg,
      posts,
      authors: all("select id,name,public_name,bio,photo,city,state,social from users where active=1 and archived=0"),
      adverts: all("select * from adverts where active=1 and start_at<=? and end_at>=?", now(), now()),
      comments: all("select id,body from messages where kind='Comentário' and visible=1").map((m) => {
        const x = JSON.parse(m.body);
        return { id: m.id, name: x.name, text: x.text, pid: x.pid };
      }),
      votes: all("select answer,count(*) n from votes where poll=? group by answer", cfg.poll || "")
    };
  }

  if (a === "setup") {
    check(!hasCEO() && b.key === setupKey, "Código inválido ou instalação concluída.");
    const email = login(b.login);
    check(email === CEO_EMAIL || b.email === CEO_EMAIL, "Use o e-mail exclusivo do proprietário.", 400);
    run("insert into users(login,name,hash,role,active,quota,bio,ver,email,full_name,public_name,created_at,status,can_publish,can_schedule,requires_review,archived) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      email, req(b.name, 80), hash(b.password), "ceo", 1, 0, "Administrador geral", 1,
      CEO_EMAIL, CEO_NAME, CEO_NAME, now(), "ativo", 1, 1, 0, 0);
    activity(0, "setup", "Conta CEO criada");
    return {};
  }

  if (a === "login") {
    rate(ip + "login", 30);
    const l = login(b.login);
    const row = one("select * from users where login=? or email=?", l, l);
    check(row && row.active && row.archived !== 1 && verify(b.password, row.hash), "Login, perfil ou senha inválidos.");
    if (b.role) check(row.role === b.role, "Perfil inválido.");
    if (row.totp_enabled && !b.code) return { requires_2fa: true };
    if (row.totp_enabled) check(verifyTotp(row.totp_secret, b.code), "Código 2FA inválido.", 403);
    const t = random();
    run("delete from sessions where expires<=?", now());
    run("insert into sessions(token,uid,expires) values(?,?,?)", digest(t), row.id, now() + 43200000);
    cookie(t, 43200);
    activity(row.id, "login", "Sessão iniciada");
    return { role: row.role };
  }

  if (a === "recover") {
    rate(ip + "recover", 10);
    const key = process.env.CEO_RECOVERY_KEY || setupKey;
    check(b.key === key && login(b.login) === CEO_EMAIL, "Código de recuperação inválido.", 403);
    const row = one("select id from users where role='ceo'");
    check(row, "Conta CEO inexistente.", 404);
    run("update users set hash=? where id=?", hash(b.password), row.id);
    run("delete from sessions where uid=?", row.id);
    activity(row.id, "recover", "Senha do CEO redefinida");
    return {};
  }

  if (a === "logout") {
    if (u) activity(u.id, "logout", "Sessão encerrada");
    run("delete from sessions where token=?", token);
    cookie("", 0);
    return {};
  }

  if (a === "message") {
    rate(ip + "msg", 40);
    const kind = b.kind;
    check(["Comentário", "Contato", "Newsletter"].includes(kind));
    const email = login(b.email);
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "E-mail inválido.", 400);
    const m = { email, date: now() };
    if (kind === "Newsletter") {
      if (one("select id from messages where kind=? and json_extract(body,'$.email')=?", kind, email)) return {};
    } else {
      m.name = req(b.name, 80);
      m.text = req(b.text, 2000);
    }
    if (kind === "Comentário") {
      m.pid = Number(b.pid);
      check(canRead(m.pid));
    }
    run("insert into messages(kind,body) values(?,?)", kind, JSON.stringify(m));
    return {};
  }

  if (a === "vote") {
    check(cfg.poll && [cfg.a, cfg.b, cfg.c].includes(b.answer) && b.answer);
    run("insert or ignore into votes(poll,visitor,answer) values(?,?,?)", cfg.poll, digest(cfg.poll + ip), b.answer);
    return {};
  }

  if (a === "advert_metric") {
    const id = Number(b.id);
    check(id && ["view","click"].includes(b.kind), "Métrica inválida.", 400);
    run("update adverts set " + (b.kind === "view" ? "views=views+1" : "clicks=clicks+1") + " where id=? and active=1", id);
    return {};
  }

  if (a === "session" && !u) return { setup: !hasCEO() };
  check(u, "Entre novamente.", 401);

  if (a === "session") {
    const me = one("select " + userColumns + " from users where id=?", u.id);
    return {
      me: { ...me, used: used(me.id), monthly_used: used(me.id, "month") },
      posts: all(selectPost + (boss ? "" : "where p.uid=" + u.id) + " order by p.date desc").map(post),
      ...(boss ? {
        cfg,
        users: all("select " + userColumns + " from users").map((x) => ({ ...x, used: used(x.id), monthly_used: used(x.id, "month") })),
        messages: all("select * from messages order by id desc").map((m) => ({ ...m, ...JSON.parse(m.body) })),
        finances: all("select * from finances order by date desc"),
        adverts: all("select * from adverts order by id desc"),
        media: all("select * from media order by at desc"),
        versions: all("select * from post_versions order by at desc limit 500"),
        activity: all("select * from activity order by at desc limit 300"),
        stats: {
          total: one("select count(*) n from posts").n,
          published: one("select count(*) n from posts where status='Publicado' and date<=?", now()).n,
          drafts: one("select count(*) n from posts where status='Rascunho'").n,
          scheduled: one("select count(*) n from posts where status='Agendado'").n,
          views: one("select coalesce(sum(views),0) n from posts").n,
          active: one("select count(*) n from users where role='colunista' and active=1").n,
          suspended: one("select count(*) n from users where role='colunista' and active=0").n,
          revenue: one("select coalesce(sum(amount),0) n from finances where type='receita'").n,
          pending: one("select count(*) n from users where role='colunista' and financial_status='pendente'").n
        }
      } : {})
    };
  }

  if (a === "password") {
    const row = one("select hash from users where id=?", u.id);
    check(verify(b.old, row.hash), "Senha atual inválida.");
    run("update users set hash=? where id=?", hash(b.password), u.id);
    run("delete from sessions where uid=?", u.id);
    activity(u.id, "password", "Senha alterada");
    return {};
  }

  if (a === "totp") {
    check(boss);
    if (b.action === "setup") {
      const secret = base32(crypto.randomBytes(20));
      return { secret, uri: "otpauth://totp/Vozes:" + encodeURIComponent(u.email || u.login) + "?secret=" + secret + "&issuer=Vozes" };
    }
    if (b.action === "enable") {
      check(verifyTotp(b.secret, b.code), "Código 2FA inválido.", 403);
      run("update users set totp_secret=?,totp_enabled=1 where id=?", str(b.secret, 80), u.id);
      activity(u.id, "2fa", "2FA ativado");
      return {};
    }
    if (b.action === "disable") {
      const row = one("select hash from users where id=?", u.id);
      check(verify(b.password, row.hash), "Senha atual inválida.");
      run("update users set totp_secret=NULL,totp_enabled=0 where id=?", u.id);
      activity(u.id, "2fa", "2FA desativado");
      return {};
    }
    check(false, "Ação 2FA inválida.", 400);
  }

  if (a === "save" || a === "delete") {
    const old = b.id ? one("select * from posts where id=?", Number(b.id)) : null;
    check(!b.id || (old && (boss || old.uid === u.id)));
    if (a === "delete") {
      check(old);
      run("delete from posts where id=?", old.id);
      activity(u.id, "delete_post", "Matéria #" + old.id);
      return {};
    }
    check(!old || old.stamp === b.stamp, "Esta matéria foi alterada. Recarregue antes de editar.", 409);
    const uid = old?.uid || u.id;
    const author = one("select * from users where id=?", uid);
    let status = str(b.status, 30) || "Rascunho";
    const valid = ["Rascunho", "Aguardando revisão", "Aprovado", "Publicado", "Agendado", "Recusado", "Arquivado"];
    check(valid.includes(status), "Status inválido.", 400);
    if (!boss && status === "Publicado" && author.can_publish !== 1) status = "Aguardando revisão";
    if (!boss && status === "Agendado" && author.can_schedule !== 1) status = "Aguardando revisão";
    if (!boss && author.requires_review === 1 && ["Publicado", "Agendado"].includes(status)) status = "Aguardando revisão";
    const data = {
      title: req(b.title, 85), subtitle: str(b.subtitle, 160), summary: str(b.summary, 180),
      category: str(b.category, 60), type: b.type === "Opinião" ? "Opinião" : "Notícia",
      tags: str(b.tags, 400), cover: str(b.cover, 1500), photo_credit: str(b.photo_credit, 300),
      photo_caption: str(b.photo_caption, 300), featured: !!b.featured, urgent: !!b.urgent,
      seo: str(b.seo, 100), description: str(b.description, 180), blocks: b.blocks
    };
    check(Array.isArray(data.blocks) && data.blocks.length <= 150 && data.blocks.every((x) => x && typeof x.type === "string" && typeof x.text === "string" && typeof x.url === "string"), "Blocos inválidos.", 400);
    const date = Number(b.date) || now();
    check(date > 0 && date <= now() + 366 * day, "Data inválida.", 400);
    const isLive = status === "Publicado";
    if (isLive) check(data.summary && data.category && data.blocks.some((x) => x.text.trim() || x.url.trim()), "Para publicar, inclua resumo, categoria e conteúdo.", 400);
    const first = isLive && (!old || !one("select pid from publications where pid=?", old.id));
    if (first && !boss) {
      if (author.weekly_limit && used(uid) >= author.weekly_limit) check(false, "Limite semanal de publicações atingido.");
      if (author.monthly_limit && used(uid, "month") >= author.monthly_limit) check(false, "Limite mensal de publicações atingido.");
    }
    transaction(() => {
      const vals = [JSON.stringify(data), status, date, now(), (old?.version || 0) + 1];
      const id = old
        ? (run("update posts set body=?,status=?,date=?,stamp=?,version=? where id=?", ...vals, old.id), old.id)
        : run("insert into posts(uid,body,status,date,stamp,version) values(?,?,?,?,?,?)", uid, ...vals).lastInsertRowid;
      run("insert into post_versions(pid,uid,body,status,date,at) values(?,?,?,?,?,?)", id, uid, JSON.stringify(data), status, date, now());
      if (first) run("insert into publications(uid,pid,at) values(?,?,?)", uid, id, now());
      activity(u.id, old ? "edit_post" : "create_post", "Matéria #" + id + " · " + status);
    });
    return {};
  }

  if (a === "review") {
    check(boss);
    const row = one("select * from posts where id=?", Number(b.id));
    check(row);
    const status = b.approved ? "Aprovado" : "Recusado";
    run("update posts set status=?,review_note=?,stamp=? where id=?", status, str(b.note, 1000), now(), row.id);
    activity(u.id, "review_post", "Matéria #" + row.id + " · " + status);
    return {};
  }

  if (a === "user") {
    check(boss);
    const id = Number(b.id) || 0;
    const l = login(b.login);
    check(!one("select id from users where login=? and id!=?", l, id), "Login já cadastrado.", 400);
    const fields = {
      full_name: req(b.full_name || b.name, 120), public_name: req(b.public_name || b.name, 80),
      email: login(b.email || b.login), photo: str(b.photo, 1500), city: str(b.city, 80),
      state: str(b.state, 2), social: str(b.social, 1000), weekly_limit: Number(b.weekly_limit ?? b.quota ?? 3),
      monthly_limit: Number(b.monthly_limit || 0),       monthly_fee: Math.round(Number(b.monthly_fee || 0) * 100),
      due_day: Number(b.due_day || 10), financial_status: str(b.financial_status || "em dia", 30),
      can_publish: b.can_publish === undefined ? 1 : +!!b.can_publish,
      can_schedule: b.can_schedule === undefined ? 1 : +!!b.can_schedule,
      requires_review: b.requires_review === undefined ? 0 : +!!b.requires_review,
      active: b.active === undefined ? 1 : +!!b.active
    };
    check(Number.isInteger(fields.weekly_limit) && fields.weekly_limit >= 0 && fields.weekly_limit <= 999, "Limite semanal inválido.", 400);
    check(Number.isInteger(fields.monthly_limit) && fields.monthly_limit >= 0 && fields.monthly_limit <= 999, "Limite mensal inválido.", 400);
    if (!id) {
      check(b.password, "Senha inicial obrigatória.", 400);
      run("insert into users(login,name,hash,role,active,quota,bio,ver,email,full_name,public_name,photo,city,state,social,created_at,weekly_limit,monthly_limit,monthly_fee,due_day,financial_status,status,can_publish,can_schedule,requires_review,archived) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        l, fields.public_name, hash(b.password), "colunista", fields.active, fields.weekly_limit, str(b.bio, 1000), 1,
        fields.email, fields.full_name, fields.public_name, fields.photo, fields.city, fields.state, fields.social, now(),
        fields.weekly_limit, fields.monthly_limit, fields.monthly_fee, fields.due_day, fields.financial_status, str(b.status || "ativo", 30),
        fields.can_publish, fields.can_schedule, fields.requires_review, 0);
      activity(u.id, "create_columnist", fields.public_name);
    } else {
      check(one("select id from users where id=? and role='colunista'", id));
      const h = b.password ? hash(b.password) : null;
      run("update users set login=?,name=?,email=?,full_name=?,public_name=?,photo=?,city=?,state=?,social=?,bio=?,quota=?,weekly_limit=?,monthly_limit=?,monthly_fee=?,due_day=?,financial_status=?,status=?,active=?,can_publish=?,can_schedule=?,requires_review=?,hash=coalesce(?,hash) where id=?",
        l, fields.public_name, fields.email, fields.full_name, fields.public_name, fields.photo, fields.city, fields.state, fields.social,
        str(b.bio, 1000), fields.weekly_limit, fields.weekly_limit, fields.monthly_limit, fields.monthly_fee, fields.due_day,
        fields.financial_status, str(b.status || "ativo", 30), fields.active, fields.can_publish, fields.can_schedule, fields.requires_review, h, id);
      run("delete from sessions where uid=?", id);
      activity(u.id, "edit_columnist", fields.public_name);
    }
    return {};
  }

  if (a === "archive") {
    check(boss);
    run("update users set archived=1,active=0 where id=? and role='colunista'", Number(b.id));
    run("delete from sessions where uid=?", Number(b.id));
    activity(u.id, "archive_columnist", "Usuário #" + b.id);
    return {};
  }

  if (a === "config") {
    check(boss);
    const d = {};
    for (const k of ["about","privacy","terms","email","whatsapp","whatsapp_number","whatsapp_message","community","instagram","facebook","ad","link","banner","poll","a","b","c","footer"])
      d[k] = str(b[k], 4000);
    check(!d.poll || (d.a && d.b && d.a !== d.b), "Inclua duas respostas diferentes.", 400);
    run("insert or replace into settings(id,body) values(1,?)", JSON.stringify(d));
    activity(u.id, "config", "Configurações alteradas");
    return {};
  }

  if (a === "moderate") {
    check(boss);
    if (b.remove) run("delete from messages where id=?", b.id);
    else run("update messages set visible=? where id=? and kind='Comentário'", +!!b.visible, b.id);
    activity(u.id, "moderate", "Mensagem #" + b.id);
    return {};
  }

  if (a === "finance") {
    check(boss);
    const amount = Math.round(Number(b.amount) * 100);
    check(Number.isFinite(amount) && amount >= 0, "Valor inválido.", 400);
    if (b.action === "add") {
      run("insert into finances(uid,type,description,amount,date,reference) values(?,?,?,?,?,?)", Number(b.uid)||0, b.kind === "expense" ? "despesa" : "receita", str(b.description, 300), amount, Number(b.date)||now(), str(b.reference, 100));
      activity(u.id, "finance", "Registro financeiro");
    } else if (b.action === "delete") run("delete from finances where id=?", Number(b.id));
    else check(false, "Ação financeira inválida.", 400);
    return {};
  }

  if (a === "advert") {
    check(boss);
    const id = Number(b.id) || 0;
    const link = str(b.link, 1500), banner = str(b.banner, 1500);
    check(/^https:\/\//i.test(link), "Link de destino deve usar HTTPS.", 400);
    check(/^https:\/\//i.test(banner) || /^\/media\/[a-f0-9]+\.(jpg|png|webp|gif)$/.test(banner), "Banner deve ser HTTPS ou mídia enviada.", 400);
    const values = [str(b.name, 120), link, banner, str(b.position, 50), Number(b.start_at)||now(), Number(b.end_at)||now()+365*day, Math.round(Number(b.amount)*100), +!!b.active];
    if (id) run("update adverts set name=?,link=?,banner=?,position=?,start_at=?,end_at=?,amount=?,active=? where id=?", ...values, id);
    else run("insert into adverts(name,link,banner,position,start_at,end_at,amount,active) values(?,?,?,?,?,?,?,?)", ...values);
    activity(u.id, "advert", "Anúncio atualizado");
    return {};
  }

  if (a === "advert_metric") {
    const id = Number(b.id);
    check(id && ["view","click"].includes(b.kind), "Métrica inválida.", 400);
    run("update adverts set " + (b.kind === "view" ? "views=views+1" : "clicks=clicks+1") + " where id=? and active=1", id);
    return {};
  }

  if (a === "backup") {
    check(boss);
    const tables = ["users","sessions","posts","post_versions","messages","settings","votes","publications","activity","finances","adverts","media"];
    const data = {};
    for (const table of tables) data[table] = all("select * from " + table);
    return { exported_at: now(), data };
  }

  if (a === "restore") {
    check(boss);
    check(b.data && typeof b.data === "object", "Backup inválido.", 400);
    transaction(() => {
      for (const table of ["activity","finances","adverts","media","publications","votes","settings","messages","post_versions","posts","sessions","users"]) {
        if (Array.isArray(b.data[table])) {
          run("delete from " + table);
          for (const row of b.data[table]) {
            const keys = Object.keys(row);
            run("insert into " + table + "(" + keys.join(",") + ") values(" + keys.map(() => "?").join(",") + ")", ...keys.map((k) => row[k]));
          }
        }
      }
    });
    activity(u.id, "restore", "Backup restaurado");
    return {};
  }

  if (a === "demo") {
    check(boss);
    transaction(() => {
      run("delete from posts where sample=1");
      if (b.add) require("./demo.json").forEach(([title, summary, category, text], i) =>
        run("insert into posts(uid,body,status,date,stamp,sample) values(?,?,'Publicado',?,?,1)", u.id,
          JSON.stringify({ title, summary, category, blocks:[{type:"Texto",text,url:""}], cover:"demo"+(i%4), type:i>=4?"Opinião":"Notícia", featured:i<3, urgent:i===0 }), now()-3600000*i, now()));
    });
    return {};
  }
  check(false);
}

const enc = (s) => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
const server = http.createServer(async (r,res) => {
  const json = (data) => { res.setHeader("Content-Type","application/json"); res.end(JSON.stringify(data)); };
  try {
    const path = new URL(r.url, origin).pathname;
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","same-origin");
    res.setHeader("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; media-src 'self' https:; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    res.setHeader("Cache-Control","no-store");
    if (path.startsWith("/api/")) {
      check(r.method === "POST" && r.headers["x-vozes"] === "1" && (!r.headers.origin || r.headers.origin === origin || (host === "127.0.0.1" && r.headers.origin === "http://127.0.0.1:"+port)), "Origem inválida.", 403);
      const token = digest((r.headers.cookie || "").match(/(?:^|; *)voz=([a-f0-9]+)/)?.[1] || "");
      const u = one("select " + userColumns + " from users where active=1 and archived=0 and id=(select uid from sessions where token=? and expires>?)", token, now());
      let chunks=[], size=0, upload=path === "/api/upload";
      if (upload) check(u);
      for await (const c of r) {
        size += c.length;
        check(size <= (upload ? 5242880 : 600000), "Arquivo ou texto grande demais.", 413);
        chunks.push(c);
      }
      const raw = Buffer.concat(chunks);
      if (upload) {
        rate("uploads"+u.id,60);
        const hex = raw.subarray(0,12).toString("hex"), ext = hex.startsWith("ffd8ff") ? "jpg" : hex.startsWith("89504e470d0a1a0a") ? "png" : hex.startsWith("47494638") ? "gif" : /^52494646.{8}57454250/.test(hex) ? "webp" : "";
        check(ext, "Use JPG, PNG, GIF ou WebP até 5 MB.", 400);
        const url = "/media/"+random()+"."+ext;
        fs.writeFileSync(root+url,raw);
        run("insert into media(uid,url,name,mime,size,at) values(?,?,?,?,?,?)", u.id, url, "upload."+ext, "image/"+ext, raw.length, now());
        return json({url});
      }
      let ip = r.socket.remoteAddress;
      if (process.env.TRUST_PROXY === "1" && r.headers["x-real-ip"]) ip = r.headers["x-real-ip"];
      return json(api(path.slice(5), JSON.parse(raw.toString() || "{}"), u, token, ip, res));
    }
    check(r.method === "GET" || r.method === "HEAD");
    if (/^\/(media\/[a-f0-9]+\.(jpg|png|webp|gif)|app.js|style.css|demo[0-3].jpg)$/.test(path)) {
      const file = (path.startsWith("/media/") ? root : "public") + path;
      check(fs.existsSync(file), "Arquivo inexistente", 404);
      res.setHeader("Content-Type",{js:"application/javascript",css:"text/css",jpg:"image/jpeg"}[path.split(".").pop()] || "image/"+path.split(".").pop());
      return fs.createReadStream(file).pipe(res);
    }
    const id=Number(path.match(/^\/post\/(\d+)/)?.[1]), p=id&&canRead(id);
    if (p) { const x=post(p); if(r.method==="GET") run("update posts set views=views+1 where id=?",id); }
    else if(path.startsWith("/post/")) res.statusCode=404;
    const publicPost=p&&post(p), brand="Vozes da Resistência e da Revolução";
    const title=enc(publicPost?(publicPost.seo||publicPost.title)+" | "+brand:brand);
    const desc=enc(publicPost?(publicPost.description||publicPost.summary):"Jornalismo independente, cultura e opinião em todo o Brasil.");
    res.setHeader("Content-Type","text/html; charset=utf-8");
    res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="stylesheet" href="/style.css"></head><body><div id="root">${publicPost?enc(publicPost.title):brand}</div><script src="/app.js"></script></body></html>`);
  } catch(e) {
    if (process.env.DEBUG === "1") console.error(e);
    res.statusCode=Number.isInteger(e.code)?e.code:400;
    json({error:Number.isInteger(e.code)?e.message:"Não foi possível processar a solicitação."});
  }
});

server.listen(port,host,()=>{
  console.log("Portal:",origin,"\nCEO:",origin+"/ceo","\nColunistas:",origin+"/login");
  if(!hasCEO()) console.log("Instalação:",origin+"/instalar","\nCódigo exclusivo:",setupKey);
  else if(!process.env.CEO_INITIAL_PASSWORD) console.log("CEO configurado.");
});
