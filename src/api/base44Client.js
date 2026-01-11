import { appParams } from '@/lib/app-params';

const API_BASE = 'http://localhost:3000'; // Backend is on 3000, Frontend on 8080

/**
 * @typedef {Object} EntityManager
 * @property {(query?: any, sort?: string, limit?: number) => Promise<any[]>} filter
 * @property {(sort?: string, limit?: number) => Promise<any[]>} list
 * @property {(data: any) => Promise<any>} create
 * @property {(id: string, data: any) => Promise<any>} update
 * @property {(id: string) => Promise<any>} get
 * @property {(id: string) => Promise<any>} delete
 */

class Base44Client {
  constructor(config) {
    this.config = config;
  }

  _normalize(data) {
    if (Array.isArray(data)) {
      return data.map(item => this._normalize(item));
    }
    if (data && typeof data === 'object' && data._id && !data.id) {
      // Create a shallow copy to safely add id without mutating original if it was frozen
      return { ...data, id: data._id };
    }
    return data;
  }

  // Auth Namespace
  /**
   * @returns {{
   *   login: (email: string, password: string) => Promise<any>,
   *   me: () => Promise<any>,
   *   isAuthenticated: () => Promise<boolean>,
   *   logout: () => Promise<void>,
   *   redirectToLogin: (returnUrl?: string) => void
   * }}
   */
  get auth() {
    return {
      me: async () => {
        const email = localStorage.getItem('mock_user_email');
        const headers = email ? { 'x-mock-user-email': email } : {};
        const res = await fetch(`${API_BASE}/auth/me`, { headers });
        if (!res.ok) return null;
        return res.json();
      },
      login: async (email, password) => {
        // For mock auth, we just verify the user exists on the backend
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Login failed');
        }

        const data = await res.json();
        // Save session
        localStorage.setItem('mock_user_email', data.user.email);
        return data.user;
      },
      isAuthenticated: async () => {
        try {
          // If no local mock user, we are not logged in.
          // This forces the "Sign In" page to appear first.
          if (!localStorage.getItem('mock_user_email')) return false;

          const email = localStorage.getItem('mock_user_email');
          const headers = email ? { 'x-mock-user-email': email } : {};
          const res = await fetch(`${API_BASE}/auth/me`, { headers });
          return res.ok;
        } catch (e) {
          console.error("Auth check failed", e);
          return false;
        }
      },
      logout: async () => {
        localStorage.removeItem('mock_user_email');
        window.location.reload();
      },
      redirectToLogin: (returnUrl) => {
        // Simulate Google Login success
        localStorage.setItem('mock_user_email', 'admin@sarthi.com');
        window.location.reload();
      }
    };
  }

  // Entities Namespace
  /**
   * @returns {{ [key: string]: EntityManager } & {
   *   Project: EntityManager,
   *   Task: EntityManager,
   *   User: EntityManager,
   *   Department: EntityManager,
   *   Group: EntityManager,
   *   Sprint: EntityManager,
   *   Tag: EntityManager,
   *   CustomField: EntityManager,
   *   TaskGroup: EntityManager,
   *   MarketingTask: EntityManager,
   *   Activity: EntityManager,
   *   UserInvitation: EntityManager,
   *   AuditLog: EntityManager,
   *   Builder: EntityManager,
   *   Role: EntityManager
   * }}
   */
  get entities() {
    return new Proxy({}, {
      get: (target, prop) => {
        // Handle symbol properties (like iterators) or internal react props
        if (typeof prop === 'symbol') return Reflect.get(target, prop);

        const entityName = String(prop);

        return {
          // Used for specific queries
          filter: async (query, sort, limit) => {
            const body = { ...query };
            if (sort) body._sort = sort;
            if (limit) body._limit = limit;

            const res = await fetch(`${API_BASE}/rest/v1/${entityName}/filter`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body)
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Entity Error: ${res.statusText}`);
            }
            return this._normalize(await res.json());
          },

          // Used for listing all with sort/limit
          list: async (sort, limit) => {
            const body = {};
            if (sort) body._sort = sort;
            if (limit) body._limit = limit;

            const res = await fetch(`${API_BASE}/rest/v1/${entityName}/filter`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body)
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Entity Error: ${res.statusText}`);
            }
            return this._normalize(await res.json());
          },

          create: async (data) => {
            const res = await fetch(`${API_BASE}/rest/v1/${entityName}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Entity Error: ${res.statusText}`);
            }
            return this._normalize(await res.json());
          },

          update: async (id, data) => {
            const res = await fetch(`${API_BASE}/rest/v1/${entityName}/${id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Entity Error: ${res.statusText}`);
            }
            return this._normalize(await res.json());
          },

          get: async (id) => {
            const res = await fetch(`${API_BASE}/rest/v1/${entityName}/${id}`);
            if (!res.ok) return null;
            return this._normalize(await res.json());
          },

          delete: async (id) => {
            const res = await fetch(`${API_BASE}/rest/v1/${entityName}/${id}`, {
              method: 'DELETE'
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Entity Error: ${res.statusText}`);
            }
            return this._normalize(await res.json());
          }
        };
      }
    });
  }

  // Integrations (LLM)
  get integrations() {
    return {
      Core: {
        InvokeLLM: async (payload) => {
          // Client side LLM invocation is rare but possible.
          // Map to our AI controller if needed, or return null.
          return {};
        },
        // Mock other integrations to prevent crash
        SendEmail: async () => ({ success: true }),
        UploadFile: async () => ({ url: 'mock_url', id: 'mock_id' }),
      }
    };
  }

  // Functions (Invoke Server Side Functions)
  /**
   * @returns {{
   *   invoke: (functionName: string, payload?: any) => Promise<{data: any}>
   * }}
   */
  get functions() {
    return {
      invoke: async (functionName, payload) => {
        const res = await fetch(`${API_BASE}/functions/v1/invoke/${functionName}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload || {})
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Function Error: ${res.statusText}`);
        }
        const data = await res.json();
        return { data };
      }
    };
  }

  // Storage
  get storage() {
    return {
      upload: async (file) => ({ url: URL.createObjectURL(file), id: 'local_id' }),
      getPublicUrl: (path) => ({ publicUrl: path })
    }
  }

  // App Logs (Analytics)
  /**
   * @returns {{
   *   logUserInApp: (pageName: string) => Promise<{success: boolean}>
   * }}
   */
  get appLogs() {
    return {
      logUserInApp: async (pageName) => {
        console.log(`[Mock Analytics] User visited page: ${pageName}`);
        return { success: true };
      }
    };
  }

  get asServiceRole() {
    return this;
  }
}

export const createClient = (config) => new Base44Client(config);

export const base44 = createClient({});
