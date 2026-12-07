const bcrypt = require('bcryptjs');
const { once } = require('node:events');
const request = require('supertest');
const { WebSocket } = require('ws');
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

const { createApp, createHttpServer } = require('./index');

const authenticatedUser = {
  _id: 'user-1',
  email: 'angler@example.com',
  username: 'angler',
  displayName: 'River Angler',
  token: 'valid-token',
};

function makeCollections() {
  return {
    userCollection: {
      findOne: jest.fn().mockResolvedValue(null),
      insertOne: jest.fn().mockResolvedValue({}),
      updateOne: jest.fn().mockResolvedValue({}),
    },
    popularSpotsCollection: {
      findOne: jest.fn().mockResolvedValue(null),
      insertOne: jest.fn().mockResolvedValue({}),
      find: jest.fn(),
    },
    chatMessagesCollection: {
      find: jest.fn(),
      insertOne: jest.fn().mockResolvedValue({}),
    },
  };
}

async function createWebSocketTestServer(app, collections) {
  const service = createHttpServer(app, collections);
  await new Promise((resolve, reject) => {
    service.httpServer.once('error', reject);
    service.httpServer.listen(0, '127.0.0.1', resolve);
  });

  const { port } = service.httpServer.address();
  return {
    ...service,
    url: `ws://127.0.0.1:${port}/ws`,
  };
}

async function closeWebSocketTestServer(service, clients) {
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      const closed = once(client, 'close');
      client.close();
      await closed;
    } else if (client.readyState === WebSocket.CLOSING) {
      await once(client, 'close');
    }
  }

  await new Promise((resolve) => service.webSocketServer.close(resolve));
  await new Promise((resolve) => service.httpServer.close(resolve));
}

