# CS 260 Notes

This file represents what I have learned about web programming.
I love web programming

- [My startup](https://startup.cs260.click)
- [My simon](https://simon.cs260.click)

## Helpful links

- [Course instruction](https://github.com/webprogramming260)
- [Canvas](https://byu.instructure.com)
- [MDN](https://developer.mozilla.org)

## Git

So far I have learned how I am able to commit things into my github repository

## AWS

The collection of technologies that you use to create or deliver your web application is called a technology stack. Here is what my technology stack looks like: React for the web framework, talking to Caddy as the web server hosted on AWS, running web services with Node.js, and MongoDB as the database hosted on MongoDB Atlas.

## HTML

When writing HTML just make sure that you get everything that you want on the screen. You will be able to style it later using CSS. It is much easier if you get all the HTML done before you start doing anything else like styling.

## CSS

In CSS there are frameworks that can make it much easier to style the website. The most popular one as of right now is Tailwind, however, it is much easier to learn Bootstrap. I can also use flex to make sure that the webpage will adjust based on how big the screen is.

## React

When starting you need to setup NPM and initialise Vite inside your enviornment using the following commands:
npm init -y
npm install vite@latest -D
Next you need to replace the scripts section inside of package.json with the follwing code:
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  }

## Service

## Database

Plan for connecting the service to MongoDB:

1. Complete the MongoDB connection in `service/database.js`. Confirm the database configuration is available and add the MongoDB driver to `service/package.json`.
2. Update `service/index.js` to wait for a successful database connection before starting the server.
3. Replace the in-memory `users`, `spots`, and `chatMessages` arrays with MongoDB collections.
4. Update signup, login, logout, and authentication lookup; spot search and creation; and chat history and message creation to use the database. Keep the existing API routes and response formats.
5. Preserve password hashing and duplicate-user checks, and handle database errors through the service's error handling.
6. Test the auth, spot, and chat endpoints, restart the service, and confirm the data persists.

## WebSocket

Plan for adding WebSockets to the Fish Tracker chat:

1. Add the `ws` package to the service and attach a WebSocket server to the same HTTP server as Express.
2. Authenticate WebSocket connections using the existing HTTP-only `token` cookie. Do not send the token in the WebSocket URL.
3. Let the client send a `chat:send` event containing message text. The server validates the text, gets the author from the authenticated user, saves the message to MongoDB, and broadcasts a `chat:message` event to connected users.
4. Keep `GET /api/chat/messages` for loading chat history. Connect the WebSocket before loading history, then merge messages by ID to avoid missing or duplicating messages during startup. Remove the five-second polling and close the connection when leaving the chat.
5. Show a connection or reconnecting state in the chat UI. Add WebSocket proxy support to `vite.config.js` for local development and confirm that the production host supports WebSocket upgrades.
6. Test authentication, persistence, broadcasts, invalid messages, and disconnect handling in the service. Update the Playwright tests to cover sending and receiving live messages.

MongoDB remains the source of truth; the browser can use its native WebSocket API, so only the service needs a WebSocket dependency.

