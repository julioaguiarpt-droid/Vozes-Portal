const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { once } = require("node:events");

const dir = fs.mkdtempSync(os.tmpdir() + "/vozes-test-");
const port = 32971;
const origin = "http://127.0.0.1:" + port;
const CEO = "julioaguiarpt@gmail.com";
const CEO_PASS = "CEO-teste-2026!";
const WRITER_PASS = "colunista-inicial-2026";
const WRITER_NEW = "colunista-nova-2026";
let child;
let checks = 0;

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret) {
    const n = alphabet.indexOf(c);
    if (n >= 0) bits += n.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const counter = Math.floor(Date.now() / 30000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", Buffer.from(bytes)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}

function spawnServer() {
  const p = spawn(process.execPath, ["server.js"], {
    cwd: __dirname,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: port,
      ORIGIN: origin,
      DATA_DIR: dir,
      CEO_INITIAL_PASSWORD: CEO_PASS,
      DEBUG: "1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Servidor não iniciou.")), 10000);
    p.stdout.on("data", (b) => {
      if (b.toString().includes("Portal:")) {
        clearTimeout(timer);
        resolve(p);
      }
    });
    p.once("exit", () => reject(Error("Servidor encerrou antes de iniciar.")));
  });
}

async function stopServer(p) {
  if (!p || p.exitCode !== null) return;
  p.kill();
  await once(p, "close");
}

async function call(action, body = {}, cookie = "", expected = 200) {
  const r = await fetch(origin + "/api/" + action, {
    method: "POST",
    headers: {
      "X-Vozes": "1",
      origin,
      ...(cookie ? { cookie } : {}),
    },
    body: body instanceof Buffer ? body : JSON.stringify(body),
  });
  const result = await r.json();
  assert.equal(r.status, expected, action + " " + (result.error || ""));
  checks++;
  const set = r.headers.get("set-cookie");
  return { result, cookie: set ? set.split(";")[0] : cookie };
}

