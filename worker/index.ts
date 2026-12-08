import { z } from 'zod';
import {
  AEVUM_DEFAULT_PAYER,
  AEVUM_EXPLORER_URL,
  AEVUM_FAUCET_URL,
  AEVUM_RPC_URL,
  TUSD8_CONTRACT,
} from '../src/core/constants';
import {
  assertAllowedRpcUrl,
  getAevumNetworkSnapshot,
  inspectAevumAccount,
  verifyAevumReceipt,
} from '../src/core/aevumRpc';
import {
  computeConfirmationOfPayee,
  computeInvoiceEscrowPayload,
  computeRailComparison,
} from '../src/core/invoiceEngine';

export interface Env {
  ASSETS: Fetcher;
  NULL_AI_GATEWAY?: Fetcher;
  GATEWAY_TOKEN?: string;
  AEVUM_RPC_URL?: string;
  PUBLIC_APP_URL?: string;
}

const ALLOWED_ORIGINS = new Set<string>([
  'https://aevumpay.admin-null0.workers.dev',
  'http://localhost:5173',
  'http://127.0.0.1:8787',
]);

const AccountInspectSchema = z
  .object({
    address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'Valid EVM address required'),
  })
  .strict();

const VerifyPayeeSchema = z
  .object({
    payeeLegalName: z.string().trim().min(2).max(120),
    payeeAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'Valid payee EVM address required'),
    payerAddress: z
      .string()
      .regex(/^0x[0-9a-fA-F]{40}$/, 'Valid payer EVM address required')
      .default(AEVUM_DEFAULT_PAYER),
    invoiceRef: z.string().trim().min(3).max(64),
    amountUsd: z.number().finite().min(1).max(10_000_000),
    expiryHours: z.number().finite().min(1).max(2160).default(72),
  })
  .strict();

const ReceiptVerifySchema = z
  .object({
    txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'Valid 32-byte transaction hash required'),
  })
  .strict();

const AiRiskBriefSchema = z
  .object({
    payeeLegalName: z.string().trim().min(2).max(120),
    payeeAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'Valid payee EVM address required'),
    invoiceRef: z.string().trim().min(3).max(64).default('INV-2026-1042'),
    amountUsd: z.number().finite().min(1).max(10_000_000).default(12500),
    expiryHours: z.number().finite().min(1).max(2160).default(72),
  })
  .strict();

const rateWindows = new Map<string, { count: number; windowStart: number }>();

function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateWindows.size > 2_000) {
    for (const [k, v] of rateWindows) {
      if (now - v.windowStart > windowMs) rateWindows.delete(k);
    }
  }
  const entry = rateWindows.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    rateWindows.set(key, { count: 1, windowStart: now });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - entry.windowStart)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function resolveRpcUrl(env: Env): string {
  const candidate = env.AEVUM_RPC_URL?.trim() || AEVUM_RPC_URL;
  return assertAllowedRpcUrl(candidate).toString();
}

function buildSecurityHeaders(request: Request, extra: Record<string, string> = {}): Headers {
  const headers = new Headers({
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://rpc-test.qday.info; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    Vary: 'Origin',
    ...extra,
  });

  const origin = request.headers.get('Origin');
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  return headers;
}

function jsonResponse(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = buildSecurityHeaders(request, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(body), { status, headers });
}

async function parseJsonBody(request: Request): Promise<unknown> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > 16_384) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
  }
  const text = await request.text();
  if (text.length > 16_384) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  return JSON.parse(text);
}

