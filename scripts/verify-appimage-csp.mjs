export function requireRendererSecurityPolicy(html, label, failures) {
  const csp = rendererSecurityPolicy(html);
  if (!csp) {
    failures.push(`${label} is missing a Content-Security-Policy meta tag`);
    return;
  }
  const requiredDirectives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "media-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "manifest-src 'self'",
  ];
  for (const directive of requiredDirectives) {
    if (!csp.includes(directive)) {
      failures.push(`${label} CSP is missing directive: ${directive}`);
    }
  }
  const scriptDirective = directiveValue(csp, "script-src");
  if (scriptDirective?.includes("'unsafe-inline'") || scriptDirective?.includes("'unsafe-eval'")) {
    failures.push(`${label} CSP allows unsafe script execution`);
  }
  const connectDirective = directiveValue(csp, "connect-src");
  if (connectDirective && allowsDevServerConnection(connectDirective)) {
    failures.push(`${label} CSP allows local dev-server connections`);
  }
}

function rendererSecurityPolicy(html) {
  const meta = html.match(
    /<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/iu,
  )?.[0];
  if (!meta) {
    return undefined;
  }
  return meta.match(/\bcontent=(["'])(.*?)\1/iu)?.[2];
}

function directiveValue(csp, directiveName) {
  return csp
    .split(";")
    .map((directive) => directive.trim())
    .find((directive) => directive.startsWith(`${directiveName} `));
}

function allowsDevServerConnection(directive) {
  return /\b(?:https?|wss?):\/\/(?:127\.0\.0\.1|0\.0\.0\.0|localhost|\[::1\])(?::\d+)?(?=$|[\s;])/iu.test(
    directive,
  );
}
