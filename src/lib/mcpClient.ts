import { getMcpToken, resolveApiUrl } from './api.ts';
import {
  buildMcpEndpointUrl,
  parseMcpRpcResponse,
  type McpToolSummary,
} from './mcpConfig.ts';

export type McpConnectionStatus =
  | {
      state: 'connected';
      tools: McpToolSummary[];
      latencyMs: number;
      checkedAt: string;
    }
  | {
      state: 'unauthorized';
      message: string;
      statusCode: 401;
      checkedAt: string;
    }
  | {
      state: 'error';
      message: string;
      statusCode?: number;
      checkedAt: string;
    };

export function getResolvedMcpEndpointUrl(): string {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return buildMcpEndpointUrl(apiBase, origin);
}

/**
 * Verifies connectivity and Bearer authentication against the stateless
 * Streamable HTTP MCP endpoint (`POST /mcp`) using `tools/list`.
 * Never logs or exposes raw bearer tokens.
 */
export async function listMcpTools(explicitToken?: string | null): Promise<McpConnectionStatus> {
  const checkedAt = new Date().toISOString();
  const token = (explicitToken ?? getMcpToken() ?? '').trim();

  if (!token) {
    return {
      state: 'unauthorized',
      statusCode: 401,
      message: 'No MCP Bearer token is loaded in memory. Generate a fresh token to connect.',
      checkedAt,
    };
  }

  const startedAt = performance.now();
  let res: Response;
  try {
    res = await fetch(resolveApiUrl('/mcp'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      }),
    });
  } catch {
    return {
      state: 'error',
      message: 'Unable to reach the /mcp endpoint. Check your network connection and server status.',
      checkedAt,
    };
  }

  const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
  const rawBody = await res.text().catch(() => '');

  if (res.status === 401) {
    let serverMessage = 'Bearer token is invalid or expired. Generate a replacement token to reconnect.';
    try {
      const parsed = JSON.parse(rawBody) as { error?: string };
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        serverMessage = `${parsed.error} Generate a replacement token to reconnect.`;
      }
    } catch {
      // Keep safe default message
    }
    return {
      state: 'unauthorized',
      statusCode: 401,
      message: serverMessage,
      checkedAt,
    };
  }

  if (!res.ok) {
    return {
      state: 'error',
      statusCode: res.status,
      message:
        res.status === 405
          ? 'MCP server requires POST requests using Streamable HTTP transport.'
          : `MCP request failed with HTTP ${res.status}.`,
      checkedAt,
    };
  }

  try {
    const rpc = parseMcpRpcResponse<{ tools?: McpToolSummary[] }>(
      rawBody,
      res.headers.get('content-type') ?? ''
    );
    if (rpc.error) {
      return {
        state: 'error',
        statusCode: res.status,
        message: rpc.error.message ?? 'MCP server returned an error response.',
        checkedAt,
      };
    }
    const tools = Array.isArray(rpc.result?.tools) ? rpc.result.tools : [];
    return {
      state: 'connected',
      tools,
      latencyMs,
      checkedAt,
    };
  } catch (err) {
    return {
      state: 'error',
      statusCode: res.status,
      message: err instanceof Error ? err.message : 'Unable to read MCP server response.',
      checkedAt,
    };
  }
}
