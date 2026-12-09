import '@testing-library/jest-dom';
import fs from 'node:fs';
import path from 'node:path';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

global.fetch = jest.fn(async (input: RequestInfo | URL) => {
  const requestPath = String(input).split('?')[0];
  if (!requestPath.startsWith('/')) throw new Error(`Unexpected test fetch: ${requestPath}`);
  const filePath = path.join(process.cwd(), 'public', requestPath);
  if (!fs.existsSync(filePath)) {
    return {
      ok: false,
      status: 404,
      headers: { get: () => 'text/plain' },
      json: async () => ({}),
      text: async () => '',
    } as unknown as Response;
  }
  const body = fs.readFileSync(filePath, 'utf8');
  const contentType = requestPath.endsWith('.json') ? 'application/json' : 'text/html';
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => name.toLowerCase() === 'content-type' ? contentType : null },
    json: async () => JSON.parse(body),
    text: async () => body,
  } as unknown as Response;
}) as jest.MockedFunction<typeof fetch>;
