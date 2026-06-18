// Backend user-facing messages.
// These will be replaced by a proper i18n system (locale detection, loading)
// when the app expands internationally post-product-market-fit.
// For now, this centralizes all user-facing strings so they are not
// scattered across the codebase.

export const MESSAGES = {
  errors: {
    authenticationRequired: 'Authentication required',
    notAuthorized: 'Not authorized',
    notFound: 'Not found',
    tooManyRequests: 'Too many requests',
    somethingWentWrong: 'Something went wrong',
    externalServiceError: (service: string) => `External service error: ${service}`,
  },

  email: {
    verifyEmail: {
      subject: 'Verify your email for Salesler',
      heading: 'Verify your email',
      body: 'Thanks for signing up for Salesler. Please verify your email address by clicking the button below.',
      button: 'Verify Email',
      footer: 'This link expires in 24 hours. If you didn\'t create this account, you can ignore this email.',
    },
    resetPassword: {
      subject: 'Reset your Salesler password',
      heading: 'Reset your password',
      body: 'We received a request to reset your password. Click the button below to choose a new one.',
      button: 'Reset Password',
      footer: 'This link expires in 1 hour. If you didn\'t request this, you can safely ignore this email.',
    },
    welcome: {
      subject: 'Welcome to Salesler!',
      heading: 'Welcome to Salesler!',
      body: 'Your email is verified and your account is ready. Start closing more deals today.',
      button: 'Go to Dashboard',
    },
    teamInvite: {
      subject: (workspaceName: string) => `You're invited to join ${workspaceName}`,
      body: (inviterName: string, inviterEmail: string, workspaceName: string, role: string) =>
        `${inviterName} (${inviterEmail}) invited you to join ${workspaceName} as a ${role}.`,
      button: 'Accept Invite',
      footer: 'This invite expires in 7 days. If you weren\'t expecting this, you can ignore this email.',
    },
    notification: {
      viewDetails: 'View Details',
      managePreferences: 'You can manage your notification preferences in Settings.',
    },
    dailyBrief: {
      subject: (date: string) => `Your Daily Brief — ${date}`,
    },
    trial: {
      expiredSubject: 'Your Salesler trial has ended',
      reminderSubject: (days: number) =>
        days === 1 ? 'Your Salesler trial expires tomorrow' : `Your Salesler trial ends in ${String(days)} days`,
    },
  },
};
