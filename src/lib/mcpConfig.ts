export const MCP_TOKEN_PLACEHOLDER = '<YOUR_MCP_TOKEN>';

export interface McpToolSummary {
  name: string;
  description?: string;
}

export interface ParsedMcpResponse<T = unknown> {
  result?: T;
  error?: { code?: number; message?: string };
}

export function maskToken(token: string | null | undefined): string {
  if (!token) {
    return '';
  }
  const trimmed = token.trim();
  if (trimmed.length <= 10) {
    return '•'.repeat(Math.max(6, trimmed.length));
  }
  const prefix = trimmed.slice(0, 5);
  const suffix = trimmed.slice(-4);
  return `${prefix}${'•'.repeat(12)}${suffix}`;
}

export function buildMcpEndpointUrl(apiBaseUrl: string, origin?: string): string {
  const cleanBase = apiBaseUrl.trim().replace(/\/+$/, '');
  if (cleanBase) {
    if (!/^https?:\/\//i.test(cleanBase)) {
      throw new Error('VITE_API_BASE_URL must start with http:// or https://');
    }
    return `${cleanBase}/mcp`;
  }
  const cleanOrigin = (origin ?? '').trim().replace(/\/+$/, '');
  return cleanOrigin ? `${cleanOrigin}/mcp` : '/mcp';
}

export function buildMcpClientConfigJson(endpointUrl: string, token: string): string {
  const safeToken = token.trim() || MCP_TOKEN_PLACEHOLDER;
  return JSON.stringify(
    {
      mcpServers: {
        'twiggy-genie': {
          type: 'http',
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${safeToken}`,
          },
        },
      },
    },
    null,
    2
  );
}

export function buildMcpCurlCommand(endpointUrl: string, token: string): string {
  const safeToken = token.trim() || MCP_TOKEN_PLACEHOLDER;
  const escapedToken = safeToken.replace(/'/g, "'\\''");
  const escapedUrl = endpointUrl.replace(/'/g, "'\\''");
  return [
    `curl -sS -X POST '${escapedUrl}' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -H 'Accept: application/json, text/event-stream' \\`,
    `  -H 'Authorization: Bearer ${escapedToken}' \\`,
    `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`,
  ].join('\n');
}

export function parseMcpRpcResponse<T = unknown>(
  rawBody: string,
  contentType = ''
): ParsedMcpResponse<T> {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    throw new Error('Empty response received from MCP server.');
  }

  const normalizedType = contentType.toLowerCase();
  if (normalizedType.includes('text/event-stream') || /^event:|^data:/m.test(trimmed)) {
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        const chunk = line.slice('data:'.length).trim();
        if (chunk && chunk !== '[DONE]') {
          dataLines.push(chunk);
        }
      }
    }
    if (dataLines.length === 0) {
      throw new Error('MCP event stream did not include a JSON-RPC payload.');
    }
    // Parse the last valid JSON-RPC data event (Streamable HTTP may emit notifications before result)
    for (let i = dataLines.length - 1; i >= 0; i -= 1) {
      try {
        const parsed = JSON.parse(dataLines[i]) as ParsedMcpResponse<T>;
        if (parsed && (parsed.result !== undefined || parsed.error !== undefined)) {
          return parsed;
        }
      } catch {
        // Skip non-JSON SSE heartbeat frames
      }
    }
    throw new Error('Unable to parse JSON-RPC result from MCP event stream.');
  }

  try {
    return JSON.parse(trimmed) as ParsedMcpResponse<T>;
  } catch {
    throw new Error('MCP server returned a non-JSON response. Check endpoint configuration.');
  }
}
