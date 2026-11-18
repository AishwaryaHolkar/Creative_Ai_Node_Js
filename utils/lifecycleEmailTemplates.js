// utils/lifecycleEmailTemplates.js
// 11 Modern Lifecycle HTML Email Templates for Creative AI

const HOSTED_LOGO = "https://api.creativethoughts.ai/logo_creative.png";

function sanitize(val, fallback = "") {
  return val ? String(val).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])) : fallback;
}

export function getWelcomeEmailHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/main";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/main";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to Creative AI</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <!-- Outer Background Canvas -->
  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <!-- Main Elevated Email Card (600px Max) -->
        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.04); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">Account Activated</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 16px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Welcome to Creative AI, ${userName} 👋
                    </h1>

                    <p
                      style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569; font-weight: 400;">
                      Your AI development workspace is ready. You can now build complete web applications, stunning
                      landing pages, and production code in seconds—without starting from scratch.
                    </p>

                    <!-- PRIMARY CTA BUTTON (CLEAN STRIPE/APPLE STYLE ROUNDED) -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
                      <tr>
                        <td align="center">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Create Your First Project</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Create Your First Project &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                          
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                            <tr>
                              <td>
                                <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                                <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                              </td>
                            </tr>
                          </table>

                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                            <tr>
                              <td style="font-size: 13px;">
                                <table width="100%" border="0" cellpadding="0" cellspacing="0">
                                  <tr>
                                    <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                      <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                                    </td>
                                    <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                      <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                                    </td>
                                    <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                      <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                                    </td>
                                    <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                      <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>

                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                                &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
      </td>
    </tr>
  </table>

</body>

