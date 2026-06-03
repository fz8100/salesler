import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { TOKEN_STORAGE_KEY, TOKEN_EXPIRES_KEY, USER_STORAGE_KEY } from '@/lib/constants';
import type { User } from '@/lib/authClient';

export type { User };

interface AuthState {
  user: User | null;
  accessToken: string | null;
  tokenExpiresAt: number;
  isAuthenticated: boolean;
  isHydrated: boolean;
  pendingLogoutRedirect: boolean;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  tokenExpiresAt: 0,
  isAuthenticated: false,
  isHydrated: false,
  pendingLogoutRedirect: false,
};

function ls() {
  return typeof window !== 'undefined' ? localStorage : null;
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    hydrateAuth(state) {
      const storage = ls();
      if (!storage) {
        state.isHydrated = true;
        return;
      }
      const token = storage.getItem(TOKEN_STORAGE_KEY);
      const expiresAt = Number(storage.getItem(TOKEN_EXPIRES_KEY) ?? '0');
      const userJson = storage.getItem(USER_STORAGE_KEY);

      let user: User | null = null;
      if (userJson) {
        try {
          user = JSON.parse(userJson) as User;
        } catch {
          // corrupt data — ignore
        }
      }

      if (token && Date.now() < expiresAt) {
        // Token still valid
        state.accessToken = token;
        state.tokenExpiresAt = expiresAt;
        state.user = user;
        state.isAuthenticated = true;
      } else {
        // Token expired or missing — keep user so refresh can restore session
        state.user = user;
        state.accessToken = null;
        state.tokenExpiresAt = 0;
        state.isAuthenticated = false;
      }
      state.isHydrated = true;
    },

    setCredentials(
      state,
      action: PayloadAction<{ accessToken: string; expiresIn: number; user: User }>,
    ) {
      const { accessToken, expiresIn, user } = action.payload;
      const expiresAt = Date.now() + expiresIn * 1000;
      state.accessToken = accessToken;
      state.tokenExpiresAt = expiresAt;
      state.user = user;
      state.isAuthenticated = true;
      const storage = ls();
      if (storage) {
        storage.setItem(TOKEN_STORAGE_KEY, accessToken);
        storage.setItem(TOKEN_EXPIRES_KEY, String(expiresAt));
        storage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      }
    },

    updateAccessToken(
      state,
      action: PayloadAction<{ accessToken: string; expiresIn: number }>,
    ) {
      const { accessToken, expiresIn } = action.payload;
      const expiresAt = Date.now() + expiresIn * 1000;
      state.accessToken = accessToken;
      state.tokenExpiresAt = expiresAt;
      state.isAuthenticated = true;
      const storage = ls();
      if (storage) {
        storage.setItem(TOKEN_STORAGE_KEY, accessToken);
        storage.setItem(TOKEN_EXPIRES_KEY, String(expiresAt));
      }
    },

    updateUser(state, action: PayloadAction<User>) {
      state.user = action.payload;
      const storage = ls();
      if (storage) {
        storage.setItem(USER_STORAGE_KEY, JSON.stringify(action.payload));
      }
    },

    logout(state) {
      state.user = null;
      state.accessToken = null;
      state.tokenExpiresAt = 0;
      state.isAuthenticated = false;
      const storage = ls();
      if (storage) {
        storage.removeItem(TOKEN_STORAGE_KEY);
        storage.removeItem(TOKEN_EXPIRES_KEY);
        storage.removeItem(USER_STORAGE_KEY);
      }
    },

    logoutWithRedirect(state) {
      state.user = null;
      state.accessToken = null;
      state.tokenExpiresAt = 0;
      state.isAuthenticated = false;
      state.pendingLogoutRedirect = true;
      const storage = ls();
      if (storage) {
        storage.removeItem(TOKEN_STORAGE_KEY);
        storage.removeItem(TOKEN_EXPIRES_KEY);
        storage.removeItem(USER_STORAGE_KEY);
      }
    },

    clearLogoutRedirect(state) {
      state.pendingLogoutRedirect = false;
    },
  },
});

export const {
  hydrateAuth,
  setCredentials,
  updateAccessToken,
  updateUser,
  logout,
  logoutWithRedirect,
  clearLogoutRedirect,
} = authSlice.actions;

export default authSlice.reducer;
