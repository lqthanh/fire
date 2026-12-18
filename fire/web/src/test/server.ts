import { setupServer } from 'msw/node';

/** Mock API for component tests; each test adds its handlers with `server.use()`. */
export const server = setupServer();

export const API = 'http://api.test';
