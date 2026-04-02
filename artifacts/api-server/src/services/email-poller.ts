import cron from "node-cron";
import { db } from "@workspace/db";
import { settings, tickets, notes, companies } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { Readable } from "stream";

interface ParsedEmail {
  from: string;
  fromName: string;
  subject: string;
  body: string;
  date: Date;
  messageId: string;
}

async function pollCompanyEmail(companyId: number, companyName: string) {
  const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  if (!row?.email_enabled || !row?.email_imap_host || !row?.email_imap_user || !row?.email_imap_password) {
    return;
  }

  let Imap: any;
  try {
    Imap = (await import("imap")).default;
  } catch {
    console.warn("[EmailPoller] imap package not available, skipping email polling");
    return;
  }

  return new Promise<void>((resolve) => {
    const imap = new Imap({
      user: row.email_imap_user!,
      password: row.email_imap_password!,
      host: row.email_imap_host!,
      port: row.email_imap_port || 993,
      tls: row.email_imap_tls !== false,
      tlsOptions: { rejectUnauthorized: true },
      connTimeout: 15000,
      authTimeout: 10000,
    });

    imap.once("ready", () => {
      imap.openBox("INBOX", false, (err: any) => {
        if (err) {
          console.error(`[EmailPoller] Company ${companyId} openBox error:`, err.message);
          imap.end();
          resolve();
          return;
        }

        imap.search(["UNSEEN"], (err: any, results: any[]) => {
          if (err || !results || results.length === 0) {
            imap.end();
            resolve();
            return;
          }

          const toProcess = results.slice(0, 20);
          let processed = 0;

          const f = imap.fetch(toProcess, { bodies: "", markSeen: true });

          f.on("message", (msg: any) => {
            let rawData = "";

            msg.on("body", (stream: Readable) => {
              stream.on("data", (chunk: Buffer) => {
                rawData += chunk.toString("utf8");
              });
            });

            msg.once("end", async () => {
              processed++;
              try {
                const parsed = parseRawEmail(rawData);
                if (parsed) {
                  await createTicketFromEmail(companyId, parsed);
                }
              } catch (e: any) {
                console.error(`[EmailPoller] Error processing email for company ${companyId}:`, e.message);
              }

              if (processed >= toProcess.length) {
                imap.end();
                resolve();
              }
            });
          });

          f.once("error", (err: any) => {
            console.error(`[EmailPoller] Fetch error:`, err.message);
            imap.end();
            resolve();
          });

          f.once("end", () => {
            if (processed >= toProcess.length) {
              imap.end();
              resolve();
            }
          });
        });
      });
    });

    imap.once("error", (err: any) => {
      console.error(`[EmailPoller] Company ${companyId} connection error:`, err.message);
      resolve();
    });

    imap.once("end", () => resolve());

    try {
      imap.connect();
    } catch (err: any) {
      console.error(`[EmailPoller] Company ${companyId} connect failed:`, err.message);
      resolve();
    }
  });
}

function parseRawEmail(raw: string): ParsedEmail | null {
  try {
    const headerEnd = raw.indexOf("\r\n\r\n");
    if (headerEnd === -1) return null;

    const headers = raw.substring(0, headerEnd);
    const body = raw.substring(headerEnd + 4);

    const getHeader = (name: string) => {
      const regex = new RegExp(`^${name}:\\s*(.+?)$`, "mi");
      const match = headers.match(regex);
      return match ? match[1].trim() : "";
    };

    const from = getHeader("From");
    const subject = getHeader("Subject") || "بدون موضوع";
    const messageId = getHeader("Message-ID") || getHeader("Message-Id") || "";
    const dateStr = getHeader("Date");

    let fromEmail = from;
    let fromName = from;
    const emailMatch = from.match(/<([^>]+)>/);
    if (emailMatch) {
      fromEmail = emailMatch[1];
      fromName = from.replace(/<[^>]+>/, "").replace(/"/g, "").trim() || fromEmail;
    }

    let textBody = body;
    if (body.includes("Content-Type: text/plain")) {
      const plainMatch = body.match(/Content-Type: text\/plain[^\r\n]*\r\n(?:Content-Transfer-Encoding:[^\r\n]*\r\n)?\r\n([\s\S]*?)(?:\r\n--|\Z)/);
      if (plainMatch) textBody = plainMatch[1];
    }

    textBody = textBody
      .replace(/<[^>]+>/g, "")
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .trim()
      .substring(0, 5000);

    return {
      from: fromEmail,
      fromName,
      subject,
      body: textBody || "محتوى البريد فارغ",
      date: dateStr ? new Date(dateStr) : new Date(),
      messageId,
    };
  } catch {
    return null;
  }
}

async function createTicketFromEmail(companyId: number, email: ParsedEmail) {
  const existingResult = await db.execute(sql`
    SELECT id FROM tickets
    WHERE company_id = ${companyId}
      AND customer_email = ${email.from}
      AND subject = ${email.subject}
      AND created_at > NOW() - INTERVAL '1 hour'
    LIMIT 1
  `);
  const existingRows = existingResult.rows || [];

  if (existingRows.length > 0) {
    const ticketId = (existingRows[0] as { id: number }).id;
    await db.insert(notes).values({
      company_id: companyId,
      ticket_id: ticketId,
      author_name: email.fromName,
      content: email.body,
      type: "public",
    });
    await db.execute(sql`UPDATE tickets SET updated_at = NOW() WHERE id = ${ticketId}`);
    return;
  }

  const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  const slaHours = row?.sla_default_hours || 24;
  const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000);

  const insertResult = await db.execute(sql`
    INSERT INTO tickets (company_id, ticket_number, subject, customer_name, customer_email, channel, priority, status, description, sla_deadline)
    SELECT ${companyId},
      COALESCE(MAX(ticket_number), 0) + 1,
      ${email.subject},
      ${email.fromName},
      ${email.from},
      'email', 'normal', 'open',
      ${email.body.substring(0, 2000)},
      ${slaDeadline}
    FROM tickets WHERE company_id = ${companyId}
    RETURNING id, ticket_number
  `);
  const ticket = insertResult.rows[0] as unknown as { id: number; ticket_number: number };

  await db.insert(notes).values({
    company_id: companyId,
    ticket_id: ticket.id,
    author_name: email.fromName,
    content: email.body,
    type: "public",
  });

  console.log(`[EmailPoller] Created ticket #${ticket.ticket_number} from ${email.from} for company ${companyId}`);
}

export function startEmailPoller() {
  cron.schedule("*/5 * * * *", async () => {
    try {
      const allCompanies = await db.select().from(companies);
      for (const company of allCompanies) {
        try {
          await pollCompanyEmail(company.id, company.name);
        } catch (err: any) {
          console.error(`[EmailPoller] Company ${company.id} error:`, err.message);
        }
      }
    } catch (err: any) {
      console.error("[EmailPoller] Error:", err.message);
    }
  });

  console.log("[EmailPoller] Started (checks every 5 minutes)");
}
