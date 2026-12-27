// Retention Desk settings. Safe to edit on GitHub: open this file, click the pencil, change the address, commit.
// apiBase is the address of the write-back Worker. It is https://retention-desk-api.<subdomain>.workers.dev
// If you rename the workers.dev subdomain in Cloudflare, put the new subdomain here. Allow about 10 minutes.
// Leave it empty ('') to switch saving back to "this browser only".
window.RD_CONFIG = {
  apiBase: 'https://retention-desk-api.retention-desk-apiworkersdev.workers.dev'
};
