import { Router } from "express";
import rateLimit from "express-rate-limit";
import { db } from "@workspace/db";
import { tickets, notes, companies, settings } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";

const widgetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { message: "عدد المحاولات تجاوز الحد المسموح" },
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

router.post("/widget/init", widgetLimiter, async (req, res) => {
  try {
    const { company_slug, customer_name, customer_phone, customer_email, subject } = req.body;

    if (!company_slug || !customer_phone) {
      return res.status(400).json({ message: "معرّف الشركة ورقم الجوال مطلوبان" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, company_slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const existing = await db.execute(sql`
      SELECT id, ticket_number FROM tickets
      WHERE company_id = ${company.id}
        AND customer_phone = ${customer_phone}
        AND channel = 'chat'
        AND status NOT IN ('closed', 'resolved')
      ORDER BY created_at DESC LIMIT 1
    `);

    if (existing.rows && existing.rows.length > 0) {
      const t = existing.rows[0] as unknown as { id: number; ticket_number: number };
      const msgs = await db.execute(sql`
        SELECT id, author_name, content, type, created_at FROM notes
        WHERE ticket_id = ${t.id} AND type = 'public'
        ORDER BY created_at ASC
      `);
      return res.json({ ticket_id: t.id, ticket_number: t.ticket_number, messages: msgs.rows || [] });
    }

    const numResult = await db.execute(sql`
      SELECT COALESCE(MAX(ticket_number), 0) + 1 as next_num
      FROM tickets WHERE company_id = ${company.id}
    `);
    const nextNum = (numResult.rows as unknown as { next_num: number }[])[0]?.next_num || 1;

    const [ticket] = await db.insert(tickets).values({
      company_id: company.id,
      ticket_number: nextNum,
      subject: subject || "محادثة من الموقع",
      customer_name: customer_name || customer_phone,
      customer_phone: customer_phone,
      customer_email: customer_email || null,
      channel: "chat",
      priority: "normal",
      status: "open",
    }).returning();

    return res.status(201).json({ ticket_id: ticket.id, ticket_number: ticket.ticket_number, messages: [] });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.post("/widget/message", widgetLimiter, async (req, res) => {
  try {
    const { ticket_id, content, customer_phone, company_slug } = req.body;

    if (!ticket_id || !content || !customer_phone || !company_slug) {
      return res.status(400).json({ message: "بيانات ناقصة" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, company_slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const verify = await db.execute(sql`
      SELECT id FROM tickets
      WHERE id = ${ticket_id} AND company_id = ${company.id} AND customer_phone = ${customer_phone}
    `);
    if (!verify.rows || verify.rows.length === 0) {
      return res.status(403).json({ message: "غير مصرح" });
    }

    const [note] = await db.insert(notes).values({
      company_id: company.id,
      ticket_id: ticket_id,
      author_name: customer_phone,
      content: content,
      type: "public",
    }).returning();

    await db.execute(sql`
      UPDATE tickets SET updated_at = NOW(),
        status = CASE WHEN status = 'closed' THEN 'open' ELSE status END
      WHERE id = ${ticket_id}
    `);

    import("./webhook-route").then(m => m.dispatchWebhook(company.id, "message.received", {
      ticket_id, source: "widget", author: customer_phone, content,
    })).catch(() => {});

    return res.status(201).json(note);
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.get("/widget/messages/:ticketId", async (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId);
    const phone = req.query.phone as string;
    const slug = req.query.company_slug as string;

    if (!phone || !slug) {
      return res.status(400).json({ message: "بيانات ناقصة" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const verify = await db.execute(sql`
      SELECT id FROM tickets
      WHERE id = ${ticketId} AND company_id = ${company.id} AND customer_phone = ${phone}
    `);
    if (!verify.rows || verify.rows.length === 0) {
      return res.status(403).json({ message: "غير مصرح" });
    }

    const msgs = await db.execute(sql`
      SELECT id, author_name, content, type, created_at FROM notes
      WHERE ticket_id = ${ticketId} AND type = 'public'
      ORDER BY created_at ASC
    `);

    return res.json({ messages: msgs.rows || [] });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.get("/widget/config/:slug", async (req, res) => {
  try {
    const slug = req.params.slug;
    const [company] = await db.select().from(companies).where(eq(companies.slug, slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const [companySettings] = await db.select().from(settings)
      .where(eq(settings.company_id, company.id));

    return res.json({
      company_name: companySettings?.brand_name || company.name,
      logo: companySettings?.brand_logo || null,
      color: companySettings?.brand_color || company.brand_color || "#E85C36",
      slug: company.slug,
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.get("/widget/embed.js", (req, res) => {
  res.setHeader("Content-Type", "application/javascript");
  res.setHeader("Cache-Control", "public, max-age=3600");
  const script = `
(function() {
  var s = document.currentScript;
  var company = s.getAttribute("data-company") || "melen";
  var baseUrl = s.src.replace(/\\/api\\/widget\\/embed\\.js.*/, "");
  var apiBase = baseUrl + "/api";

  var style = document.createElement("style");
  style.textContent = \`
    #melen-widget-btn { position:fixed; bottom:24px; right:24px; z-index:99999; width:60px; height:60px; border-radius:50%; border:none; cursor:pointer; box-shadow:0 4px 20px rgba(0,0,0,0.25); display:flex; align-items:center; justify-content:center; transition:transform 0.2s; }
    #melen-widget-btn:hover { transform:scale(1.1); }
    #melen-widget-btn svg { width:28px; height:28px; fill:white; }
    #melen-widget-panel { position:fixed; bottom:96px; right:24px; z-index:99999; width:380px; max-width:calc(100vw - 48px); height:520px; max-height:calc(100vh - 120px); border-radius:16px; overflow:hidden; box-shadow:0 12px 40px rgba(0,0,0,0.2); display:none; flex-direction:column; font-family:'Tajawal',sans-serif; background:#fff; }
    #melen-widget-panel.open { display:flex; }
    .mw-header { padding:16px; color:#fff; display:flex; align-items:center; gap:12px; }
    .mw-header-logo { width:36px; height:36px; border-radius:10px; background:rgba(255,255,255,0.2); display:flex; align-items:center; justify-content:center; font-weight:900; color:#fff; font-size:14px; }
    .mw-header h3 { margin:0; font-size:15px; font-weight:700; }
    .mw-header p { margin:2px 0 0; font-size:11px; opacity:0.8; }
    .mw-body { flex:1; overflow-y:auto; padding:16px; background:#f8fafc; }
    .mw-msg { max-width:80%; margin-bottom:8px; padding:10px 14px; border-radius:16px; font-size:13px; line-height:1.5; word-break:break-word; }
    .mw-msg.agent { background:#fff; border:1px solid #e2e8f0; border-radius:16px 16px 16px 4px; margin-left:auto; }
    .mw-msg.customer { border-radius:16px 16px 4px 16px; color:#fff; margin-right:auto; }
    .mw-input-wrap { padding:12px; border-top:1px solid #e2e8f0; background:#fff; display:flex; gap:8px; }
    .mw-input-wrap input { flex:1; border:1px solid #e2e8f0; border-radius:12px; padding:10px 14px; font-size:13px; outline:none; font-family:inherit; }
    .mw-input-wrap input:focus { border-color:var(--mw-color); }
    .mw-input-wrap button { border:none; border-radius:12px; padding:10px 14px; color:#fff; cursor:pointer; font-weight:700; font-size:13px; font-family:inherit; }
    .mw-form { padding:24px; }
    .mw-form label { display:block; font-size:12px; font-weight:700; color:#64748b; margin-bottom:4px; }
    .mw-form input { width:100%; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; font-size:13px; margin-bottom:12px; outline:none; box-sizing:border-box; font-family:inherit; }
    .mw-form button { width:100%; border:none; border-radius:12px; padding:12px; color:#fff; font-weight:700; font-size:14px; cursor:pointer; font-family:inherit; }
    .mw-empty { text-align:center; color:#94a3b8; font-size:13px; padding:40px 0; }
  \`;
  document.head.appendChild(style);

  var link = document.createElement("link");
  link.href = "https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap";
  link.rel = "stylesheet";
  document.head.appendChild(link);

  var state = { open:false, started:false, ticketId:null, phone:null, color:"#E85C36", name:"", logo:null, messages:[], pollTimer:null };

  var btn = document.createElement("button");
  btn.id = "melen-widget-btn";
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>';
  document.body.appendChild(btn);

  var panel = document.createElement("div");
  panel.id = "melen-widget-panel";
  document.body.appendChild(panel);

  fetch(apiBase + "/widget/config/" + company).then(function(r){return r.json()}).then(function(cfg) {
    state.color = cfg.color || "#E85C36";
    state.name = cfg.company_name || "";
    state.logo = cfg.logo || null;
    btn.style.background = state.color;
    render();
  }).catch(function(){render()});

  btn.onclick = function() {
    state.open = !state.open;
    panel.classList.toggle("open", state.open);
    if (state.open && !state.started) render();
  };

  function render() {
    panel.style.setProperty("--mw-color", state.color);
    if (!state.started) {
      var logoHtml = state.logo ? '<img src="'+state.logo+'" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover">' : (state.name ? state.name.charAt(0).toUpperCase() : 'M');
      panel.innerHTML = '<div class="mw-header" style="background:'+state.color+'"><div class="mw-header-logo">'+logoHtml+'</div><div><h3>'+(state.name||"الدعم الفني")+'</h3><p>كيف نقدر نساعدك؟</p></div></div><div class="mw-form" dir="rtl"><label>رقم الجوال</label><input id="mw-phone" type="tel" placeholder="05xxxxxxxx" dir="ltr"><label>الاسم (اختياري)</label><input id="mw-name" placeholder="اسمك"><button id="mw-start" style="background:'+state.color+'">ابدأ المحادثة</button></div>';
      document.getElementById("mw-start").onclick = startChat;
    } else {
      renderChat();
    }
  }

  function startChat() {
    var phone = document.getElementById("mw-phone").value;
    var name = document.getElementById("mw-name").value;
    if (!phone || phone.length < 9) { alert("أدخل رقم جوال صحيح"); return; }
    state.phone = phone;
    fetch(apiBase + "/widget/init", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({company_slug:company, customer_phone:phone, customer_name:name||phone}) })
    .then(function(r){return r.json()})
    .then(function(d) {
      state.ticketId = d.ticket_id;
      state.messages = d.messages || [];
      state.started = true;
      renderChat();
      startPolling();
    }).catch(function(e){ alert("حدث خطأ: " + e.message); });
  }

  function renderChat() {
    var msgs = state.messages.map(function(m) {
      var isCustomer = m.author_name === state.phone;
      return '<div class="mw-msg '+(isCustomer?"customer":"agent")+'" style="'+(isCustomer?"background:"+state.color:"")+'">'+escapeHtml(m.content)+'</div>';
    }).join("");
    var chatLogo = state.logo ? '<img src="'+state.logo+'" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover">' : (state.name ? state.name.charAt(0).toUpperCase() : 'M');
    panel.innerHTML = '<div class="mw-header" style="background:'+state.color+'"><div class="mw-header-logo">'+chatLogo+'</div><div><h3>'+(state.name||"الدعم الفني")+'</h3><p>محادثة #'+state.ticketId+'</p></div></div><div class="mw-body" id="mw-msgs" dir="rtl">'+(msgs||'<div class="mw-empty">ابدأ بكتابة رسالتك</div>')+'</div><div class="mw-input-wrap" dir="rtl"><input id="mw-input" placeholder="اكتب رسالتك..." /><button id="mw-send" style="background:'+state.color+'">إرسال</button></div>';
    var body = document.getElementById("mw-msgs");
    if (body) body.scrollTop = body.scrollHeight;
    document.getElementById("mw-send").onclick = sendMsg;
    document.getElementById("mw-input").onkeydown = function(e){ if(e.key==="Enter") sendMsg(); };
  }

  function sendMsg() {
    var input = document.getElementById("mw-input");
    var text = input.value.trim();
    if (!text) return;
    input.value = "";
    state.messages.push({ author_name:state.phone, content:text, created_at:new Date().toISOString() });
    renderChat();
    fetch(apiBase + "/widget/message", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ ticket_id:state.ticketId, content:text, customer_phone:state.phone, company_slug:company }) })
    .catch(function(){});
  }

  function startPolling() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = setInterval(function() {
      if (!state.open) return;
      fetch(apiBase + "/widget/messages/" + state.ticketId + "?phone=" + encodeURIComponent(state.phone) + "&company_slug=" + company)
      .then(function(r){return r.json()})
      .then(function(d) {
        if (d.messages && d.messages.length !== state.messages.length) {
          state.messages = d.messages;
          renderChat();
        }
      }).catch(function(){});
    }, 5000);
  }

  function escapeHtml(t) { var d=document.createElement("div"); d.textContent=t; return d.innerHTML; }
})();
`;
  res.send(script);
});

export default router;
