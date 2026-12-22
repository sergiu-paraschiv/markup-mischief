/**
 * In-memory replacement for the "appwrite" package. vitest.config.ts aliases
 * the package to this file, so no test can ever reach the real backend.
 */

export class AppwriteException extends Error {
  constructor(
    message: string,
    public code = 0,
    public type = '',
    public response = ''
  ) {
    super(message);
    this.name = 'AppwriteException';
  }
}

export interface FakeDocument {
  $id: string;
  [field: string]: unknown;
}

/** What listDocuments returns without Query.limit(), per the Appwrite docs. */
export const DEFAULT_PAGE_SIZE = 25;

let nextId = 1;

/** The state behind the fake server. Tests read and change it directly. */
export const server = {
  users: [] as { $id: string; email: string; password: string; name: string }[],
  loggedIn: undefined as string | undefined,
  collections: {} as Record<string, FakeDocument[]>,
  /** Set to make calls fail: receives the method name, returns an error or undefined. */
  failWith: undefined as ((method: string) => Error | undefined) | undefined,
  calls: [] as string[],

  reset() {
    this.users = [];
    this.loggedIn = undefined;
    this.collections = {};
    this.failWith = undefined;
    this.calls = [];
    nextId = 1;
  },
};

async function call(method: string) {
  server.calls.push(method);
  const error = server.failWith?.(method);
  if (error) {
    throw error;
  }
}

export const ID = { unique: () => `id${nextId++}` };

type FakeQuery =
  | { method: 'equal'; field: string; value: unknown }
  | { method: 'orderAsc' | 'orderDesc'; field: string }
  | { method: 'limit'; value: number }
  | { method: 'cursorAfter'; value: string };

// The real SDK also passes queries around as JSON strings.
export const Query = {
  equal: (field: string, value: unknown) =>
    JSON.stringify({ method: 'equal', field, value }),
  orderAsc: (field: string) => JSON.stringify({ method: 'orderAsc', field }),
  orderDesc: (field: string) => JSON.stringify({ method: 'orderDesc', field }),
  limit: (value: number) => JSON.stringify({ method: 'limit', value }),
  cursorAfter: (value: string) =>
    JSON.stringify({ method: 'cursorAfter', value }),
};

export class Client {
  endpoint = '';
  project = '';
  setEndpoint(endpoint: string) {
    this.endpoint = endpoint;
    return this;
  }
  setProject(project: string) {
    this.project = project;
    return this;
  }
}

export class Account {
  constructor(readonly client: Client) {}

  private current() {
    const user = server.users.find(u => u.$id === server.loggedIn);
    if (!user) {
      throw new AppwriteException('User (role: guests) missing scopes', 401);
    }
    return { $id: user.$id, email: user.email, name: user.name };
  }

  async create(params: {
    userId: string;
    email: string;
    password: string;
    name?: string;
  }) {
    await call('account.create');
    if (server.users.some(u => u.email === params.email)) {
      throw new AppwriteException('A user with the same email exists', 409);
    }
    server.users.push({
      $id: params.userId,
      email: params.email,
      password: params.password,
      name: params.name ?? '',
    });
  }

  async createEmailPasswordSession(params: {
    email: string;
    password: string;
  }) {
    await call('account.createEmailPasswordSession');
    const user = server.users.find(
      u => u.email === params.email && u.password === params.password
    );
    if (!user) {
      throw new AppwriteException('Invalid credentials', 401);
    }
    server.loggedIn = user.$id;
    return { $id: 'session', userId: user.$id };
  }

  async get() {
    await call('account.get');
    return this.current();
  }

  async getSession() {
    await call('account.getSession');
    return { $id: 'session', userId: this.current().$id };
  }

  async deleteSession() {
    await call('account.deleteSession');
    this.current();
    server.loggedIn = undefined;
  }
}

export class Databases {
  constructor(readonly client: Client) {}

  async createDocument(params: {
    collectionId: string;
    documentId: string;
    data: object;
  }) {
    await call('databases.createDocument');
    const document = { ...params.data, $id: params.documentId };
    (server.collections[params.collectionId] ??= []).push(document);
    return document;
  }

  async updateDocument(params: {
    collectionId: string;
    documentId: string;
    data: object;
  }) {
    await call('databases.updateDocument');
    const document = server.collections[params.collectionId]?.find(
      d => d.$id === params.documentId
    );
    if (!document) {
      throw new AppwriteException('Document not found', 404);
    }
    return Object.assign(document, params.data);
  }

  async listDocuments(params: { collectionId: string; queries?: string[] }) {
    await call('databases.listDocuments');
    let documents = [...(server.collections[params.collectionId] ?? [])];
    let limit = DEFAULT_PAGE_SIZE;
    for (const text of params.queries ?? []) {
      const query = JSON.parse(text) as FakeQuery;
      if (query.method === 'equal') {
        documents = documents.filter(d => d[query.field] === query.value);
      } else if (query.method === 'limit') {
        limit = query.value;
      } else if (query.method === 'cursorAfter') {
        const cursor = documents.findIndex(d => d.$id === query.value);
        documents = documents.slice(cursor + 1);
      } else {
        const sign = query.method === 'orderAsc' ? 1 : -1;
        documents.sort(
          (a, b) => sign * (Number(a[query.field]) - Number(b[query.field]))
        );
      }
    }
    return { total: documents.length, documents: documents.slice(0, limit) };
  }
}
