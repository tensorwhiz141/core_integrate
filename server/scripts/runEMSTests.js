#!/usr/bin/env node

/**
 * EMS Test Runner
 * Quick script to run EMS integration tests
 */

const EMSTestSuite = require('./emsTestSuite');
const { logger } = require('../services/bhivLogger');

async function runTests() {
  console.log('🚀 EMS Integration Test Runner');
  console.log('=' .repeat(50));
  console.log('');

  // Create test suite instance
  const testSuite = new EMSTestSuite();

  try {
    // Run all tests
    const results = await testSuite.runAllTests();
    
    // Log test completion
    await logger.log('info', 'EMS integration tests completed', {
      totalTests: results.totalTests,
      successCount: results.successCount,
      failureCount: results.failureCount,
      successRate: results.successRate
    });

    // Exit with appropriate code
    process.exit(results.failureCount > 0 ? 1 : 0);

  } catch (error) {
    console.error('💥 Test runner failed:', error);
    await logger.log('error', 'EMS test runner failed', { error: error.message });
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Run tests
runTests();