</html>`;
}

export function getFreeCredits1HrHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/main";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/main";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You've Got 50 Free AI Credits — Start Building!</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">🎁
                        Free Plan — 50 Free Credits on Signup</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      You've got free credits — start your first build ✨
                    </h1>

                    <!-- Highlight Card -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 24px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Start Building Now</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Start Building Now &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getCreditsReminder24HrHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/main";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/main";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You Still Have Free Credits Available</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">Unused
                        Workspace Credits</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      You still have free credits available 🚀
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, your Creative AI credits are active and ready whenever inspiration strikes. You
                      can turn any idea into a fully functional web app or landing page in minutes.
                    </p>

                    <!-- STATUS CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 22px 24px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Create Project</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Create Project &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getProjectStartedHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/dashboard";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/dashboard";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your First Creative AI Project Has Started</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">🎉
                        Milestone Unlocked</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your first project has started
                    </h1>

                    <!-- CELEBRATION BOX -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <div style="font-size: 15px; font-weight: 800; color: #0f172a;">You are officially building
                            with AI.</div>
                          <div style="font-size: 13px; color: #475569; margin-top: 4px;">Project Title: <strong
                              style="color: #0f172a;">"${projectName}"</strong></div>
                        </td>
                      </tr>
                    </table>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, Creative AI has initialized your build pipeline. Your full-stack architecture,
                      styling, and database structures are being generated according to your prompt.
                    </p>

                    <!-- STEPS PROGRESS DISPLAY -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="border: 1px solid #e2e8f0; border-radius: 14px; background-color: #f8fafc; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 24px 26px;">
                          <div
                            style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 16px;">
                            Build Lifecycle</div>

                          <!-- Step 1 Complete -->
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 14px;">
                            <tr>
                              <td width="30" style="vertical-align: middle;">
                                <div
                                  style="background-color: #1EA1F2; color: #ffffff; width: 24px; height: 24px; border-radius: 50%; text-align: center; font-size: 13px; font-weight: 800; line-height: 24px;">
                                  ✓</div>
                              </td>
                              <td style="vertical-align: middle; color: #0f172a; font-size: 14px; font-weight: 700;">
                                1. Prompt Received <span
                                  style="font-size: 12px; color: #1EA1F2; font-weight: 600; margin-left: 8px;">(Completed)</span>
                              </td>
                            </tr>
                          </table>

                          <!-- Step 2 In Progress -->
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 14px;">
                            <tr>
                              <td width="30" style="vertical-align: middle;">
                                <div
                                  style="background-color: #1EA1F2; color: #ffffff; width: 24px; height: 24px; border-radius: 50%; text-align: center; font-size: 13px; font-weight: 800; line-height: 24px;">
                                  2</div>
                              </td>
                              <td style="vertical-align: middle; color: #0f172a; font-size: 14px; font-weight: 700;">
                                2. AI Generating App <span
                                  style="font-size: 12px; color: #1EA1F2; font-weight: 700; margin-left: 8px;">⚡ In
                                  Progress...</span>
                              </td>
                            </tr>
                          </table>

                          <!-- Step 3 Pending -->
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Continue Building</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Continue Building &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getBuildSuccessHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/dashboard";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/dashboard";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Project is Ready</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">✓
                        Build Finished Successfully</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your AI project is complete 🎉
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, Creative AI has completed building <strong
                        style="color: #0f172a;">"${projectName}"</strong>. All components, styling, and application
                      logic are rendered and ready for review.
                    </p>

                    <!-- HIGHLIGHT CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <div
                            style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2; margin-bottom: 6px;">
                            Output Ready</div>
                          <div style="font-size: 18px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">
                            ${projectName}</div>
                          <div style="font-size: 13px; color: #475569; line-height: 20px;">
                            Clean standard code • Responsive layout • 100% Code ownership
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- THREE ACTION BUTTONS -->
                    <div style="font-size: 15px; font-weight: 800; color: #0f172a; margin-bottom: 16px;">Next steps for your project:</div>
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td style="padding-bottom: 10px;">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="width: 100%;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:510px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Preview Project &rarr;</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Preview Project &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-bottom: 10px;">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="width: 100%;">
                            <tr>
                              <td align="center" bgcolor="#ffffff" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${downloadUrl}" style="height:50px;v-text-anchor:middle;width:510px;" arcsize="100%" strokecolor="#1EA1F2" fill="f">
                                  <w:anchorlock/>
                                  <center style="color:#1EA1F2;font-family:sans-serif;font-size:15px;font-weight:700;">Download Zip</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${downloadUrl}" target="_blank" class="btn-full"
                                  style="background-color: #ffffff; border: 1px solid #1EA1F2; border-radius: 99px; color: #1EA1F2; display: block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; ">
                                  Download Zip
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="width: 100%;">
                            <tr>
                              <td align="center" bgcolor="#ffffff" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${downloadUrl}" style="height:50px;v-text-anchor:middle;width:510px;" arcsize="100%" strokecolor="#e2e8f0" fill="f">
                                  <w:anchorlock/>
                                  <center style="color:#0f172a;font-family:sans-serif;font-size:15px;font-weight:700;">Deploy Now 🚀</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${downloadUrl}" target="_blank" class="btn-full"
                                  style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 99px; color: #0f172a; display: block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; ">
                                  Deploy Now 🚀
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- TRUST BADGES -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 36px;">
                <tr>
                  <td style="border-top: 1px solid #f1f5f9; border-bottom: 1px solid #f1f5f9; padding: 18px 0;">
                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="mobile-stack" align="center" style="font-size: 13px; font-weight: 600; color: #475569; padding: 4px 0;">
                          <span style="color: #1EA1F2; font-weight: 700;">⚡</span> Clean Code Standard
                        </td>
                        <td class="mobile-stack" align="center" style="font-size: 13px; font-weight: 600; color: #475569; padding: 4px 0;">
                          <span style="color: #1EA1F2; font-weight: 700;">🔒</span> 100% Ownership
                        </td>
                        <td class="mobile-stack" align="center" style="font-size: 13px; font-weight: 600; color: #475569; padding: 4px 0;">
                          <span style="color: #1EA1F2; font-weight: 700;">🌐</span> Instant Deployment
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

            </td>
          </tr>
          <!-- FOOTER ROW (Inside container-card to stay within 600px width) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                <tr>
                  <td>
                    <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                    <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                  </td>
                </tr>
              </table>

              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                <tr>
                  <td style="font-size: 13px;">
                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                          <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                        </td>
                        <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                          <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                        </td>
                        <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                          <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                        </td>
                        <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                          <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <table width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                    &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                    <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function getBuildFailedHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/dashboard";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/dashboard";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Build Interrupted - Retrying Build</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #fff5f5; border: 1px solid #fecaca; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #FF5745;">Build
                        Status Notice</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your build was interrupted
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, we encountered a temporary timeout while processing <strong
                        style="color: #0f172a;">"${projectName}"</strong>. Don't worry—your prompt and credits have
                      been saved.
                    </p>

                    <!-- ERROR DETAIL BOX -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #fff5f5; border: 1px solid #fecaca; border-left: 4px solid #FF5745; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <div style="font-size: 14px; font-weight: 800; color: #991b1b; margin-bottom: 4px;">System
                            Timeout (GPU Queue Busy)</div>
                          <div style="font-size: 13px; color: #7f1d1d; line-height: 19px;">
                            Error Code: <code
                              style="background-color: #fee2e2; padding: 2px 6px; border-radius: 4px; font-family: monospace;">BUILD_TIMEOUT_RETRY</code><br />
                            No credits were deducted for this run. You can retry with 1-click below.
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- PRIMARY CTA BUTTON -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Retry Build Now</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Retry Build Now 🔄
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getDownloadReminderHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/dashboard";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/dashboard";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Project is Ready to Download</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">Code
                        Download Available</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your project is ready to download 📦
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, your generated source code for <strong
                        style="color: #0f172a;">"${projectName}"</strong> is packaged and ready for export. Get full
                      local access to your codebase in a clean zip bundle.
                    </p>

                    <!-- CODE PACKAGE SUMMARY CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Download Project (Zip)</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Download Project (Zip) &darr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getDeploymentReminderHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/dashboard";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/dashboard";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Project is One Step Away From Launch</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">Final
                        Launch Step</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your project is one step away from launch 🚀
                    </h1>

                    <!-- MOTIVATION CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <div style="font-size: 17px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">"You
                            already built it. Now let the world see it."</div>
                          <div style="font-size: 13px; color: #475569;">Project Name: <strong
                              style="color: #0f172a;">${projectName}</strong></div>
                        </td>
                      </tr>
                    </table>

                    <p style="margin: 0 0 30px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, your project code is complete. Publish it live with 1-click cloud deployment or
                      connect your own domain in seconds.
                    </p>

                    <!-- PRIMARY CTA BUTTON -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Deploy Project Now</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Deploy Project Now &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- TRUST BADGES -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 36px;">
                <tr>
                  <td style="border-top: 1px solid #f1f5f9; border-bottom: 1px solid #f1f5f9; padding: 18px 0;">
                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getCreditsLowHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/my-plan";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/my-plan";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Creative AI Credits Are Running Low</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #fff5f5; border: 1px solid #fecaca; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #FF5745;">Workspace
                        Notice</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your Creative AI credits are running low
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, your current workspace credit balance has fallen below 20%. Keep building
                      without interruption by upgrading your plan or adding more credits.
                    </p>

                    <!-- REMAINING CREDITS CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #ffffff; border: 1px solid #e2e8f0; border-left: 4px solid #FF5745; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Upgrade Plan</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Upgrade Plan &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getCreditsExhaustedHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool/my-plan";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool/my-plan";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your AI Credits Have Been Used</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #fff5f5; border: 1px solid #fecaca; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #FF5745;">Limit
                        Reached</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your AI credits have been used
                    </h1>

                    <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      Hi ${userName}, you have used all available AI generation credits for this billing cycle. Your
                      existing projects are safe and saved in your workspace. Continue creating with more credits today.
                    </p>

                    <!-- HERO STATUS BOX -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background-color: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; color: #0f172a; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <div style="font-size: 17px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">Unlock
                            Unlimited AI Generation</div>
                          <div style="font-size: 13px; color: #475569; line-height: 20px;">
                            Upgrade to Pro for instant credit replenishment, priority GPU processing queues, and custom
                            domain hosting.
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- PRIMARY CTA BUTTON -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Upgrade Now</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Upgrade Now &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- BENEFITS OF UPGRADING -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="border-top: 1px solid #f1f5f9; padding-top: 24px;">
                    <h3 style="margin: 0 0 16px 0; font-size: 17px; font-weight: 800; color: #0f172a;">
                      What you unlock when you upgrade:
                    </h3>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}

export function getUserInactive7DaysHtml(data = {}) {
  const userName = sanitize(data.userName || data.name || "Creator", "Creator");
  const projectName = sanitize(data.projectName || data.clientProjectName || "Your Project", "Your Project");
  const previewUrl = data.previewUrl || "https://creativethoughts.ai/tool";
  const downloadUrl = data.downloadUrl || "https://creativethoughts.ai/tool";
  const creditsRemaining = data.creditsRemaining !== undefined ? data.creditsRemaining : 10;
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html
  PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">

<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your ideas are still waiting, ${userName}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  
  <style type="text/css">
    body, table, td, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    table {
      border-collapse: collapse !important;
    }
    body {
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      background-color: #f4f5f7;
      overflow-x: hidden;
    }
    @media screen and (max-width: 600px) {
      .email-wrapper {
        padding: 12px 8px !important;
      }
      .card-td {
        padding: 28px 20px !important;
      }
      .hero-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }
      .btn-full-wrap {
        width: 100% !important;
      }
      .btn-full {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
        border-radius: 0 0 15px 15px !important;
      }
      .footer-td {
        padding: 24px 20px 22px 20px !important;
      }
      .footer-nav-cell {
        display: inline-block !important;
        width: 48% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 6px 0 !important;
        border-left: none !important;
      }
      .footer-copy {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .status-row-r {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 10px !important;
      }
      .mobile-stack {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 12px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }
    }
  </style>
</head>

<body
  style="margin: 0; padding: 0; background-color: #f4f5f7; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden;">

  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f4f5f7; width: 100%; overflow-x: hidden;">
    <tr>
      <td class="email-wrapper" align="center" style="padding: 44px 16px 64px 16px;">

        <table class="container-card" width="100%" border="0" cellpadding="0" cellspacing="0"
          style="width: 600px; max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 20px 45px -10px rgba(0,0,0,0.06); text-align: left;">
          <tr>
            <td class="card-td" style="padding: 44px 44px 12px 44px;">

              <!-- BRAND HEADER: TOP CENTER LOGO -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center"
                    style="padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; text-align: center;">
                    <a href="https://creativethoughts.ai/" target="_blank"
                      style="text-decoration: none; display: inline-block;">
                      <img src="https://api.creativethoughts.ai/logo_creative.png" alt="Creative AI" width="190" height="42"
                        style="display: block; object-fit: contain; border: 0; width: 190px; height: 42px; margin: 0 auto;" />
                    </a>
                  </td>
                </tr>
              </table>

              <!-- HERO SECTION -->
              <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div
                      style="display: inline-block; background-color: #f0f9ff; border: 1px solid #bae6fd; border-radius: 99px; padding: 4px 14px; margin-bottom: 16px;">
                      <span
                        style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #1EA1F2;">We
                        Missed You &#128150;</span>
                    </div>

                    <h1 class="hero-title"
                      style="margin: 0 0 18px 0; font-size: 28px; line-height: 36px; font-weight: 800; color: #0f172a; letter-spacing: -0.6px;">
                      Your next big idea is one<br />click away, ${userName} &#128640;
                    </h1>

                    <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 26px; color: #475569;">
                      It's been a while since you last visited. Your workspace is exactly as you left it &mdash; all
                      your credits, drafts, and projects are safe and waiting.
                      <strong style="color: #0f172a;">Creative AI just got even faster and smarter</strong>, and we'd
                      love for you to experience it.
                    </p>

                    <!-- WORKSPACE STATUS CARD -->
                    <table width="100%" border="0" cellpadding="0" cellspacing="0"
                      style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); border: 1px solid #bae6fd; border-left: 4px solid #1EA1F2; border-radius: 12px; margin-bottom: 28px;">
                      <tr>
                        <td style="padding: 20px 22px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 28px;">
                      <tr>
                        <td align="center">
                          <table border="0" cellpadding="0" cellspacing="0" class="btn-full-wrap" style="margin: 0 auto;">
                            <tr>
                              <td align="center" bgcolor="#1EA1F2" style="border-radius: 99px;">
                                <!--[if mso]>
                                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${previewUrl}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="100%" stroke="f" fillcolor="#1EA1F2">
                                  <w:anchorlock/>
                                  <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:700;">Jump Back In</center>
                                </v:roundrect>
                                <![endif]-->
                                <!--[if !mso]><!-->
                                <a href="${previewUrl}" target="_blank" class="btn-full"
                                  style="background-color: #1EA1F2; border: 1px solid #1EA1F2; border-radius: 99px; color: #ffffff; display: inline-block; font-size: 15px; font-weight: 700; line-height: 50px; text-align: center; text-decoration: none; padding: 0 36px; -webkit-text-size-adjust: none; box-shadow: 0 8px 24px -4px rgba(30, 161, 242, 0.4);">
                                  Jump Back In &rarr;
                                </a>
                                <!--<![endif]-->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- FOOTER -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- FOOTER ROW (Separate TR to prevent overflow and negative margins) -->
          <tr>
            <td class="footer-td" style="background-color: #1EA1F2; border-radius: 0 0 15px 15px; padding: 28px 44px 26px 44px;">
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 16px;">
                      <tr>
                        <td>
                          <strong style="color: #ffffff; font-size: 15px; font-weight: 800; display: block; margin-bottom: 4px;">Need help?</strong>
                          <span style="color: rgba(255,255,255,0.9); font-size: 13px; line-height: 20px;">Our engineering team is here anytime. Visit our <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: underline; font-weight: 700;">Support Desk</a> or reply directly to this email.</span>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border-top: 1px solid rgba(255,255,255,0.25); padding: 12px 0; margin-bottom: 14px;">
                      <tr>
                        <td style="font-size: 13px;">
                          <table width="100%" border="0" cellpadding="0" cellspacing="0">
                            <tr>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px;">
                                <a href="https://creativethoughts.ai/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px;">Website</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/tool/dashboard" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Platform Tool</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/privacy-policy" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Privacy Policy</a>
                              </td>
                              <td class="footer-nav-cell" width="25%" style="text-align: center; padding: 0 4px; border-left: 1px solid rgba(255,255,255,0.3);">
                                <a href="https://creativethoughts.ai/terms-of-use" style="color: rgba(255,255,255,0.9); text-decoration: none; font-weight: 600; font-size: 13px;">Terms of Service</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td class="footer-copy" style="color: rgba(255,255,255,0.8); font-size: 12px; line-height: 20px; word-break: break-word; overflow-wrap: break-word;">
                          &copy; ${currentYear} Creative AI &mdash; All rights reserved.<br />
                                <a href="https://creativethoughts.ai/" style="color: rgba(255,255,255,0.85); text-decoration: underline; font-weight: 500;">https://creativethoughts.ai/</a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

</body>
</html>
`;
}