function sanitizePlainText(text: string): string {
  return text
    .replace(/\$\$[\s\S]*?\$\$/g, '')
    .replace(/\\\[[\s\S]*?\\\]/g, '')
    .replace(/\\\([\s\S]*?\\\)/g, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

interface GatewayResponse {
  choices?: Array<{ message?: { content?: string } }>;
  _null_gateway?: { model?: string; provider?: string; route?: string };
}

async function handleAiRiskBrief(request: Request, env: Env, body: z.infer<typeof AiRiskBriefSchema>): Promise<Response> {
  const token = env.GATEWAY_TOKEN?.trim();
  if (!token || !env.NULL_AI_GATEWAY) {
    return jsonResponse(
      request,
      {
        error: 'ai_gateway_unavailable',
        message: 'Null AI Gateway binding or GATEWAY_TOKEN is not configured on this Worker.',
      },
      503,
    );
  }

  const cop = await computeConfirmationOfPayee(body.payeeLegalName, body.payeeAddress);
  const rpcUrl = resolveRpcUrl(env);
  const account = await inspectAevumAccount(body.payeeAddress, rpcUrl);

  const systemPrompt =
    'You are an institutional B2B stablecoin settlement risk officer for AevumPay on QDay Aevum Testnet (Chain ID 44005). ' +
    'Write concise plain text only (maximum 3 short sentences, no markdown, no bullet symbols, no LaTeX or math notation). ' +
    'Assess the Confirmation-of-Payee hash binding, escrow expiry window, and recipient address telemetry.';

  const userPrompt =
    `Invoice ${body.invoiceRef} for ${body.amountUsd.toFixed(2)} tUSD8 (${body.expiryHours}h escrow expiry). ` +
    `Normalized payee: ${cop.normalizedLegalName}. ` +
    `Payee address: ${cop.checksumPayeeAddress} (on-chain nonce=${account.nonce}, tQDAY balance=${account.balanceTqday}, isContract=${account.isContract}). ` +
    `CoP SHA-256 digest: ${cop.sha256Digest}. Summarize settlement readiness and counterparty checks in plain text.`;

  const gwResp = await env.NULL_AI_GATEWAY.fetch('https://null-ai-gateway.internal/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-null-fallback': 'true',
      'x-null-route': 'triage',
    },
    body: JSON.stringify({
      model: 'triage',
      temperature: 0.2,
      max_tokens: 220,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!gwResp.ok) {
    return jsonResponse(
      request,
      {
        error: 'ai_gateway_upstream_error',
        message: `Null AI Gateway returned HTTP ${gwResp.status}.`,
      },
      502,
    );
  }

  const gwJson = (await gwResp.json()) as GatewayResponse;
  const rawContent = gwJson.choices?.[0]?.message?.content ?? '';
  const advisory = sanitizePlainText(rawContent);
  if (!advisory) {
    return jsonResponse(
      request,
      {
        error: 'ai_gateway_empty_completion',
        message: 'Null AI Gateway returned an empty completion.',
      },
      502,
    );
  }

  return jsonResponse(request, {
    invoiceRef: body.invoiceRef,
    normalizedLegalName: cop.normalizedLegalName,
    payeeAddress: cop.checksumPayeeAddress,
    sha256Digest: cop.sha256Digest,
    payeeVerificationHash: cop.payeeVerificationHash,
    accountNonce: account.nonce,
    accountBalanceTqday: account.balanceTqday,
    verdict: 'COP_BOUND_CLEARED',
    advisory,
    model: gwJson._null_gateway?.model ?? 'triage',
    provider: gwJson._null_gateway?.provider ?? 'null-ai-gateway',
    route: gwJson._null_gateway?.route ?? 'triage',
    generatedAtIso: new Date().toISOString(),
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildSecurityHeaders(request) });
    }

    if (pathname.startsWith('/api/')) {
      const clientIp = request.headers.get('CF-Connecting-IP') ?? 'local';
      const rl = checkRateLimit(clientIp, 90, 60_000);
      if (!rl.allowed) {
        return jsonResponse(
          request,
          { error: 'rate_limit_exceeded', message: 'Too many requests. Retry shortly.' },
          429,
          { 'Retry-After': String(rl.retryAfterSec) },
        );
      }

      try {
        if (pathname === '/api/health') {
          if (request.method !== 'GET') {
            return jsonResponse(request, { error: 'method_not_allowed' }, 405);
          }
          const rpcUrl = resolveRpcUrl(env);
          const snapshot = await getAevumNetworkSnapshot(rpcUrl);
          return jsonResponse(request, {
            ok: true,
            service: 'aevumpay',
            chainId: snapshot.chainIdHex,
            chainIdDecimal: snapshot.chainIdDecimal,
            chainMatchesAevum: snapshot.chainMatchesAevum,
            blockNumber: snapshot.blockNumber,
            blockHex: snapshot.blockHex,
            gasPriceWei: snapshot.gasPriceWei,
            gasPriceGwei: snapshot.gasPriceGwei,
            tUsd8Address: TUSD8_CONTRACT,
            tUsd8Deployed: snapshot.tUsd8Deployed,
            tUsd8CodeBytes: snapshot.tUsd8CodeBytes,
            rpcUrl,
            explorerUrl: AEVUM_EXPLORER_URL,
            faucetUrl: AEVUM_FAUCET_URL,
            aiGatewayConfigured: Boolean(env.GATEWAY_TOKEN?.trim() && env.NULL_AI_GATEWAY),
            railComparison: computeRailComparison(),
            checkedAtIso: snapshot.checkedAtIso,
          });
        }

        if (pathname === '/api/account/inspect') {
          if (request.method !== 'POST') {
            return jsonResponse(request, { error: 'method_not_allowed' }, 405);
          }
          const raw = await parseJsonBody(request);
          const parsed = AccountInspectSchema.safeParse(raw);
          if (!parsed.success) {
            return jsonResponse(
              request,
              { error: 'validation_error', issues: parsed.error.issues.map((i) => i.message) },
              400,
            );
          }
          const rpcUrl = resolveRpcUrl(env);
          const inspection = await inspectAevumAccount(parsed.data.address, rpcUrl);
          return jsonResponse(request, inspection);
        }

        if (pathname === '/api/invoice/verify-payee') {
          if (request.method !== 'POST') {
            return jsonResponse(request, { error: 'method_not_allowed' }, 405);
          }
          const raw = await parseJsonBody(request);
          const parsed = VerifyPayeeSchema.safeParse(raw);
          if (!parsed.success) {
            return jsonResponse(
              request,
              { error: 'validation_error', issues: parsed.error.issues.map((i) => i.message) },
              400,
            );
          }
          const payload = await computeInvoiceEscrowPayload(parsed.data);
          return jsonResponse(request, payload);
        }

        if (pathname === '/api/receipt/verify') {
          if (request.method !== 'POST') {
            return jsonResponse(request, { error: 'method_not_allowed' }, 405);
          }
          const raw = await parseJsonBody(request);
          const parsed = ReceiptVerifySchema.safeParse(raw);
          if (!parsed.success) {
            return jsonResponse(
              request,
              { error: 'validation_error', issues: parsed.error.issues.map((i) => i.message) },
              400,
            );
          }
          const rpcUrl = resolveRpcUrl(env);
          const verification = await verifyAevumReceipt(parsed.data.txHash, rpcUrl);
          return jsonResponse(request, verification);
        }

        if (pathname === '/api/ai/risk-brief') {
          if (request.method !== 'POST') {
            return jsonResponse(request, { error: 'method_not_allowed' }, 405);
          }
          const raw = await parseJsonBody(request);
          const parsed = AiRiskBriefSchema.safeParse(raw);
          if (!parsed.success) {
            return jsonResponse(
              request,
              { error: 'validation_error', issues: parsed.error.issues.map((i) => i.message) },
              400,
            );
          }
          return await handleAiRiskBrief(request, env, parsed.data);
        }

        return jsonResponse(request, { error: 'not_found', message: 'API route not found.' }, 404);
      } catch (err) {
        if (err instanceof SyntaxError) {
          return jsonResponse(request, { error: 'invalid_json', message: 'Malformed JSON body.' }, 400);
        }
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
          return jsonResponse(request, { error: 'payload_too_large', message: 'Request exceeds 16 KB cap.' }, 413);
        }
        return jsonResponse(
          request,
          {
            error: 'upstream_or_processing_error',
            message: err instanceof Error ? err.message : 'Request failed.',
          },
          502,
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const wrappedHeaders = buildSecurityHeaders(request);
    assetResponse.headers.forEach((value, key) => {
      if (!wrappedHeaders.has(key)) {
        wrappedHeaders.set(key, value);
      }
    });
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers: wrappedHeaders,
    });
  },
};
