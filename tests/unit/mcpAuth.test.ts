import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { extractBearerToken } from '../../server/middleware/auth.ts';
import {
  MCP_TOKEN_PLACEHOLDER,
  buildMcpClientConfigJson,
  buildMcpCurlCommand,
  buildMcpEndpointUrl,
  maskToken,
  parseMcpRpcResponse,
} from '../../src/lib/mcpConfig.ts';

function fakeReq(authorization?: string): Request {
  return {
    headers: authorization === undefined ? {} : { authorization },
  } as Request;
}

test('extractBearerToken parses Bearer scheme case-insensitively', () => {
  assert.equal(extractBearerToken(fakeReq('Bearer tg_sample123')), 'tg_sample123');
  assert.equal(extractBearerToken(fakeReq('bearer tg_sample123')), 'tg_sample123');
  assert.equal(extractBearerToken(fakeReq('BEARER tg_sample123')), 'tg_sample123');
  assert.equal(extractBearerToken(fakeReq('BeArEr   tg_sample123  ')), 'tg_sample123');
});

test('extractBearerToken rejects missing, malformed, non-Bearer, or multi-part values', () => {
  assert.equal(extractBearerToken(fakeReq(undefined)), null);
  assert.equal(extractBearerToken(fakeReq('')), null);
  assert.equal(extractBearerToken(fakeReq('Bearer ')), null);
  assert.equal(extractBearerToken(fakeReq('Basic abc123')), null);
  assert.equal(extractBearerToken(fakeReq('tg_sample123')), null);
  assert.equal(extractBearerToken(fakeReq('Bearer part1 part2')), null);
});

test('maskToken redacts middle of token while preserving short hint', () => {
  assert.equal(maskToken(null), '');
  assert.equal(maskToken(''), '');
  const masked = maskToken('tg_abcdefghijklmnopqrstuvwxyz0123456789');
  assert.ok(masked.startsWith('tg_ab'));
  assert.ok(masked.endsWith('6789'));
  assert.ok(masked.includes('•'));
  assert.ok(!masked.includes('fghijklmnop'));
});

test('buildMcpEndpointUrl resolves explicit base URL or window origin', () => {
  assert.equal(
    buildMcpEndpointUrl('https://twiggy-genie-2490.ai.studio/'),
    'https://twiggy-genie-2490.ai.studio/mcp'
  );
  assert.equal(
    buildMcpEndpointUrl('', 'https://my-app.vercel.app/'),
    'https://my-app.vercel.app/mcp'
  );
  assert.equal(buildMcpEndpointUrl('', ''), '/mcp');
  assert.throws(() => buildMcpEndpointUrl('ftp://invalid.example.com'));
});

test('buildMcpClientConfigJson and buildMcpCurlCommand attach Bearer header and Streamable HTTP POST', () => {
  const json = buildMcpClientConfigJson('https://example.com/mcp', 'tg_test_token_1');
  const parsed = JSON.parse(json) as {
    mcpServers: {
      'twiggy-genie': {
        type: string;
        url: string;
        headers: { Authorization: string };
      };
    };
  };
  assert.equal(parsed.mcpServers['twiggy-genie'].type, 'http');
  assert.equal(parsed.mcpServers['twiggy-genie'].url, 'https://example.com/mcp');
  assert.equal(parsed.mcpServers['twiggy-genie'].headers.Authorization, 'Bearer tg_test_token_1');

  const placeholderJson = buildMcpClientConfigJson('https://example.com/mcp', '');
  assert.ok(placeholderJson.includes(`Bearer ${MCP_TOKEN_PLACEHOLDER}`));

  const curl = buildMcpCurlCommand('https://example.com/mcp', 'tg_test_token_1');
  assert.ok(curl.includes('-X POST'));
  assert.ok(curl.includes('Accept: application/json, text/event-stream'));
  assert.ok(curl.includes('Authorization: Bearer tg_test_token_1'));
});

test('parseMcpRpcResponse handles JSON and SSE Streamable HTTP payloads', () => {
  const jsonRes = parseMcpRpcResponse<{ tools: Array<{ name: string }> }>(
    JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools: [{ name: 'view_cart' }] } }),
    'application/json'
  );
  assert.equal(jsonRes.result?.tools[0]?.name, 'view_cart');

  const sseBody = [
    'event: message',
    'data: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":1}}',
    '',
    'event: message',
    'data: {"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"search_restaurants"}]}}',
    '',
  ].join('\n');
  const sseRes = parseMcpRpcResponse<{ tools: Array<{ name: string }> }>(
    sseBody,
    'text/event-stream'
  );
  assert.equal(sseRes.result?.tools[0]?.name, 'search_restaurants');

  assert.throws(() => parseMcpRpcResponse('   ', 'application/json'));
  assert.throws(() => parseMcpRpcResponse('<html>login</html>', 'text/html'));
});
