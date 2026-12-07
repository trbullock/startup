import { expect, test, type Page, type Route, type WebSocketRoute } from '@playwright/test';

const user = {
  email: 'angler@example.com',
  username: 'angler',
  displayName: 'River Angler',
};

type ApiHandler = (route: Route) => Promise<void>;
type ClientChatEvent = { type: string; text?: string; clientMessageId?: string };

async function mockApi(page: Page, handlers: Record<string, ApiHandler>) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const key = `${request.method()} ${new URL(request.url()).pathname}`;
    const handler = handlers[key];

    if (!handler) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ msg: `Unexpected API request: ${key}` }),
      });
      return;
    }

    await handler(route);
  });
}

async function mockChatWebSocket(
  page: Page,
  onChatSend?: (event: ClientChatEvent, socket: WebSocketRoute) => void,
  onConnect?: (socket: WebSocketRoute) => void,
) {
  const sentEvents: ClientChatEvent[] = [];
  await page.routeWebSocket('**/ws', (socket) => {
    onConnect?.(socket);
    socket.onMessage((data) => {
      const event = JSON.parse(String(data)) as ClientChatEvent;
      if (event.type === 'chat:send') {
        sentEvents.push(event);
        onChatSend?.(event, socket);
      }
    });
  });
  return sentEvents;
}

async function respondWithJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

test('guests are redirected from protected pages to sign in', async ({ page }) => {
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, { msg: 'Unauthorized' }, 401),
  });

  await page.goto('/chat');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back, angler' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Create an account' }),
  ).toBeVisible();
});

test('users can sign in and sign out', async ({ page }) => {
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, { msg: 'Unauthorized' }, 401),
    'POST /api/auth/login': async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        email: user.email,
        password: 'secure fishing password',
      });
      await respondWithJson(route, user);
    },
    'DELETE /api/auth/logout': (route) => route.fulfill({ status: 204 }),
  });

  await page.goto('/login');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password').fill('secure fishing password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('You are signed in as')).toContainText(user.displayName);
  await expect(
    page.getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Fishing map' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByText('Guest Angler')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Fishing map' }),
  ).toHaveCount(0);
});

test('account creation reports mismatched passwords without sending a request', async ({ page }) => {
  let createRequests = 0;
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, { msg: 'Unauthorized' }, 401),
    'POST /api/auth/create': async (route) => {
      createRequests += 1;
      await respondWithJson(route, { msg: 'Unexpected account creation' }, 500);
    },
  });

  await page.goto('/account');
  await page.getByLabel('Display name').fill('River Angler');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Password', { exact: true }).fill('first password');
  await page.getByLabel('Confirm password').fill('different password');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.');
  expect(createRequests).toBe(0);
});

test('new accounts are taken to the community chat', async ({ page }) => {
  await mockChatWebSocket(page);
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, { msg: 'Unauthorized' }, 401),
    'POST /api/auth/create': async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        displayName: user.displayName,
        email: user.email,
        username: user.username,
        password: 'secure fishing password',
      });
      await respondWithJson(route, user);
    },
    'GET /api/chat/messages': (route) => respondWithJson(route, []),
  });

  await page.goto('/account');
  await page.getByLabel('Display name').fill(user.displayName);
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Password', { exact: true }).fill('secure fishing password');
  await page.getByLabel('Confirm password').fill('secure fishing password');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Fishing community' })).toBeVisible();
  await expect(page.locator('.chat-connection-status')).toHaveText('Connected');
  await expect(page.getByText('There are no messages yet. Start the conversation.')).toBeVisible();
  await expect(page.locator('#chat-username')).toHaveText(user.displayName);
});