async function test() {
  child = await spawnServer();

  let r = await call("login", { login: CEO, password: CEO_PASS, role: "ceo" });
  const ceo = r.cookie;
  assert.ok(ceo);

  const setup2fa = (await call("totp", { action: "setup" }, ceo)).result;
  const code2fa = totp(setup2fa.secret);
  await call("totp", { action: "enable", secret: setup2fa.secret, code: code2fa }, ceo);
  r = await call("login", { login: CEO, password: CEO_PASS, role: "ceo" });
  assert.equal(r.result.requires_2fa, true);
  r = await call("login", { login: CEO, password: CEO_PASS, role: "ceo", code: totp(setup2fa.secret) });
  const ceo2fa = r.cookie;
  await call("totp", { action: "disable", password: CEO_PASS }, ceo2fa);

  const writer = {
    full_name: "Ana Colunista",
    public_name: "Ana",
    email: "ana@example.com",
    login: "ana",
    password: WRITER_PASS,
    bio: "Biografia real",
    city: "Chapecó",
    state: "SC",
    social: "https://example.com/ana",
    weekly_limit: 1,
    monthly_limit: 2,
    monthly_fee: 25,
    due_day: 10,
    financial_status: "em dia",
    status: "ativo",
    active: true,
    can_publish: true,
    can_schedule: true,
    requires_review: false,
  };
  await call("user", writer, ceo);
  let dashboard = (await call("session", {}, ceo)).result;
  const writerId = dashboard.users.find((u) => u.login === "ana").id;
  const writerEdit = { ...writer };
  delete writerEdit.password;
  r = await call("login", { login: "ana", password: WRITER_PASS, role: "colunista" });
  let writerCookie = r.cookie;
  assert.ok(writerCookie);

  await call("password", { old: WRITER_PASS, password: WRITER_NEW }, writerCookie);
  r = await call("login", { login: "ana", password: WRITER_NEW, role: "colunista" });
  writerCookie = r.cookie;

  const story = {
    title: "Título persistente",
    subtitle: "Subtítulo",
    summary: "Resumo real",
    category: "Brasil",
    type: "Notícia",
    tags: "brasil, teste",
    cover: "",
    photo_credit: "Arquivo",
    photo_caption: "Legenda",
    blocks: [{ type: "Texto", text: "Conteúdo de teste", url: "" }],
  };
  await call("save", story, writerCookie);
  let session = (await call("session", {}, writerCookie)).result;
  let draft = session.posts[0];
  assert.equal(draft.status, "Rascunho");

  await call("save", { ...draft, status: "Publicado" }, writerCookie);
  session = (await call("session", {}, writerCookie)).result;
  const published = session.posts.find((p) => p.status === "Publicado");
  assert.ok(published);
  assert.equal(published.title, story.title);

  await call("save", { ...story, status: "Publicado" }, writerCookie, 403);
  await call("save", { ...published, title: "Título editado", status: "Publicado" }, writerCookie);

  const future = Date.now() + 86400000;
  await call("save", { ...story, title: "Agendada", status: "Agendado", date: future }, writerCookie);
  session = (await call("session", {}, writerCookie)).result;
  assert.ok(session.posts.some((p) => p.status === "Agendado"));

  r = await call("upload", Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), writerCookie);
  assert.match(r.result.url, /^\/media\/[a-f0-9]+\.png$/);

  await call("message", {
    kind: "Comentário",
    name: "Visitante",
    email: "visitante@example.com",
    text: "Comentário de teste",
    pid: published.id,
  });
  assert.equal((await call("site")).result.comments.length, 0);
  dashboard = (await call("session", {}, ceo)).result;
  await call("moderate", { id: dashboard.messages[0].id, visible: true }, ceo);
  assert.equal((await call("site")).result.comments.length, 1);

  await call("user", { ...writerEdit, id: writerId, active: false }, ceo);
  await call("login", { login: "ana", password: WRITER_NEW, role: "colunista" }, "", 403);
  await call("user", { ...writerEdit, id: writerId, active: true }, ceo);
  r = await call("login", { login: "ana", password: WRITER_NEW, role: "colunista" });
  writerCookie = r.cookie;

  await call("user", { ...writerEdit, id: writerId, active: true, can_publish: false, requires_review: true }, ceo);
  r = await call("login", { login: "ana", password: WRITER_NEW, role: "colunista" });
  writerCookie = r.cookie;
  await call("save", { ...story, title: "Revisão", status: "Publicado" }, writerCookie);
  dashboard = (await call("session", {}, ceo)).result;
  const review = dashboard.posts.find((p) => p.title === "Revisão");
  assert.equal(review.status, "Aguardando revisão");
  await call("review", { id: review.id, approved: true, note: "Aprovada" }, ceo);
  dashboard = (await call("session", {}, ceo)).result;
  const approved = dashboard.posts.find((p) => p.id === review.id);
  await call("save", { ...approved, status: "Publicado" }, ceo);

  await call("finance", { action: "add", kind: "income", description: "Mensalidade", amount: 25.5, uid: 2, date: Date.now() }, ceo);
  dashboard = (await call("session", {}, ceo)).result;
  assert.ok(dashboard.finances.some((f) => f.amount === 2550));

  await call("advert", {
    name: "Anunciante teste",
    link: "https://example.com",
    banner: "/media/1234abcd.png",
    position: "Topo",
    start_at: Date.now() - 1000,
    end_at: Date.now() + 86400000,
    amount: 50,
    active: true,
  }, ceo);
  let site = (await call("site")).result;
  assert.ok(site.adverts.some((x) => x.name === "Anunciante teste"));
  await call("advert_metric", { id: site.adverts[0].id, kind: "view" });
  dashboard = (await call("session", {}, ceo)).result;
  assert.ok(dashboard.adverts[0].views >= 1);

  const backup = (await call("backup", {}, ceo)).result;
  assert.ok(backup.data.users.length >= 2);
  await call("restore", { data: backup.data }, ceo);

  const app = fs.readFileSync(__dirname + "/app.jsx", "utf8");
  const css = fs.readFileSync(__dirname + "/public/style.css", "utf8");
  assert.match(app, /5549991869696/);
  assert.match(app, /Olá, Julio!/);
  assert.match(css, /@media \(max-width: 620px\)/);
  assert.ok(!app.includes("localStorage"));

  await stopServer(child);
  child = await spawnServer();
  r = await call("login", { login: CEO, password: CEO_PASS, role: "ceo" });
  assert.ok(r.cookie);
  const persisted = (await call("session", {}, r.cookie)).result;
  assert.ok(persisted.posts.some((p) => p.title === "Título editado"));
  assert.ok(persisted.users.some((u) => u.login === "ana"));

  console.log(checks + " verificações reais concluídas.");
}

test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopServer(child);
    fs.rmSync(dir, { recursive: true, force: true });
  });
