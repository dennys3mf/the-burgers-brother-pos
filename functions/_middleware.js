const MALICIOUS_PATH_RE = /(?:^|\/)(?:\.env(?:\.|$)|\.git(?:\/|$)|\.htaccess|\.htpasswd|wp-(?:admin|login|content|includes)|xmlrpc\.php|phpmyadmin|pma|cgi-bin|webshell|backdoor|(?:shell|cmd)\.(?:php|phtml|asp|aspx|jsp|cgi|pl|py|sh)|(?:c99|r57)\.php)|\.(?:php|phtml|asp|aspx|jsp|cgi|pl|py|sh|exe|dll|bat)$/i;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), usb=(), payment=(), geolocation=(self)',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
};

function withSecurityHeaders(response, path) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  if (path.startsWith('/api/') || path.startsWith('/personal') || path.startsWith('/pos-app')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context) {
  const { request } = context;
  const method = request.method.toUpperCase();
  if (method === 'TRACE' || method === 'TRACK') {
    return withSecurityHeaders(new Response('Method Not Allowed', { status: 405 }), '/');
  }

  let pathname = '/';
  try {
    const url = new URL(request.url);
    pathname = decodeURIComponent(url.pathname);
    if (request.url.length > 4096 || url.pathname.includes('\0') || url.search.includes('\0')) {
      return withSecurityHeaders(new Response('Forbidden', { status: 403 }), pathname);
    }
  } catch {
    return withSecurityHeaders(new Response('Bad Request', { status: 400 }), '/');
  }

  if (
    MALICIOUS_PATH_RE.test(pathname) ||
    pathname.includes('..') ||
    /(?:^|[\\/])\.\.(?:[\\/]|$)|%2e%2e/i.test(request.url)
  ) {
    return withSecurityHeaders(new Response('Forbidden', { status: 403 }), pathname);
  }

  const response = await context.next();
  return withSecurityHeaders(response, pathname);
}