test('signed-in users can send a chat message', async ({ page }) => {
  const incomingMessage = {
    id: 'message-0',
    author: 'Trail Angler',
    text: 'Anyone fishing the inlet this morning?',
    sentAt: '2026-12-06T11:55:00.000Z',
  };
  const message = {
    id: 'message-1',
    author: user.displayName,
    text: 'The trout are biting near the north shore.',
    sentAt: '2026-12-06T12:00:00.000Z',
  };

  const sentEvents = await mockChatWebSocket(page, (event, socket) => {
    socket.send(JSON.stringify({
      type: 'chat:message',
      message: { ...message, sentAt: new Date().toISOString() },
      clientMessageId: event.clientMessageId,
    }));
  });
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, user),
    'GET /api/chat/messages': (route) => respondWithJson(route, [incomingMessage]),
  });

  await page.goto('/chat');
  await expect(page.locator('.chat-connection-status')).toHaveText('Connected');
  await page.getByLabel('Message').fill(message.text);
  await page.getByRole('button', { name: 'Send' }).click();

  await expect.poll(() => sentEvents).toHaveLength(1);
  expect(sentEvents[0]).toMatchObject({
    type: 'chat:send',
    text: message.text,
    clientMessageId: expect.any(String),
  });
  const receivedMessage = page.getByRole('listitem').filter({ hasText: incomingMessage.text });
  const sentMessage = page.getByRole('listitem').filter({ hasText: message.text });
  await expect(receivedMessage).toHaveClass(/chat-message$/);
  await expect(sentMessage).toBeVisible();
  await expect(sentMessage).toHaveClass(/chat-message--own/);
  await expect(sentMessage.getByText(user.displayName, { exact: true })).toBeVisible();
  await expect(page.getByLabel('Message')).toHaveValue('');
});

test('displays messages received live from another chat user', async ({ page }) => {
  const liveMessage = {
    id: 'message-live',
    author: 'Trail Angler',
    text: 'A few trout are rising by the inlet.',
    sentAt: '2026-12-06T12:05:00.000Z',
  };
  let chatSocket: WebSocketRoute | undefined;
  await mockChatWebSocket(page, undefined, (socket) => {
    chatSocket = socket;
  });
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, user),
    'GET /api/chat/messages': (route) => respondWithJson(route, []),
  });

  await page.goto('/chat');
  await expect(page.locator('.chat-connection-status')).toHaveText('Connected');
  await expect.poll(() => chatSocket !== undefined).toBe(true);
  if (!chatSocket) {
    throw new Error('The chat WebSocket did not connect.');
  }
  chatSocket.send(JSON.stringify({ type: 'chat:message', message: liveMessage }));

  const message = page.getByRole('listitem').filter({ hasText: liveMessage.text });
  await expect(message).toBeVisible();
  await expect(message).toContainText(liveMessage.author);
});

test('chat reconnects after its WebSocket connection closes', async ({ page }) => {
  let connectionCount = 0;
  await page.routeWebSocket('**/ws', (socket) => {
    connectionCount += 1;
    if (connectionCount === 1) {
      setTimeout(() => socket.close({ code: 1000, reason: 'Simulated disconnect' }), 50);
    }
  });
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, user),
    'GET /api/chat/messages': (route) => respondWithJson(route, []),
  });

  await page.goto('/chat');
  await expect(page.locator('.chat-connection-status')).toHaveText('Reconnecting');
  await expect.poll(() => connectionCount, { timeout: 5000 }).toBeGreaterThan(1);
  await expect(page.locator('.chat-connection-status')).toHaveText('Connected');
});

test('signed-in users can search for and add fishing spots', async ({ page }) => {
  const spots = [
    { id: 'spot-1', name: 'Cedar Lake', details: 'North shore access' },
    { id: 'spot-2', name: 'Pine River', details: 'Easy bank fishing' },
  ];

  await page.route('https://maps.googleapis.com/**', (route) => route.abort());
  await mockApi(page, {
    'GET /api/auth/me': (route) => respondWithJson(route, user),
    'GET /api/spots': async (route) => {
      const search = new URL(route.request().url()).searchParams.get('search')?.toLowerCase() ?? '';
      const matches = spots.filter((spot) => (
        `${spot.name} ${spot.details}`.toLowerCase().includes(search)
      ));
      await respondWithJson(route, matches);
    },
    'POST /api/spots': async (route) => {
      const newSpot = {
        id: 'spot-3',
        ...route.request().postDataJSON(),
      };
      spots.push(newSpot);
      await respondWithJson(route, newSpot, 201);
    },
  });

  await page.goto('/map');
  await expect(page.getByText('Cedar Lake')).toBeVisible();
  await expect(page.getByText('Pine River')).toBeVisible();

  await page.getByLabel('Search fishing spots').fill('cedar');
  await expect(page.getByText('Cedar Lake')).toBeVisible();
  await expect(page.getByText('Pine River')).toHaveCount(0);

  await page.getByLabel('Spot name').fill('Willow Pond');
  await page.getByLabel('Details').fill('Quiet western bank');
  await page.getByRole('button', { name: 'Add spot' }).click();
  await expect(page.getByText('Willow Pond')).toBeVisible();
  await expect(page.getByText('Pine River')).toBeVisible();
});
