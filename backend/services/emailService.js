import dotenv from "dotenv";

dotenv.config();

/**
 * Sends an email notification to a student using EmailJS REST API
 * @param {string} toEmail - Student's email address
 * @param {string} studentName - Student's full name
 * @param {string} moduleName - Name of the module
 * @param {string} date - Date of the session
 * @returns {Promise<boolean>} Resolves to true if email sent successfully
 */
export const sendAbsenceEmail = async (toEmail, studentName, moduleName, date) => {
  try {
    const emailSubject = `🚨 Absence Notification: ${moduleName}`;
    
    // Designed HTML email layout matching G.S NYAGATARE Secondary School branding
    const htmlLayout = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; color: #334155; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 20px auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          <div style="background-color: #003366; color: #ffffff; padding: 25px; text-align: center; position: relative;">
            <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; opacity: 0.85; margin-bottom: 5px;">Groupe Scolaire Nyagatare (G.S NYAGATARE)</div>
            <div style="font-size: 20px; font-weight: 700; letter-spacing: 0.5px;">Student Retention & Warning Deck</div>
            <div style="height: 4px; background-color: #FFCC00; width: 100%; position: absolute; bottom: 0; left: 0;"></div>
          </div>
          <div style="padding: 30px;">
            <div style="font-size: 16px; font-weight: 600; margin-bottom: 20px; color: #0f172a;">Dear ${studentName},</div>
            <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 15px; border-radius: 6px; margin-bottom: 25px;">
              <div style="font-size: 14px; font-weight: 700; color: #b91c1c; margin-bottom: 5px;">⚠️ Absence Advisory</div>
              <div style="font-size: 13px; color: #7f1d1d; line-height: 1.5;">
                Our records indicate that you were marked <strong>Absent</strong> for the module session listed below.
              </div>
            </div>
            
            <p style="font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 20px;">
              Class attendance directly impacts your academic progress and is a critical factor in our predictive dropout risk models.
            </p>
            
            <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
              <tr>
                <td style="padding: 12px 20px; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 600; color: #64748b; width: 120px;">Module:</td>
                <td style="padding: 12px 20px; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 500; color: #0f172a;">${moduleName}</td>
              </tr>
              <tr>
                <td style="padding: 12px 20px; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 600; color: #64748b;">Date:</td>
                <td style="padding: 12px 20px; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 500; color: #0f172a;">${date}</td>
              </tr>
              <tr>
                <td style="padding: 12px 20px; font-size: 14px; font-weight: 600; color: #64748b;">Status:</td>
                <td style="padding: 12px 20px; font-size: 14px; font-weight: 700; color: #ef4444; text-transform: uppercase;">Absent</td>
              </tr>
            </table>
            
            <p style="font-size: 13px; line-height: 1.6; color: #64748b; margin-top: 25px;">
              If your overall course attendance falls below the mandatory <strong>80% threshold</strong>, your profile will be flagged for administrative counseling review. Please consult with your lecturer to stay caught up on course materials.
            </p>
          </div>
          <div style="background-color: #f1f5f9; padding: 20px 30px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; line-height: 1.5;">
            This is an automated retention notice. Please do not reply directly to this message.<br>
            © ${new Date().getFullYear()} G.S NYAGATARE Student Services Department.
          </div>
        </div>
      </div>
    `;

    const plainTextMessage = `Dear ${studentName},\n\nYou were marked Absent for the module session in "${moduleName}" recorded on ${date}.\n\nConsistent class presence is critical for academic success. If your attendance drops below 80%, it will flag your profile for counselling review.\n\nBest regards,\nG.S NYAGATARE Retention & Warning Office`;

    const payload = {
      service_id: process.env.EMAILJS_SERVICE_ID,
      template_id: process.env.EMAILJS_TEMPLATE_ID,
      user_id: process.env.EMAILJS_PUBLIC_KEY,
      accessToken: process.env.EMAILJS_PRIVATE_KEY,
      template_params: {
        // Broad template placeholders to cover standard variables
        subject: emailSubject,
        student_name: studentName,
        student_email: toEmail,
        to_name: studentName,
        to_email: toEmail,
        module_name: moduleName,
        session_date: date,
        from_name: "G.S NYAGATARE Retention Office",
        
        // Body template placeholders for generic rich templates (e.g. {{message}} or {{message_html}})
        message: plainTextMessage,
        message_html: htmlLayout,
        content: plainTextMessage,
        html_content: htmlLayout
      },
    };

    console.log(`[EMAILJS SENDING] Triggering EmailJS request for ${toEmail}...`);

    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      console.log(`[EMAILJS SUCCESS] Email successfully sent to ${toEmail}!`);
      return true;
    } else {
      const errorText = await response.text();
      console.error(`[EMAILJS ERROR] Status: ${response.status}. Reason: ${errorText}`);
      return false;
    }
  } catch (error) {
    console.error(`[EMAILJS EXCEPTION] Failed to send email to ${toEmail}:`, error.message);
    return false;
  }
};

export const isEmailConfigured = () =>
  Boolean(process.env.EMAILJS_SERVICE_ID && process.env.EMAILJS_TEMPLATE_ID && process.env.EMAILJS_PUBLIC_KEY);

const escapeHtml = (text) =>
  String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// EmailJS accepts one request per second, so emails leave one after the other.
const EMAIL_GAP_MS = 1100;
let lastEmail = Promise.resolve();
const inTurn = (send) => {
  const result = lastEmail.then(send);
  lastEmail = result.catch(() => {}).then(() => new Promise((r) => { setTimeout(r, EMAIL_GAP_MS); }));
  return result;
};

/**
 * Sends a student-issue notification email to all registered parent emails (father & mother).
 */
export const sendParentIssueEmail = async ({
  toEmails = [],
  parentName = "Parent / Guardian",
  studentName = "Student",
  issueTitle = "Student Academic / Attendance Notice",
  issueTitleRw = "Ubutumwa bw'ishuri",
  issueDetails = "",
  attendance,
  avgGrade,
  replyTo = "",
  schoolPhone = "",
}) => {
  const phoneNote = schoolPhone ? ` (${schoolPhone})` : "";
  const uniqueEmails = Array.from(
    new Set(
      (Array.isArray(toEmails) ? toEmails : [toEmails])
        .map((e) => String(e || "").trim())
        .filter((e) => e.includes("@"))
    )
  );
  if (uniqueEmails.length === 0) return { attempted: [], sent: [] };

  if (!isEmailConfigured()) return { attempted: uniqueEmails, sent: [], error: "Email provider is not configured." };

  const sent = [];
  let error = "";
  for (const toEmail of uniqueEmails) {
    const plainTextMessage = [
      `Muraho / Dear ${parentName},`,
      ``,
      `Umunyeshuri / Student: ${studentName}`,
      `${issueTitleRw} / ${issueTitle}`,
      issueDetails,
      attendance !== undefined ? `Ubwitabire / Attendance: ${attendance}%` : "",
      avgGrade !== undefined ? `Amanota / Marks: ${avgGrade}%` : "",
      ``,
      `Mwavugana n'umwarimu cyangwa umuyobozi w'ishuri${phoneNote}.`,
      `Please contact the class teacher or the Head Teacher${phoneNote}.`,
      `G.S NYAGATARE Administration`,
    ]
      .filter(Boolean)
      .join("\n");

    const htmlLayout = `
      <div style="font-family: 'Segoe UI', Tahoma, sans-serif; background:#f8fafc; padding:20px; color:#1e293b;">
        <div style="max-width:600px; margin:0 auto; background:#fff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden;">
          <div style="background:#08439E; color:#fff; padding:20px 24px; border-bottom:4px solid #059669;">
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; opacity:0.85;">Groupe Scolaire Nyagatare (G.S NYAGATARE)</div>
            <div style="font-size:18px; font-weight:700; margin-top:4px;">${escapeHtml(`${issueTitleRw} / ${issueTitle}`)}</div>
          </div>
          <div style="padding:24px;">
            <p style="font-size:14px;">Muraho / Dear <strong>${escapeHtml(parentName)}</strong>,</p>
            <p style="font-size:14px; line-height:1.6;">Umunyeshuri / Student: <strong>${escapeHtml(studentName)}</strong></p>
            <div style="background:#f1f5f9; border-left:4px solid #059669; padding:12px 16px; border-radius:6px; margin:16px 0; font-size:13px; white-space:pre-line;">
              ${escapeHtml(issueDetails || issueTitle)}
            </div>
            ${
              attendance !== undefined || avgGrade !== undefined
                ? `<p style="font-size:13px; color:#475569;">Ubwitabire / Attendance: <strong>${attendance ?? "—"}%</strong> &bull; Amanota / Marks: <strong>${avgGrade ?? "—"}%</strong></p>`
                : ""
            }
            <p style="font-size:12px; color:#64748b; margin-top:20px;">Together for a Better Future &bull; G.S NYAGATARE, Nyagatare District</p>
          </div>
        </div>
      </div>
    `;

    try {
      const response = await inTurn(() => fetch(process.env.EMAILJS_API_URL || "https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          service_id: process.env.EMAILJS_SERVICE_ID,
          template_id: process.env.EMAILJS_TEMPLATE_ID,
          user_id: process.env.EMAILJS_PUBLIC_KEY,
          accessToken: process.env.EMAILJS_PRIVATE_KEY,
          template_params: {
            subject: `G.S NYAGATARE (${studentName}): ${issueTitleRw} / ${issueTitle}`,
            to_name: parentName,
            to_email: toEmail,
            student_name: studentName,
            from_name: "G.S NYAGATARE Early Warning System",
            reply_to: replyTo,
            message: plainTextMessage,
            message_html: htmlLayout,
            content: plainTextMessage,
            html_content: htmlLayout,
          },
        }),
      }));
      if (response.ok) sent.push(toEmail);
      else error = `Email provider: ${(await response.text()).slice(0, 200) || `HTTP ${response.status}`}`;
    } catch (err) {
      error = err.message;
      console.error(`[PARENT EMAIL ERROR] ${toEmail}:`, err.message);
    }
  }
  return { attempted: uniqueEmails, sent, error };
};