describe('backend API', () => {
  let collections;
  let app;

  beforeEach(() => {
    collections = makeCollections();
    app = createApp(collections);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('rejects account creation when required fields are missing', async () => {
    const response = await request(app).post('/api/auth/create').send({
      email: 'angler@example.com',
    });

    expect(response.status).toBe(400);
    expect(response.body.msg).toMatch(/required/i);
    expect(collections.userCollection.findOne).not.toHaveBeenCalled();
  });

  test('creates an account with a password hash and an HTTP-only auth cookie', async () => {
    const response = await request(app).post('/api/auth/create').send({
      email: '  Angler@Example.com ',
      username: 'angler',
      displayName: 'River Angler',
      password: 'correct horse battery staple',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      email: 'angler@example.com',
      username: 'angler',
      displayName: 'River Angler',
    });
    expect(response.body.password).toBeUndefined();

    const insertedUser = collections.userCollection.insertOne.mock.calls[0][0];
    expect(insertedUser.email).toBe('angler@example.com');
    expect(await bcrypt.compare('correct horse battery staple', insertedUser.password)).toBe(true);
    expect(insertedUser.password).not.toBe('correct horse battery staple');
    expect(response.headers['set-cookie'][0]).toMatch(/token=/);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
  });

  test('rejects duplicate email addresses without creating another account', async () => {
    collections.userCollection.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ email: 'angler@example.com' });

    const response = await request(app).post('/api/auth/create').send({
      email: 'angler@example.com',
      username: 'another-angler',
      displayName: 'Another Angler',
      password: 'password',
    });

    expect(response.status).toBe(409);
    expect(collections.userCollection.insertOne).not.toHaveBeenCalled();
  });

  test('logs in with a valid password and rotates the auth token', async () => {
    const storedUser = {
      ...authenticatedUser,
      password: await bcrypt.hash('correct password', 4),
    };
    collections.userCollection.findOne.mockResolvedValue(storedUser);

    const response = await request(app).post('/api/auth/login').send({
      email: ' ANGLER@example.com ',
      password: 'correct password',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      email: authenticatedUser.email,
      username: authenticatedUser.username,
      displayName: authenticatedUser.displayName,
    });
    const updatedToken = collections.userCollection.updateOne.mock.calls[0][1].$set.token;
    expect(updatedToken).not.toBe(authenticatedUser.token);
    expect(response.headers['set-cookie'][0]).toContain(`token=${updatedToken}`);
  });

  test('rejects invalid login credentials', async () => {
    collections.userCollection.findOne.mockResolvedValue(null);

    const response = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'wrong password',
    });

    expect(response.status).toBe(401);
    expect(collections.userCollection.updateOne).not.toHaveBeenCalled();
  });

  test('requires authentication for protected endpoints', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.msg).toBe('Unauthorized');
  });

  test.each([
    ['without an auth cookie', undefined],
    ['with an invalid auth cookie', 'token=invalid-token'],
  ])('rejects WebSocket connections %s', async (_description, cookie) => {
    const service = await createWebSocketTestServer(app, collections);
    const client = new WebSocket(service.url, cookie ? { headers: { Cookie: cookie } } : {});
    const responsePromise = new Promise((resolve, reject) => {
      client.once('unexpected-response', (_request, response) => resolve(response));
      client.once('error', reject);
    });
    try {
      const response = await responsePromise;
      expect(response.statusCode).toBe(401);
      if (cookie) {
        expect(collections.userCollection.findOne).toHaveBeenCalledWith({ token: 'invalid-token' }, {});
      } else {
        expect(collections.userCollection.findOne).not.toHaveBeenCalled();
      }
    } finally {
      await closeWebSocketTestServer(service, [client]);
    }
  });

  test('accepts a WebSocket connection with a valid auth cookie', async () => {
    collections.userCollection.findOne.mockImplementation(async ({ token }) => (
      token === authenticatedUser.token ? authenticatedUser : null
    ));
    const service = await createWebSocketTestServer(app, collections);
    const client = new WebSocket(service.url, {
      headers: { Cookie: 'token=valid-token' },
    });
    const connectionPromise = new Promise((resolve) => {
      service.webSocketServer.once('connection', (webSocket) => resolve(webSocket.authUser));
    });

    try {
      await once(client, 'open');
      await expect(connectionPromise).resolves.toEqual({
        email: authenticatedUser.email,
        username: authenticatedUser.username,
        displayName: authenticatedUser.displayName,
      });
      expect(collections.userCollection.findOne).toHaveBeenCalledWith({ token: 'valid-token' }, {});
    } finally {
      await closeWebSocketTestServer(service, [client]);
    }
  });

  test('persists and broadcasts authenticated chat messages', async () => {
    collections.userCollection.findOne.mockImplementation(async ({ token }) => (
      token === authenticatedUser.token ? authenticatedUser : null
    ));
    const service = await createWebSocketTestServer(app, collections);
    const sender = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });
    const recipient = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });

    try {
      await Promise.all([once(sender, 'open'), once(recipient, 'open')]);
      const senderMessage = once(sender, 'message');
      const recipientMessage = once(recipient, 'message');
      sender.send(JSON.stringify({
        type: 'chat:send',
        text: '  Nice catch!  ',
        clientMessageId: 'client-message-1',
        author: 'Impersonated Angler',
      }));

      const [[senderData], [recipientData]] = await Promise.all([senderMessage, recipientMessage]);
      const senderEvent = JSON.parse(senderData.toString());
      const recipientEvent = JSON.parse(recipientData.toString());
      expect(senderEvent).toEqual(recipientEvent);
      expect(senderEvent.clientMessageId).toBe('client-message-1');
      expect(senderEvent).toMatchObject({
        type: 'chat:message',
        message: {
          id: 'test-uuid',
          author: authenticatedUser.displayName,
          text: 'Nice catch!',
        },
      });
      expect(Number.isNaN(Date.parse(senderEvent.message.sentAt))).toBe(false);
      expect(collections.chatMessagesCollection.insertOne).toHaveBeenCalledWith(senderEvent.message);
    } finally {
      await closeWebSocketTestServer(service, [sender, recipient]);
    }
  });

  test.each([
    ['malformed JSON', 'not json', 'Invalid chat event.'],
    ['unsupported events', JSON.stringify({ type: 'chat:join' }), 'Unsupported chat event.'],
    [
      'empty message text',
      JSON.stringify({ type: 'chat:send', text: '   ' }),
      'Message text is required',
    ],
  ])('rejects WebSocket %s without saving a message', async (_description, payload, expectedError) => {
    collections.userCollection.findOne.mockImplementation(async ({ token }) => (
      token === authenticatedUser.token ? authenticatedUser : null
    ));
    const service = await createWebSocketTestServer(app, collections);
    const client = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });

    try {
      await once(client, 'open');
      const response = once(client, 'message');
      client.send(payload);

      const [data] = await response;
      expect(JSON.parse(data.toString())).toEqual({
        type: 'chat:error',
        msg: expectedError,
      });
      expect(collections.chatMessagesCollection.insertOne).not.toHaveBeenCalled();
    } finally {
      await closeWebSocketTestServer(service, [client]);
    }
  });

  test('does not broadcast a chat message when persistence fails', async () => {
    collections.userCollection.findOne.mockImplementation(async ({ token }) => (
      token === authenticatedUser.token ? authenticatedUser : null
    ));
    collections.chatMessagesCollection.insertOne.mockRejectedValue(new Error('database unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = await createWebSocketTestServer(app, collections);
    const sender = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });
    const recipient = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });
    const recipientMessages = [];
    recipient.on('message', (data) => recipientMessages.push(data.toString()));

    try {
      await Promise.all([once(sender, 'open'), once(recipient, 'open')]);
      const senderResponse = once(sender, 'message');
      sender.send(JSON.stringify({ type: 'chat:send', text: 'Nice catch!' }));

      const [data] = await senderResponse;
      expect(JSON.parse(data.toString())).toEqual({
        type: 'chat:error',
        msg: 'Unable to send your message. Please try again.',
      });
      expect(recipientMessages).toEqual([]);
    } finally {
      await closeWebSocketTestServer(service, [sender, recipient]);
    }
  });

  test('continues broadcasting after a recipient disconnects', async () => {
    collections.userCollection.findOne.mockImplementation(async ({ token }) => (
      token === authenticatedUser.token ? authenticatedUser : null
    ));
    const service = await createWebSocketTestServer(app, collections);
    const serverSockets = [];
    service.webSocketServer.on('connection', (webSocket) => serverSockets.push(webSocket));
    const sender = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });
    const recipient = new WebSocket(service.url, { headers: { Cookie: 'token=valid-token' } });

    try {
      await Promise.all([once(sender, 'open'), once(recipient, 'open')]);
      expect(serverSockets).toHaveLength(2);

      const serverClose = Promise.race(serverSockets.map((webSocket) => once(webSocket, 'close')));
      const recipientClose = once(recipient, 'close');
      recipient.close();
      await Promise.all([serverClose, recipientClose]);
      expect([...service.webSocketServer.clients]).toHaveLength(1);
      expect(serverSockets.filter((webSocket) => webSocket.readyState === WebSocket.CLOSED)).toHaveLength(1);

      const senderMessage = once(sender, 'message');
      sender.send(JSON.stringify({ type: 'chat:send', text: 'Still fishing!' }));
      const [data] = await senderMessage;
      const event = JSON.parse(data.toString());

      expect(event).toMatchObject({
        type: 'chat:message',
        message: { author: authenticatedUser.displayName, text: 'Still fishing!' },
      });
      expect(collections.chatMessagesCollection.insertOne).toHaveBeenCalledWith(event.message);
    } finally {
      await closeWebSocketTestServer(service, [sender, recipient]);
    }
  });

  test('creates a fishing spot for the authenticated user', async () => {
    collections.userCollection.findOne.mockResolvedValue(authenticatedUser);

    const response = await request(app)
      .post('/api/spots')
      .set('Cookie', 'token=valid-token')
      .send({ name: '  Cedar Lake ', details: '  North shore access  ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: 'Cedar Lake',
      details: 'North shore access',
    });
    expect(response.body.id).toBeTruthy();
    expect(collections.popularSpotsCollection.insertOne).toHaveBeenCalledWith(response.body);
  });

  test('stores chat messages with the authenticated user as author', async () => {
    collections.userCollection.findOne.mockResolvedValue(authenticatedUser);

    const response = await request(app)
      .post('/api/chat/messages')
      .set('Cookie', 'token=valid-token')
      .send({ text: '  Nice catch!  ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      author: 'River Angler',
      text: 'Nice catch!',
    });
    expect(Number.isNaN(Date.parse(response.body.sentAt))).toBe(false);
    expect(collections.chatMessagesCollection.insertOne).toHaveBeenCalledWith(response.body);
  });

  test('validates weather locations before making an upstream request', async () => {
    collections.userCollection.findOne.mockResolvedValue(authenticatedUser);
    const fetch = jest.spyOn(global, 'fetch');

    const response = await request(app).get('/api/weather').set('Cookie', 'token=valid-token');

    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('returns a normalized forecast from the weather providers', async () => {
    collections.userCollection.findOne.mockResolvedValue(authenticatedUser);
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: [
            {
              name: 'Boise',
              admin1: 'Idaho',
              country: 'United States',
              latitude: 43.6,
              longitude: -116.2,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          properties: {
            forecast: 'https://api.weather.gov/gridpoints/BOI/1,2/forecast',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          properties: {
            periods: [
              {
                name: 'Tonight',
                temperature: 48,
                temperatureUnit: 'F',
                shortForecast: 'Clear',
                windSpeed: '5 mph',
                windDirection: 'N',
              },
            ],
          },
        }),
      });

    const response = await request(app).get('/api/weather?location=Boise').set('Cookie', 'token=valid-token');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      location: 'Boise, Idaho, United States',
      periods: [
        {
          name: 'Tonight',
          temperature: 48,
          temperatureUnit: 'F',
          shortForecast: 'Clear',
          windSpeed: '5 mph',
          windDirection: 'N',
        },
      ],
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test('returns a gateway error when the location provider is unavailable', async () => {
    collections.userCollection.findOne.mockResolvedValue(authenticatedUser);
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false });

    const response = await request(app).get('/api/weather?location=Boise').set('Cookie', 'token=valid-token');

    expect(response.status).toBe(502);
    expect(response.body.msg).toMatch(/location lookup service/i);
  });
});
