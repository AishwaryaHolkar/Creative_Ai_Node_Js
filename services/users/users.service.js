import { execFile } from "child_process";
import { promisify } from "util";
import {getSecureData} from "../../models/common.js";
import fs from "fs/promises";
const execFileAsync = promisify(execFile);

export const setupCustomDomainSSL = async (domain) => {
  try {
    console.log(`🔐 Setting up custom domain SSL: ${domain}`);

    const proxyPort = "4500";

    const apacheConfigPath = `/etc/apache2/sites-available/${domain}.conf`;

    // 1. Create Apache VirtualHost dynamically
    const apacheConfig = `
<VirtualHost *:80>
    ServerName ${domain}
    ServerAlias www.${domain}

    ProxyPreserveHost On

    ProxyPass / http://127.0.0.1:${proxyPort}/
    ProxyPassReverse / http://127.0.0.1:${proxyPort}/

    ErrorLog \${APACHE_LOG_DIR}/${domain}-error.log
    CustomLog \${APACHE_LOG_DIR}/${domain}-access.log combined
</VirtualHost>
`;

    await fs.writeFile(
      apacheConfigPath,
      apacheConfig.trim(),
      "utf8"
    );

    console.log(`✅ Apache config created: ${apacheConfigPath}`);

    // 2. Enable site
    await execFileAsync(
      "a2ensite",
      [`${domain}.conf`],
      { timeout: 30000 }
    );

    console.log(`✅ Apache site enabled: ${domain}`);

    // 3. Validate Apache config
    const { stdout: configOutput } = await execFileAsync(
      "apache2ctl",
      ["configtest"],
      { timeout: 30000 }
    );

    console.log("Apache config test:", configOutput);

    // 4. Reload Apache
    await execFileAsync(
      "systemctl",
      ["reload", "apache2"],
      { timeout: 30000 }
    );

    console.log("✅ Apache reloaded");

    // 5. Issue SSL certificate
    const { stdout, stderr } = await execFileAsync(
      "certbot",
      [
        "--apache",
        "-d",
        domain,
        "--non-interactive",
        "--agree-tos",
        "--register-unsafely-without-email",
        "--redirect",
      ],
      {
        timeout: 120000,
      }
    );

    console.log("Certbot stdout:", stdout);

    if (stderr) {
      console.log("Certbot stderr:", stderr);
    }

    // 6. Final Apache config test
    const { stdout: finalConfig } = await execFileAsync(
      "apache2ctl",
      ["configtest"],
      { timeout: 30000 }
    );

    console.log("Final Apache config:", finalConfig);

    // 7. Final reload
    await execFileAsync(
      "systemctl",
      ["reload", "apache2"],
      { timeout: 30000 }
    );

    console.log(`✅ SSL successfully configured: ${domain}`);

    return {
      success: true,
      domain,
      message: "SSL configured successfully",
    };

  } catch (error) {
    console.error(
      `❌ SSL setup failed for ${domain}:`,
      error.message
    );

    return {
      success: false,
      domain,
      message: error.message,
      error: error.stderr || error.stdout || null,
    };
  }
};


export const getCustomDomainByHost = async (host) => {
  try {
    const normalizedHost = host
      .toLowerCase()
      .trim()
      .replace(/^www\./, "");

    const domainData = await getSecureData(
      "custom_domains",
      `WHERE domain = ?
       AND status = 'active'
       LIMIT 1`,
      [normalizedHost]
    );

    if (!domainData.length) {
      return null;
    }

    return domainData[0];

  } catch (error) {
    console.error("Get custom domain by host error:", error);
    throw error;
  }
};



