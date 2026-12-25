import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import type { AuthContext } from '../services/authService.ts';
import { MCP_TOOL_NAMES, TOOL_REGISTRY, executeSharedTool } from './toolRegistry.ts';

function buildMcpServer(auth: AuthContext): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  for (const name of MCP_TOOL_NAMES) {
    const def = TOOL_REGISTRY[name];
    server.registerTool(
      def.name,
      {
        title: def.name,
        description: def.description,
        inputSchema: def.inputShape,
      },
      async (args: Record<string, unknown>) => {
        const result = await executeSharedTool(def.name, args, auth);
        if (!result.ok) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify({
                  error: result.error,
                  code: result.code,
                  ...(result.details ? { details: result.details } : {}),
                }),
              },
            ],
          };
        }
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(result.data),
            },
          ],
        };
      }
    );
  }

  return server;
}

export async function handleMcpRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authContext) {
    res.status(401).json({ error: 'Unauthorized: Bearer token required.', code: 'UNAUTHORIZED' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed. Use POST /mcp in stateless Streamable HTTP mode.' },
      id: null,
    });
    return;
  }

  const server = buildMcpServer(req.authContext);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP transport error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error' },
        id: null,
      });
    }
  }
}
