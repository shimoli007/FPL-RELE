import { device, element, by, waitFor, expect } from 'detox';

describe('Authentication Flow E2E Tests', () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true });
  });

  beforeEach(async () => {
    await device.reloadReactNative();
    // Wait for app to load
    await waitFor(element(by.id('app-root')))
      .toBeVisible()
      .withTimeout(10000);
  });

  afterAll(async () => {
    await device.terminateApp();
  });

  describe('User Registration', () => {
    it('should successfully register a new user', async () => {
      // Navigate to registration screen
      await element(by.id('get-started-button')).tap();
      await element(by.id('create-account-button')).tap();

      await waitFor(element(by.id('registration-screen')))
        .toBeVisible()
        .withTimeout(5000);

      // Fill registration form
      const timestamp = Date.now();
      const testEmail = `test${timestamp}@example.com`;
      
      await element(by.id('username-input')).typeText(`testuser${timestamp}`);
      await element(by.id('email-input')).typeText(testEmail);
      await element(by.id('password-input')).typeText('TestPassword123!');
      await element(by.id('confirm-password-input')).typeText('TestPassword123!');

      // Submit registration
      await element(by.id('register-button')).tap();

      // Wait for success and redirect to dashboard
      await waitFor(element(by.id('dashboard-screen')))
        .toBeVisible()
        .withTimeout(15000);

      // Verify welcome message
      await waitFor(element(by.text(`Welcome, testuser${timestamp}!`)))
        .toBeVisible()
        .withTimeout(5000);
    });

    it('should show validation errors for invalid registration data', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('create-account-button')).tap();

      // Try to register with invalid email
      await element(by.id('username-input')).typeText('testuser');
      await element(by.id('email-input')).typeText('invalid-email');
      await element(by.id('password-input')).typeText('weak');
      await element(by.id('register-button')).tap();

      // Check for validation errors
      await waitFor(element(by.text('Please enter a valid email address')))
        .toBeVisible()
        .withTimeout(3000);
      
      await waitFor(element(by.text('Password must be at least 8 characters')))
        .toBeVisible()
        .withTimeout(3000);
    });

    it('should handle registration with existing email', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('create-account-button')).tap();

      // Try to register with existing email
      await element(by.id('username-input')).typeText('existinguser');
      await element(by.id('email-input')).typeText('existing@example.com');
      await element(by.id('password-input')).typeText('TestPassword123!');
      await element(by.id('confirm-password-input')).typeText('TestPassword123!');
      await element(by.id('register-button')).tap();

      // Check for error message
      await waitFor(element(by.text('An account with this email already exists')))
        .toBeVisible()
        .withTimeout(5000);
    });
  });

  describe('User Login', () => {
    it('should successfully login with valid credentials', async () => {
      // Navigate to login screen
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      await waitFor(element(by.id('login-screen')))
        .toBeVisible()
        .withTimeout(5000);

      // Enter valid credentials
      await element(by.id('email-input')).typeText('test@example.com');
      await element(by.id('password-input')).typeText('correctPassword123');
      await element(by.id('login-button')).tap();

      // Wait for dashboard
      await waitFor(element(by.id('dashboard-screen')))
        .toBeVisible()
        .withTimeout(10000);

      // Verify user is logged in
      await waitFor(element(by.id('user-profile-button')))
        .toBeVisible()
        .withTimeout(3000);
    });

    it('should show error for invalid credentials', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      // Enter invalid credentials
      await element(by.id('email-input')).typeText('wrong@example.com');
      await element(by.id('password-input')).typeText('wrongpassword');
      await element(by.id('login-button')).tap();

      // Check for error message
      await waitFor(element(by.text('Invalid email or password')))
        .toBeVisible()
        .withTimeout(5000);
    });

    it('should handle forgotten password flow', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      // Tap forgot password
      await element(by.id('forgot-password-button')).tap();

      await waitFor(element(by.id('forgot-password-screen')))
        .toBeVisible()
        .withTimeout(3000);

      // Enter email for password reset
      await element(by.id('email-input')).typeText('test@example.com');
      await element(by.id('send-reset-button')).tap();

      // Verify success message
      await waitFor(element(by.text('Password reset email sent')))
        .toBeVisible()
        .withTimeout(5000);
    });
  });

  describe('Session Management', () => {
    it('should maintain login session across app restarts', async () => {
      // Login first
      await testUtils.loginTestUser();

      // Verify logged in
      await expect(element(by.id('dashboard-screen'))).toBeVisible();

      // Restart app
      await device.terminateApp();
      await device.launchApp({ newInstance: false });

      // Should still be logged in
      await waitFor(element(by.id('dashboard-screen')))
        .toBeVisible()
        .withTimeout(10000);
    });

    it('should logout successfully', async () => {
      // Login first
      await testUtils.loginTestUser();

      // Navigate to profile and logout
      await element(by.id('user-profile-button')).tap();
      await waitFor(element(by.id('profile-screen')))
        .toBeVisible()
        .withTimeout(3000);

      await element(by.id('logout-button')).tap();

      // Confirm logout
      await waitFor(element(by.text('Are you sure you want to logout?')))
        .toBeVisible()
        .withTimeout(3000);
      
      await element(by.text('Logout')).tap();

      // Should return to welcome screen
      await waitFor(element(by.id('welcome-screen')))
        .toBeVisible()
        .withTimeout(5000);
    });
  });

  describe('Biometric Authentication', () => {
    it('should enable biometric authentication', async () => {
      await testUtils.loginTestUser();

      // Navigate to settings
      await testUtils.navigateToTab('profile');
      await element(by.id('settings-button')).tap();

      await waitFor(element(by.id('settings-screen')))
        .toBeVisible()
        .withTimeout(3000);

      // Enable biometric auth
      await element(by.id('biometric-auth-toggle')).tap();

      // Mock biometric prompt
      await waitFor(element(by.text('Use biometric authentication to login?')))
        .toBeVisible()
        .withTimeout(3000);

      await element(by.text('Enable')).tap();

      // Verify it's enabled
      await expect(element(by.id('biometric-auth-toggle'))).toHaveToggleValue(true);
    });
  });

  describe('Social Authentication', () => {
    it('should handle Google authentication flow', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      // Tap Google sign in
      await element(by.id('google-signin-button')).tap();

      // Mock Google auth success
      await waitFor(element(by.id('dashboard-screen')))
        .toBeVisible()
        .withTimeout(15000);

      // Verify social login worked
      await testUtils.navigateToTab('profile');
      await waitFor(element(by.text('Connected via Google')))
        .toBeVisible()
        .withTimeout(3000);
    });

    it('should handle Apple authentication flow on iOS', async () => {
      if (device.getPlatform() === 'ios') {
        await element(by.id('get-started-button')).tap();
        await element(by.id('sign-in-button')).tap();

        // Tap Apple sign in
        await element(by.id('apple-signin-button')).tap();

        // Mock Apple auth success
        await waitFor(element(by.id('dashboard-screen')))
          .toBeVisible()
          .withTimeout(15000);

        // Verify Apple login worked
        await testUtils.navigateToTab('profile');
        await waitFor(element(by.text('Connected via Apple')))
          .toBeVisible()
          .withTimeout(3000);
      }
    });
  });

  describe('Authentication Error Handling', () => {
    it('should handle network errors during login', async () => {
      // Simulate network error
      await device.setURLBlacklist(['*']);

      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      await element(by.id('email-input')).typeText('test@example.com');
      await element(by.id('password-input')).typeText('password123');
      await element(by.id('login-button')).tap();

      // Should show network error
      await waitFor(element(by.text('Network error. Please check your connection.')))
        .toBeVisible()
        .withTimeout(10000);

      // Re-enable network
      await device.setURLBlacklist([]);
    });

    it('should handle session expiry', async () => {
      await testUtils.loginTestUser();

      // Mock token expiry by clearing stored tokens
      await device.clearUserData();

      // Try to navigate to protected route
      await testUtils.navigateToTab('transfers');

      // Should redirect to login
      await waitFor(element(by.id('login-screen')))
        .toBeVisible()
        .withTimeout(5000);

      await waitFor(element(by.text('Your session has expired. Please login again.')))
        .toBeVisible()
        .withTimeout(3000);
    });
  });

  describe('Accessibility', () => {
    it('should support screen reader navigation', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      // Check accessibility labels
      await expect(element(by.id('email-input'))).toHaveLabel('Email address input');
      await expect(element(by.id('password-input'))).toHaveLabel('Password input');
      await expect(element(by.id('login-button'))).toHaveLabel('Sign in button');
    });

    it('should support keyboard navigation', async () => {
      await element(by.id('get-started-button')).tap();
      await element(by.id('sign-in-button')).tap();

      // Test tab navigation (platform specific)
      if (device.getPlatform() === 'ios') {
        // iOS specific keyboard navigation tests
        await element(by.id('email-input')).tap();
        // Add iOS-specific keyboard navigation tests
      }
    });
  });
});