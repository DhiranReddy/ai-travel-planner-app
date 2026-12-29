/** @jest-environment jsdom */
const captureException = jest.fn();
jest.mock('@sentry/browser', () => ({ init: jest.fn(), captureException }));

describe('reportError', () => {
  beforeAll(() => { process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://key@example.ingest.sentry.io/1'; });
  beforeEach(() => captureException.mockClear());

  const send = async (data: unknown) => {
    const { reportError, initErrorTracking } = await import('@/lib/error-tracking');
    reportError(data, 'Test');
    await initErrorTracking();
    await new Promise((r) => setTimeout(r, 0));
  };

  it('reports an Error, and the Error inside the window handlers\' wrappers', async () => {
    const boom = new Error('boom');
    await send(boom);
    await send({ message: 'boom', filename: 'x.js', error: boom });
    await send({ reason: boom });
    expect(captureException).toHaveBeenCalledTimes(3);
    expect(captureException.mock.calls.every(([e]) => e === boom)).toBe(true);
  });

  it('skips wrappers with no Error and 4xx responses', async () => {
    await send({ message: 'Script error.', error: null });
    await send({ reason: Object.assign(new Error('nf'), { response: { status: 404 } }) });
    expect(captureException).not.toHaveBeenCalled();
  });
});
