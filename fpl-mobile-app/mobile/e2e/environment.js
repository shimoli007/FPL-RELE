const {
  DetoxCircusEnvironment,
  SpecReporter,
  WorkerAssignReporter,
} = require('detox/runners/jest');

class CustomDetoxEnvironment extends DetoxCircusEnvironment {
  constructor(config, context) {
    super(config, context);

    // Register reporters
    this.registerListeners({
      SpecReporter,
      WorkerAssignReporter,
    });
  }

  async setup() {
    await super.setup();
    
    // Custom setup logic
    this.global.testUtils = {
      // Common test utilities for E2E tests
      waitForElementById: async (id, timeout = 10000) => {
        await waitFor(element(by.id(id)))
          .toBeVisible()
          .withTimeout(timeout);
      },
      
      waitForElementByText: async (text, timeout = 10000) => {
        await waitFor(element(by.text(text)))
          .toBeVisible()
          .withTimeout(timeout);
      },
      
      scrollToElement: async (scrollableId, elementId) => {
        await element(by.id(scrollableId)).scroll(200, 'down');
        await this.waitForElementById(elementId);
      },
      
      takeScreenshot: async (name) => {
        await device.takeScreenshot(name);
      },
      
      reloadApp: async () => {
        await device.reloadReactNative();
      },
      
      // Login helper
      loginTestUser: async (email = 'test@example.com', password = 'password123') => {
        await element(by.id('email-input')).typeText(email);
        await element(by.id('password-input')).typeText(password);
        await element(by.id('login-button')).tap();
        
        // Wait for login success
        await waitFor(element(by.id('dashboard-screen')))
          .toBeVisible()
          .withTimeout(10000);
      },
      
      // Navigation helpers
      navigateToTab: async (tabName) => {
        await element(by.id(`${tabName}-tab`)).tap();
        await waitFor(element(by.id(`${tabName}-screen`)))
          .toBeVisible()
          .withTimeout(5000);
      },
      
      // Form helpers
      fillForm: async (formData) => {
        for (const [fieldId, value] of Object.entries(formData)) {
          await element(by.id(fieldId)).typeText(value);
        }
      },
      
      // Error handling
      expectError: async (errorMessage) => {
        await waitFor(element(by.text(errorMessage)))
          .toBeVisible()
          .withTimeout(5000);
      },
    };
  }
}

module.exports = CustomDetoxEnvironment;