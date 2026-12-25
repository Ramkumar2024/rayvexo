import crypto from 'crypto';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(__dirname, 'dist');
const SITE_ROOT = fs.existsSync(path.join(DIST_DIR, 'index.html')) ? DIST_DIR : __dirname;
const DATA_DIR = path.resolve(__dirname, 'data');
const ENQUIRIES_FILE = path.join(DATA_DIR, 'enquiries.jsonl');

const ALLOWED_SERVICES = new Set([
  'Website Development',
  'SEO Services',
  'Digital Marketing',
  'AI Calling & Automation',
  'Custom Digital Solutions',
  'Other / Consultation',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Lightweight per-IP rate limiting for the contact endpoint
const rateBucket = new Map<string, number[]>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 6;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (rateBucket.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBucket.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateBucket.set(ip, recent);
  return false;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

function isSafeWebhookUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function forwardToWebhook(record: Record<string, string>): Promise<void> {
  const webhookUrl = (process.env.CONTACT_WEBHOOK_URL || '').trim();
  if (!isSafeWebhookUrl(webhookUrl)) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(record),
      signal: controller.signal,
    });
  } catch {
    // Non-fatal: the enquiry is already durably saved in enquiries.jsonl
  } finally {
    clearTimeout(timer);
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({limit: '32kb'}));

// Handle invalid JSON payloads gracefully
app.use((err: Error & {status?: number}, _req: Request, res: Response, next: NextFunction) => {
  if (err && err.status === 400) {
    res.status(400).json({success: false, error: 'Invalid request body format.'});
    return;
  }
  next(err);
});

app.post('/api/contact', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (isRateLimited(clientIp)) {
    res.status(429).json({
      success: false,
      error: 'Too many submissions in a short time. Please wait a few minutes or message us on WhatsApp.',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  // Honeypot field check: silently accept without storing automated spam
  if (cleanText(body.website, 200)) {
    res.status(200).json({success: true, message: 'Enquiry received.'});
    return;
  }

  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 160);
  const phone = cleanText(body.phone, 32);
  const businessName = cleanText(body.businessName, 140);
  const service = cleanText(body.service, 80);
  const message = cleanText(body.message, 2500);

  if (name.length < 2) {
    res.status(400).json({success: false, error: 'Please enter your full name.'});
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({success: false, error: 'Please enter a valid email address.'});
    return;
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15) {
    res.status(400).json({success: false, error: 'Please enter a valid phone or WhatsApp number.'});
    return;
  }
  if (!ALLOWED_SERVICES.has(service)) {
    res.status(400).json({success: false, error: 'Please choose a valid service option.'});
    return;
  }
  if (message.length < 15) {
    res.status(400).json({
      success: false,
      error: 'Please share a brief description of your project (at least 15 characters).',
    });
    return;
  }

  const referenceId = `RX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const record = {
    referenceId,
    submittedAt: new Date().toISOString(),
    name,
    email,
    phone,
    businessName,
    service,
    message,
  };

  try {
    fs.mkdirSync(DATA_DIR, {recursive: true});
    fs.appendFileSync(ENQUIRIES_FILE, `${JSON.stringify(record)}\n`, {encoding: 'utf8', mode: 0o600});
  } catch {
    res.status(500).json({
      success: false,
      error: 'We could not save your enquiry right now. Please try again or reach us on WhatsApp.',
    });
    return;
  }

  void forwardToWebhook(record);

  res.status(201).json({
    success: true,
    referenceId,
    message: 'Your enquiry has been saved.',
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ok: true});
});

// Block access to server source, data, config, and hidden files
const BLOCKED_PREFIXES = ['/data', '/src', '/node_modules', '/.env', '/.git', '/server.ts', '/package'];
app.use((req: Request, res: Response, next: NextFunction) => {
  const reqPath = req.path.toLowerCase();
  if (BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`))) {
    res.status(404).sendFile(path.join(SITE_ROOT, '404.html'));
    return;
  }
  if (reqPath.endsWith('.ts') || reqPath.endsWith('.tsx') || reqPath.endsWith('.jsonl')) {
    res.status(404).sendFile(path.join(SITE_ROOT, '404.html'));
    return;
  }
  next();
});

// Serve static assets with sensible caching headers
app.use(
  '/assets',
  express.static(path.join(SITE_ROOT, 'assets'), {
    maxAge: '7d',
    etag: true,
  })
);

const ALLOWED_STATIC_FILES = new Map<string, string>([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/privacy-policy', 'privacy-policy.html'],
  ['/privacy-policy.html', 'privacy-policy.html'],
  ['/terms-and-conditions', 'terms-and-conditions.html'],
  ['/terms-and-conditions.html', 'terms-and-conditions.html'],
  ['/404', '404.html'],
  ['/404.html', '404.html'],
  ['/robots.txt', 'robots.txt'],
  ['/sitemap.xml', 'sitemap.xml'],
  ['/about', path.join('about', 'index.html')],
  ['/about/', path.join('about', 'index.html')],
  ['/about/index.html', path.join('about', 'index.html')],
  ['/contact', path.join('contact', 'index.html')],
  ['/contact/', path.join('contact', 'index.html')],
  ['/contact/index.html', path.join('contact', 'index.html')],
  ['/services/website-development', path.join('services', 'website-development.html')],
  ['/services/website-development.html', path.join('services', 'website-development.html')],
  ['/services/digital-marketing', path.join('services', 'digital-marketing.html')],
  ['/services/digital-marketing.html', path.join('services', 'digital-marketing.html')],
  ['/services/seo-services', path.join('services', 'seo-services.html')],
  ['/services/seo-services.html', path.join('services', 'seo-services.html')],
  ['/services/ai-automation', path.join('services', 'ai-automation.html')],
  ['/services/ai-automation.html', path.join('services', 'ai-automation.html')],
  ['/services/digital-solutions', path.join('services', 'digital-solutions.html')],
  ['/services/digital-solutions.html', path.join('services', 'digital-solutions.html')],
]);

app.get('*', (req: Request, res: Response) => {
  const rel = ALLOWED_STATIC_FILES.get(req.path);
  if (rel) {
    const resolved = path.resolve(SITE_ROOT, rel);
    if (resolved.startsWith(SITE_ROOT + path.sep) && fs.existsSync(resolved)) {
      res.sendFile(resolved);
      return;
    }
  }
  const notFound = path.resolve(SITE_ROOT, '404.html');
  if (fs.existsSync(notFound)) {
    res.status(404).sendFile(notFound);
    return;
  }
  res.status(404).type('text/plain').send('404 Not Found');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Rayvexo server running on http://localhost:${PORT}`);
});
