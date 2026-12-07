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

  test('accepts WebSocket connections on the service HTTP server', async () => {
    const { httpServer, webSocketServer } = createHttpServer(app);
    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(0, '127.0.0.1', resolve);
    });

    const address = httpServer.address();
    const client = new WebSocket(`ws://127.0.0.1:${address.port}`);

    try {
      await once(client, 'open');
      expect(webSocketServer.clients.size).toBe(1);
    } finally {
      const clientClosed = once(client, 'close');
      client.close();
      await clientClosed;
      await new Promise((resolve) => webSocketServer.close(resolve));
      await new Promise((resolve) => httpServer.close(resolve));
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
