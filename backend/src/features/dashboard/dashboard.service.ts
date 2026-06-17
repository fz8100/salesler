import { dashboardService as dashboardServiceAttention } from './dashboard.service.attention';
import { dashboardService as dashboardServiceBrief } from './dashboard.service.brief';

export const dashboardService = {
  ...dashboardServiceAttention,
  ...dashboardServiceBrief,
};
