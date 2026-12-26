import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Unplug,
} from 'lucide-react';
import { getResolvedMcpEndpointUrl, listMcpTools, type McpConnectionStatus } from '../lib/mcpClient.ts';
import {
  buildMcpClientConfigJson,
  buildMcpCurlCommand,
  maskToken,
} from '../lib/mcpConfig.ts';
import type { UserProfile } from '../types.ts';

interface McpConnectionPanelProps {
  profile: UserProfile;
  mcpToken: string | null;
  onGenerateToken: () => Promise<string>;
}

type SnippetTab = 'json' | 'curl';

export function McpConnectionPanel({
  profile,
  mcpToken,
  onGenerateToken,
}: McpConnectionPanelProps) {
  const endpointUrl = getResolvedMcpEndpointUrl();
  const [revealToken, setRevealToken] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('json');
  const [issuing, setIssuing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [status, setStatus] = useState<McpConnectionStatus | null>(null);

  // Reset reveal state whenever token changes so fresh tokens start masked
  useEffect(() => {
    setRevealToken(false);
  }, [mcpToken]);

  const showCopySuccess = (label: string) => {
    setCopyError(null);
    setCopyFeedback(label);
    window.setTimeout(() => {
      setCopyFeedback((curr) => (curr === label ? null : curr));
    }, 2200);
  };

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showCopySuccess(label);
    } catch {
      setCopyError('Clipboard access was blocked by the browser. Reveal and copy manually.');
    }
  };

  const handleGenerate = async () => {
    setIssuing(true);
    setIssueError(null);
    setCopyError(null);
    try {
      const freshToken = await onGenerateToken();
      setStatus(null);
      // Immediately verify the freshly issued token works against /mcp
      setTesting(true);
      const result = await listMcpTools(freshToken);
      setStatus(result);
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Unable to issue a new MCP token.');
    } finally {
      setIssuing(false);
      setTesting(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setIssueError(null);
    try {
      const result = await listMcpTools(mcpToken);
      setStatus(result);
    } finally {
      setTesting(false);
    }
  };

  const displaySnippet =
    snippetTab === 'json'
      ? buildMcpClientConfigJson(endpointUrl, revealToken && mcpToken ? mcpToken : '')
      : buildMcpCurlCommand(endpointUrl, revealToken && mcpToken ? mcpToken : '');

  const copySnippet =
    snippetTab === 'json'
      ? buildMcpClientConfigJson(endpointUrl, mcpToken ?? '')
      : buildMcpCurlCommand(endpointUrl, mcpToken ?? '');

  return (
    <section
      aria-labelledby="mcp-connection-heading"
      className="mt-8 rounded-xl border border-[#E6E2DC] bg-white p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-[#E6E2DC]">
        <div>
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#C2410C] shrink-0" />
            <h2
              id="mcp-connection-heading"
              className="font-display text-xl font-bold tracking-tight text-[#1B1917]"
            >
              MCP Connection
            </h2>
          </div>
          <p className="mt-1 text-sm text-[#66605A]">
            Connect external MCP clients via stateless Streamable HTTP (<code className="font-mono text-xs text-[#1B1917]">POST /mcp</code>) using a Bearer token. Tokens stay in memory only and expire after 24 hours.
          </p>
          {profile.user_type === 'firebase' && (
            <p className="mt-1.5 text-xs text-[#66605A]">
              Generating a token creates an isolated evaluation token for MCP clients without affecting your signed-in account.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={issuing || testing}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${issuing ? 'animate-spin' : ''}`} />
          <span>{issuing ? 'Generating...' : mcpToken ? 'Replace Token' : 'Generate Token'}</span>
        </button>
      </div>

      {/* Endpoint URL */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[#1B1917]">MCP Endpoint (Streamable HTTP POST)</span>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <code className="flex-1 rounded-lg border border-[#D8D3CA] bg-[#FAF9F7] px-3 py-2 text-xs font-mono text-[#1B1917] break-all">
            {endpointUrl}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy(endpointUrl, 'Endpoint copied')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D3CA] bg-white px-3 py-2 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] whitespace-nowrap shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy URL</span>
          </button>
        </div>
      </div>

      {/* Active Bearer Token */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="block text-xs font-medium text-[#1B1917]">Evaluation Bearer Token</span>
          <span className="text-[11px] font-medium text-[#66605A]">
            {mcpToken ? 'In memory · Not saved to storage' : 'Not loaded'}
          </span>
        </div>

        {mcpToken ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <code
              data-testid="mcp-token-preview"
              className="flex-1 rounded-lg border border-[#D8D3CA] bg-[#FAF9F7] px-3 py-2 text-xs font-mono text-[#1B1917] break-all"
            >
              {revealToken ? mcpToken : maskToken(mcpToken)}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label={revealToken ? 'Hide token' : 'Reveal token'}
                aria-pressed={revealToken}
                onClick={() => setRevealToken((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D3CA] bg-white px-3 py-2 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] whitespace-nowrap"
              >
                {revealToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{revealToken ? 'Hide' : 'Reveal'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy(mcpToken, 'Token copied')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D3CA] bg-white px-3 py-2 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Token</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-4 py-3 text-xs text-[#66605A]">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#66605A] shrink-0" />
              <span>
                No MCP Bearer token is currently loaded in memory. Generate a fresh token to connect external clients.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Verification Action & Status */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => void handleTestConnection()}
          disabled={testing || issuing}
          className="inline-flex items-center gap-2 rounded-lg border border-[#D8D3CA] bg-white px-4 py-2 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] disabled:opacity-60"
        >
          <Unplug className="h-3.5 w-3.5" />
          <span>{testing ? 'Verifying...' : 'Test MCP Connection'}</span>
        </button>

        {copyFeedback && (
          <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <Check className="h-3.5 w-3.5" />
            <span>{copyFeedback}</span>
          </span>
        )}
      </div>

      {copyError && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {copyError}
        </div>
      )}

      {issueError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {issueError}
        </div>
      )}

      {status && status.state === 'connected' && (
        <div
          role="status"
          data-testid="mcp-status-connected"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900">
            <span>Connected · {status.tools.length} tools discovered</span>
            <span className="font-mono font-normal text-emerald-800">{status.latencyMs} ms</span>
          </div>
          {status.tools.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {status.tools.map((tool) => (
                <code
                  key={tool.name}
                  className="rounded border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-mono text-emerald-900"
                >
                  {tool.name}
                </code>
              ))}
            </div>
          )}
        </div>
      )}

      {status && status.state === 'unauthorized' && (
        <div
          role="alert"
          data-testid="mcp-status-unauthorized"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2 text-xs text-amber-950">
            <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={issuing}
            className="rounded-lg bg-[#C2410C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9A3412] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {issuing ? 'Generating...' : 'Generate Replacement Token'}
          </button>
        </div>
      )}

      {status && status.state === 'error' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {status.message}
        </div>
      )}

      {/* Copyable Configuration Snippets */}
      <div className="pt-2 border-t border-[#E6E2DC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="MCP client configuration format"
            className="inline-flex gap-1 rounded-lg bg-[#F3F0EB] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={snippetTab === 'json'}
              onClick={() => setSnippetTab('json')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                snippetTab === 'json'
                  ? 'bg-white text-[#1B1917] shadow-sm'
                  : 'text-[#66605A] hover:text-[#1B1917]'
              }`}
            >
              Client JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={snippetTab === 'curl'}
              onClick={() => setSnippetTab('curl')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                snippetTab === 'curl'
                  ? 'bg-white text-[#1B1917] shadow-sm'
                  : 'text-[#66605A] hover:text-[#1B1917]'
              }`}
            >
              cURL (POST)
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              void handleCopy(
                copySnippet,
                mcpToken
                  ? snippetTab === 'json'
                    ? 'Config JSON copied'
                    : 'cURL command copied'
                  : 'Template copied (add token)'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3CA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{snippetTab === 'json' ? 'Copy JSON' : 'Copy cURL'}</span>
          </button>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-[#D8D3CA] bg-[#1B1917] p-4 text-[11px] leading-relaxed font-mono text-[#FAF9F7]">
          <code>{displaySnippet}</code>
        </pre>

        <p className="text-[11px] text-[#66605A]">
          {mcpToken
            ? revealToken
              ? 'Token is currently revealed. Click Hide before sharing your screen.'
              : 'Token is masked in preview. Copy buttons include your live Authorization: Bearer header.'
            : 'Generate a token first so the copy buttons include a valid Authorization: Bearer header.'}
        </p>
      </div>
    </section>
  );
}
