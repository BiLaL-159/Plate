import type { UserDocument } from '../models/user.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware. Use `currentUser(req)` to read it safely. */
      user?: UserDocument;
    }
  }
}

export {};
