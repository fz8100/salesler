import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import { authApi } from './api/authApi';
import { dashboardApi } from './api/dashboardApi';
import { dealsApi } from './api/dealsApi';
import { contactsApi } from './api/contactsApi';
import { proposalsApi } from './api/proposalsApi';
import { inboxApi } from './api/inboxApi';
import { notificationsApi } from './api/notificationsApi';
import { settingsApi } from './api/settingsApi';
import { integrationsApi } from './api/integrationsApi';
import { adminApi } from './api/adminApi';
import { onboardingApi } from './api/onboardingApi';
import { workspacesApi } from './api/workspacesApi';
import { searchApi } from './api/searchApi';
import { publicProposalApi } from './api/publicProposalApi';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    [authApi.reducerPath]: authApi.reducer,
    [searchApi.reducerPath]: searchApi.reducer,
    [dashboardApi.reducerPath]: dashboardApi.reducer,
    [dealsApi.reducerPath]: dealsApi.reducer,
    [contactsApi.reducerPath]: contactsApi.reducer,
    [proposalsApi.reducerPath]: proposalsApi.reducer,
    [inboxApi.reducerPath]: inboxApi.reducer,
    [notificationsApi.reducerPath]: notificationsApi.reducer,
    [settingsApi.reducerPath]: settingsApi.reducer,
    [integrationsApi.reducerPath]: integrationsApi.reducer,
    [adminApi.reducerPath]: adminApi.reducer,
    [onboardingApi.reducerPath]: onboardingApi.reducer,
    [workspacesApi.reducerPath]: workspacesApi.reducer,
    [publicProposalApi.reducerPath]: publicProposalApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      authApi.middleware,
      dashboardApi.middleware,
      dealsApi.middleware,
      contactsApi.middleware,
      proposalsApi.middleware,
      inboxApi.middleware,
      notificationsApi.middleware,
      settingsApi.middleware,
      integrationsApi.middleware,
      adminApi.middleware,
      onboardingApi.middleware,
      workspacesApi.middleware,
      searchApi.middleware,
      publicProposalApi.middleware,
    ),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
